import zlib from 'node:zlib';

const ZSTD_MAGIC_BYTES = [0x28, 0xb5, 0x2f, 0xfd] as const;
const MIN_COMPRESS_BYTES = 256;
const ZSTD_FAST_LEVEL = 1;

const isZstdBlob = (blob: Buffer): boolean =>
  blob.byteLength >= ZSTD_MAGIC_BYTES.length &&
  blob[0] === ZSTD_MAGIC_BYTES[0] &&
  blob[1] === ZSTD_MAGIC_BYTES[1] &&
  blob[2] === ZSTD_MAGIC_BYTES[2] &&
  blob[3] === ZSTD_MAGIC_BYTES[3];

export const serializeCacheBlob = (value: unknown): Buffer => {
  const raw = Buffer.from(JSON.stringify(value), 'utf8');

  if (
    raw.byteLength < MIN_COMPRESS_BYTES ||
    typeof zlib.zstdCompressSync !== 'function'
  ) {
    return raw;
  }

  const compressed = zlib.zstdCompressSync(raw, {
    params: {
      [zlib.constants.ZSTD_c_compressionLevel]: ZSTD_FAST_LEVEL,
    },
  });

  return compressed.byteLength < raw.byteLength ? compressed : raw;
};

export const deserializeCacheBlob = <TValue>(blob: Buffer): TValue => {
  const raw =
    isZstdBlob(blob) && typeof zlib.zstdDecompressSync === 'function'
      ? zlib.zstdDecompressSync(blob)
      : blob;

  return JSON.parse(raw.toString('utf8')) as TValue;
};
