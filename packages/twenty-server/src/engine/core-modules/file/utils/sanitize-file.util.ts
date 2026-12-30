export const sanitizeFile = ({
  file,
  ext,
  mimeType,
}: {
  file: Buffer | Uint8Array | string;
  ext: string;
  mimeType: string | undefined;
}): Buffer | Uint8Array | string => {
  if (ext === 'svg' || mimeType === 'image/svg+xml') {
    const { JSDOM } = require('jsdom') as typeof import('jsdom');
    const domPurifyModule = require('dompurify') as
      | typeof import('dompurify')
      | { default: typeof import('dompurify') };
    const createDOMPurify =
      'default' in domPurifyModule ? domPurifyModule.default : domPurifyModule;
    const window = new JSDOM('').window;
    const purify = createDOMPurify(window);

    let fileString: string;

    if (typeof file === 'string') {
      fileString = file;
    } else if (Buffer.isBuffer(file)) {
      fileString = file.toString('utf-8');
    } else {
      fileString = Buffer.from(file).toString('utf-8');
    }

    return purify.sanitize(fileString);
  }

  return file;
};
