import { describe, expect, it } from 'vitest';
import { blobToDataUrl, dataUrlToBlob } from '@/lib/capture/data-url';

describe('data URLs', () => {
  it('turns a data URL into a typed blob and back', async () => {
    const original = 'data:image/png;base64,iVBORw0KGgo=';
    const blob = dataUrlToBlob(original);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(8);
    expect(await blobToDataUrl(blob)).toBe(original);
  });

  it('handles blobs larger than one conversion chunk', async () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
    const url = await blobToDataUrl(new Blob([bytes], { type: 'image/webp' }));
    expect(new Uint8Array(await dataUrlToBlob(url).arrayBuffer())).toEqual(bytes);
  });
});
