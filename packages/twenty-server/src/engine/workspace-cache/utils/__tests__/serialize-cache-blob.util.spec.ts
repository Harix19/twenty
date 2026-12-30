import {
  deserializeCacheBlob,
  serializeCacheBlob,
} from 'src/engine/workspace-cache/utils/serialize-cache-blob.util';

describe('serializeCacheBlob / deserializeCacheBlob', () => {
  it('round-trips small payloads without unnecessary expansion', () => {
    const payload = { ok: true, count: 42 };
    const blob = serializeCacheBlob(payload);

    expect(deserializeCacheBlob<typeof payload>(blob)).toEqual(payload);
  });

  it('compresses large repetitive metadata payloads with zstd and round-trips losslessly', () => {
    const payload = {
      fields: Array.from({ length: 100 }, (_, index) => ({
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        name: `customField${index}`,
        type: 'TEXT',
        isNullable: true,
        isActive: true,
        defaultValue: null,
      })),
    };

    const rawBytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
    const blob = serializeCacheBlob(payload);

    expect(blob.byteLength).toBeLessThan(rawBytes * 0.35);
    expect(deserializeCacheBlob<typeof payload>(blob)).toEqual(payload);
  });

  it('deserializes legacy uncompressed UTF-8 JSON buffers', () => {
    const payload = { version: 1, items: ['alpha', 'beta'] };
    const rawBlob = Buffer.from(JSON.stringify(payload), 'utf8');

    expect(deserializeCacheBlob<typeof payload>(rawBlob)).toEqual(payload);
  });
});
