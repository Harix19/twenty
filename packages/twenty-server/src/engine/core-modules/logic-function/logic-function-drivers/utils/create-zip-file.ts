import fs from 'fs';
import { pipeline } from 'stream/promises';

export const createZipFile = async (
  sourceDir: string,
  outPath: string,
): Promise<void> => {
  const { ZipArchive } = require('archiver') as typeof import('archiver');
  const output = fs.createWriteStream(outPath);
  const archive = new ZipArchive({
    zlib: { level: 9 },
  });

  const p = pipeline(archive, output);

  archive.directory(sourceDir, false);
  void archive.finalize();

  return p;
};
