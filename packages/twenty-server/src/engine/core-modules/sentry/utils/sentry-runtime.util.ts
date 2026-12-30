import type * as SentryType from '@sentry/node';
import { type DynamicModule } from '@nestjs/common';

import { ExceptionHandlerDriver } from 'src/engine/core-modules/exception-handler/interfaces';

let cachedSentryModule: typeof SentryType | null = null;

// Defer loading @sentry/node and @sentry/nestjs unless Sentry is the active exception handler.
export const isSentryEnabled = (): boolean =>
  process.env.EXCEPTION_HANDLER_DRIVER === ExceptionHandlerDriver.SENTRY ||
  (process.env.JEST_WORKER_ID !== undefined &&
    process.env.EXCEPTION_HANDLER_DRIVER === undefined);

export const getSentryIfEnabled = (): typeof SentryType | null => {
  if (!isSentryEnabled()) {
    return null;
  }

  // Keep Jest module mocks fresh across resetModules() calls.
  if (process.env.JEST_WORKER_ID !== undefined) {
    return require('@sentry/node') as typeof SentryType;
  }

  cachedSentryModule ??= require('@sentry/node') as typeof SentryType;

  return cachedSentryModule;
};

export const isSentryInitialized = (): boolean =>
  getSentryIfEnabled()?.isInitialized() ?? false;

export const startSentrySpan = <TResult>(
  options: Parameters<typeof SentryType.startSpan>[0],
  callback: (
    span: Parameters<Parameters<typeof SentryType.startSpan>[1]>[0] | undefined,
  ) => TResult,
): TResult => {
  const sentry = getSentryIfEnabled();

  if (!sentry) {
    return callback(undefined);
  }

  return sentry.startSpan(options, callback);
};

export const withSentryIsolationScope = <TResult>(
  callback: () => TResult,
): TResult => {
  const sentry = getSentryIfEnabled();

  if (!sentry) {
    return callback();
  }

  return sentry.withIsolationScope(callback);
};

export const startNewSentryTrace = <TResult>(
  callback: () => TResult,
): TResult => {
  const sentry = getSentryIfEnabled();

  if (!sentry) {
    return callback();
  }

  return sentry.startNewTrace(callback);
};

export const getSentryNestModuleImports = (): DynamicModule[] => {
  if (process.env.EXCEPTION_HANDLER_DRIVER !== ExceptionHandlerDriver.SENTRY) {
    return [];
  }

  const { SentryModule } =
    require('@sentry/nestjs/setup') as typeof import('@sentry/nestjs/setup');

  return [SentryModule.forRoot()];
};
