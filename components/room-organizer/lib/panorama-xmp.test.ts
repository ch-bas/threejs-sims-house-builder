import { describe, expect, it } from 'vitest';
import { hasPicture, panoramaFileName, panoramaSize, panoramaXmp, readXmp, withXmp } from './panorama-xmp';

/** A minimal JPEG: SOI, a JFIF APP0, a start of scan with one byte, EOI. */
function tinyJpeg(): Uint8Array {
  const jfif = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00];
  return new Uint8Array([0xff, 0xd8, ...jfif, 0xff, 0xda, 0x00, 0x03, 0x00, 0xff, 0xd9]);
}

describe('panoramaSize', () => {
  const roomy = { maxTextureSize: 16384, maxRenderbufferSize: 16384, maxViewport: [16384, 16384] as const, maxCubemapSize: 16384 };

  it('is 2:1 with a quarter-width face, smaller on a phone', () => {
    expect(panoramaSize(false, roomy)).toEqual({ width: 4096, height: 2048, face: 1024 });
    expect(panoramaSize(true, roomy)).toEqual({ width: 2048, height: 1024, face: 512 });
  });

  it('stays within every GPU limit', () => {
    expect(panoramaSize(false, { ...roomy, maxTextureSize: 2048 }).width).toBe(2048);
    expect(panoramaSize(false, { ...roomy, maxRenderbufferSize: 3000 }).width).toBe(2048);
    expect(panoramaSize(false, { ...roomy, maxViewport: [4096, 1024] }).width).toBe(2048);
    expect(panoramaSize(false, { ...roomy, maxCubemapSize: 512 })).toEqual({ width: 4096, height: 2048, face: 512 });
  });

  it('tells a picture from the black a lost context reads back', () => {
    expect(hasPicture(new Uint8Array(4 * 1000))).toBe(false);
    const lit = new Uint8Array(4 * 1000);
    lit[4 * 500] = 120;
    expect(hasPicture(lit, 1000)).toBe(true);
    expect(hasPicture(new Uint8Array(0))).toBe(false);
  });

  it('names the file', () => {
    expect(panoramaFileName('My Home')).toBe('my-home-360.jpg');
  });
});

describe('panoramaXmp', () => {
  it('describes a full equirectangular panorama', () => {
    const xmp = panoramaXmp(4096, 2048);
    expect(xmp).toContain('<GPano:ProjectionType>equirectangular</GPano:ProjectionType>');
    expect(xmp).toContain('<GPano:UsePanoramaViewer>True</GPano:UsePanoramaViewer>');
    expect(xmp).toContain('<GPano:FullPanoWidthPixels>4096</GPano:FullPanoWidthPixels>');
    expect(xmp).toContain('<GPano:CroppedAreaImageHeightPixels>2048</GPano:CroppedAreaImageHeightPixels>');
    expect(xmp.startsWith('<?xpacket begin=')).toBe(true);
    expect(xmp.endsWith('<?xpacket end="w"?>')).toBe(true);
  });
});

describe('withXmp', () => {
  it('puts the packet in an APP1 segment after the JFIF one', () => {
    const jpeg = tinyJpeg();
    const xmp = panoramaXmp(2048, 1024);
    const tagged = withXmp(jpeg, xmp)!;
    expect(tagged).not.toBeNull();
    // SOI, then JFIF untouched, then our APP1.
    expect([...tagged.subarray(0, 20)]).toEqual([...jpeg.subarray(0, 20)]);
    expect(tagged[20]).toBe(0xff);
    expect(tagged[21]).toBe(0xe1);
    const length = (tagged[22]! << 8) | tagged[23]!;
    expect(22 + length).toBe(tagged.length - (jpeg.length - 20));
    // The image data follows unchanged.
    expect([...tagged.subarray(tagged.length - (jpeg.length - 20))]).toEqual([...jpeg.subarray(20)]);
    expect(readXmp(tagged)).toBe(xmp);
  });

  it('refuses what isn’t a JPEG and a packet too long for one segment', () => {
    expect(withXmp(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 'x')).toBeNull();
    expect(withXmp(tinyJpeg(), 'x'.repeat(70_000))).toBeNull();
  });

  it('reads no packet from a JPEG without one', () => {
    expect(readXmp(tinyJpeg())).toBeNull();
    expect(readXmp(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
