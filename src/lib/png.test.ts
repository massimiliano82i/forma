import { describe, expect, it } from 'vitest';
import { encodePNG } from './png';

describe('png', () => {
  it('writes a PNG header with the requested size', () => {
    const png = encodePNG(2, 3, new Uint8Array(2 * 3 * 4).fill(255));
    expect(png[0]).toBe(0x89);
    expect(String.fromCharCode(png[1] ?? 0, png[2] ?? 0, png[3] ?? 0)).toBe('PNG');
    expect(String.fromCharCode(png[12] ?? 0, png[13] ?? 0, png[14] ?? 0, png[15] ?? 0)).toBe('IHDR');
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect(view.getUint32(16)).toBe(2);
    expect(view.getUint32(20)).toBe(3);
  });
});
