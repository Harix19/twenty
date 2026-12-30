import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import * as cjsModuleLexer from 'cjs-module-lexer';
import type * as esbuild from 'esbuild';
import type ts from 'typescript';
import { isDefined } from '@/utils/validation/isDefined';

import { getCommonFrontComponentBuildOptions } from './get-common-front-component-build-options';
import { createJsxRuntimeRemoteWrapperPlugin } from './jsx-runtime-remote-wrapper-plugin';
import { cssInjectionPlugin } from './css-injection-plugin';
import { type SharedDependenciesExportNames } from './shared-dependencies-export-names.type';

const getModuleRequire = () =>
  createRequire(
    typeof __filename === 'undefined' ? import.meta.url : __filename,
  );

const loadCjsModuleLexer = (): typeof cjsModuleLexer => cjsModuleLexer;

const loadTypeScript = (): typeof ts => {
  if (typeof require === 'function' && typeof __filename !== 'undefined') {
    try {
      return require('typescript') as typeof ts;
    } catch {
      return createRequire(require.resolve('esbuild/package.json'))(
        'typescript',
      ) as typeof ts;
    }
  }

  return createRequire(
    typeof __filename === 'undefined' ? import.meta.url : __filename,
  )('typescript') as typeof ts;
};

export const enumerateSharedDependenciesExportNames = async ({
  appPath,
  specifier,
  build,
  buildOptions = {
    ...getCommonFrontComponentBuildOptions(),
    plugins: [createJsxRuntimeRemoteWrapperPlugin(), cssInjectionPlugin],
  },
}: {
  appPath: string;
  specifier: string;
  build?: (options: esbuild.BuildOptions) => Promise<esbuild.BuildResult>;
  buildOptions?: esbuild.BuildOptions;
}): Promise<SharedDependenciesExportNames> => {
  const requireFromThisModule = getModuleRequire();
  const loadEsbuild = () => requireFromThisModule('esbuild') as typeof esbuild;
  const resolvedBuild = build ?? loadEsbuild().build;
  const isWrappedJsxRuntime = specifier === 'react/jsx-runtime';
  const result = await resolvedBuild({
    ...buildOptions,
    absWorkingDir: appPath,
    plugins: (buildOptions.plugins ?? []).filter(
      (plugin) =>
        isWrappedJsxRuntime || plugin.name !== 'jsx-runtime-remote-wrapper',
    ),
    entryPoints: [specifier],
    write: false,
    outfile: 'shared-dependency-probe.js',
    outExtension: undefined,
    external: [],
    sourcemap: false,
    metafile: true,
  });
  const output = Object.values(result.metafile?.outputs ?? {}).find((entry) =>
    isDefined(entry.entryPoint),
  );

  if (!isDefined(output?.entryPoint)) {
    throw new Error('Missing dependency entry point.');
  }

  const exports = new Set(output.exports);
  const visited = new Set<string>();
  const collectReexportedNames = async (path: string): Promise<void> => {
    if (visited.has(path)) {
      return;
    }
    visited.add(path);

    const input = result.metafile?.inputs[path];

    if (!isDefined(input)) {
      throw new Error(`Missing dependency input metadata for "${path}".`);
    }

    const source = await readFile(resolve(appPath, path), 'utf8');
    let reexports: string[];

    if (input.format === 'cjs') {
      const { init, parse } = loadCjsModuleLexer();

      await init();
      const transformed = await loadEsbuild().transform(source, {
        define: buildOptions.define,
        minifySyntax: true,
        loader: 'js',
      });
      const parsed = parse(transformed.code);

      for (const name of parsed.exports) {
        if (name !== '__esModule') {
          exports.add(name);
        }
      }
      reexports = parsed.reexports;
    } else {
      const typescript = loadTypeScript();
      const sourceFile = typescript.createSourceFile(
        path,
        source,
        typescript.ScriptTarget.Latest,
      );
      reexports = sourceFile.statements.flatMap((statement) => {
        if (
          !typescript.isExportDeclaration(statement) ||
          isDefined(statement.exportClause) ||
          !isDefined(statement.moduleSpecifier) ||
          !typescript.isStringLiteral(statement.moduleSpecifier)
        ) {
          return [];
        }

        return [statement.moduleSpecifier.text];
      });
    }

    for (const reexport of reexports) {
      const imported = input.imports.find(
        (entry) => entry.original === reexport && !entry.external,
      );

      if (isDefined(imported)) {
        await collectReexportedNames(imported.path);
      }
    }
  };

  // The virtual JSX wrapper declares all of its exports in the build metadata.
  if (!isWrappedJsxRuntime) {
    await collectReexportedNames(output.entryPoint);
  }

  return {
    namedExports: [...exports].filter((name) => name !== 'default').sort(),
    hasDefaultExport: exports.has('default'),
  };
};
