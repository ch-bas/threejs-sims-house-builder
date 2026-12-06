/**
 * 360° panoramas from photo mode (#1120): the picture's size, and the
 * Photo Sphere metadata (GPano, in an XMP packet) that tells a phone
 * gallery or a social site to show an equirectangular JPEG as a 360. The
 * browser's JPEG encoder writes none, so the packet is written here by
 * hand and put into the file as an APP1 segment.
 *
 * Pure: no React, no three.js, no DOM.
 */

import { exportFileName } from './plan-export/download';

/** An equirectangular panorama is twice as wide as it is high. */
export const PANORAMA_WIDTH = 4096;
/** On a phone, the Low size: six faces at 4096 freeze it too long. */
export const PANORAMA_WIDTH_PHONE = 2048;
/** JPEG quality of the panorama. */
export const PANORAMA_QUALITY = 0.92;

/** What the GPU draws at most (px): textures, render buffers, the viewport, cube faces. */
export interface PanoramaLimits {
  maxTextureSize: number;
  maxRenderbufferSize: number;
  /** MAX_VIEWPORT_DIMS. */
  maxViewport: readonly [number, number];
  maxCubemapSize: number;
}

/**
 * The panorama's size and its cube faces' edge: `width` × `width / 2`, a
 * power of two the GPU draws in one pass, and a face a quarter of the
 * width (90° each, about one face pixel per pixel), within the cube limit.
 */
export function panoramaSize(phone: boolean, limits: PanoramaLimits): { width: number; height: number; face: number } {
  const fits = (width: number) =>
    width <= limits.maxTextureSize && width <= limits.maxRenderbufferSize && width <= limits.maxViewport[0] && width / 2 <= limits.maxViewport[1];
  let width = phone ? PANORAMA_WIDTH_PHONE : PANORAMA_WIDTH;
  while (width > 256 && !fits(width)) width /= 2;
  let face = width / 4;
  while (face > 64 && face > limits.maxCubemapSize) face /= 2;
  return { width, height: width / 2, face };
}

/**
 * Whether RGBA pixels hold a picture: not every sampled pixel black, as a
 * lost context reads back. Samples about `samples` pixels across the image.
 */
export function hasPicture(pixels: Uint8Array | Uint8ClampedArray, samples = 4096): boolean {
  const count = Math.floor(pixels.length / 4);
  if (count === 0) return false;
  const step = Math.max(1, Math.floor(count / samples));
  for (let i = 0; i < count; i += step) {
    if (pixels[i * 4]! > 2 || pixels[i * 4 + 1]! > 2 || pixels[i * 4 + 2]! > 2) return true;
  }
  return false;
}

/** `<house>-360.jpg`, through the one naming rule for downloads. */
export function panoramaFileName(houseName: string): string {
  return exportFileName(houseName, 'jpg', '360');
}

/** The XMP namespace header an APP1 segment starts with, NUL-terminated. */
const XMP_HEADER = 'http://ns.adobe.com/xap/1.0/\0';
/** A JPEG segment's length field counts itself: at most 65535 bytes in all. */
const MAX_SEGMENT = 0xffff;

/** The GPano packet for a full `width` × `height` equirectangular panorama. */
export function panoramaXmp(width: number, height: number): string {
  const w = Math.round(width);
  const h = Math.round(height);
  return [
    '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:GPano="http://ns.google.com/photos/1.0/panorama/">',
    '<GPano:ProjectionType>equirectangular</GPano:ProjectionType>',
    '<GPano:UsePanoramaViewer>True</GPano:UsePanoramaViewer>',
    `<GPano:CroppedAreaImageWidthPixels>${w}</GPano:CroppedAreaImageWidthPixels>`,
    `<GPano:CroppedAreaImageHeightPixels>${h}</GPano:CroppedAreaImageHeightPixels>`,
    `<GPano:FullPanoWidthPixels>${w}</GPano:FullPanoWidthPixels>`,
    `<GPano:FullPanoHeightPixels>${h}</GPano:FullPanoHeightPixels>`,
    '<GPano:CroppedAreaLeftPixels>0</GPano:CroppedAreaLeftPixels>',
    '<GPano:CroppedAreaTopPixels>0</GPano:CroppedAreaTopPixels>',
    '</rdf:Description>',
    '</rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n');
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

/**
 * `jpeg` with `xmp` in an APP1 segment, after the start of image and the
 * JFIF/EXIF segments that must come first. Null when `jpeg` isn't a JPEG or
 * the packet doesn't fit one segment.
 */
export function withXmp(jpeg: Uint8Array, xmp: string): Uint8Array<ArrayBuffer> | null {
  if (!isJpeg(jpeg)) return null;
  const payload = new TextEncoder().encode(XMP_HEADER + xmp);
  const length = payload.length + 2;
  if (length > MAX_SEGMENT) return null;
  // Past SOI, and past any APP0 (JFIF) or APP1 (EXIF) already there.
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff && (jpeg[at + 1] === 0xe0 || jpeg[at + 1] === 0xe1)) {
    const size = (jpeg[at + 2]! << 8) | jpeg[at + 3]!;
    if (size < 2 || at + 2 + size > jpeg.length) return null;
    at += 2 + size;
  }
  const out = new Uint8Array(jpeg.length + 4 + payload.length);
  out.set(jpeg.subarray(0, at), 0);
  out[at] = 0xff;
  out[at + 1] = 0xe1;
  out[at + 2] = length >> 8;
  out[at + 3] = length & 0xff;
  out.set(payload, at + 4);
  out.set(jpeg.subarray(at), at + 4 + payload.length);
  return out;
}

/** The XMP packet in `jpeg`'s first XMP segment, or null. For tests and checks. */
export function readXmp(jpeg: Uint8Array): string | null {
  if (!isJpeg(jpeg)) return null;
  const header = new TextEncoder().encode(XMP_HEADER);
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff) {
    const marker = jpeg[at + 1]!;
    // Start of scan: the metadata is all before it.
    if (marker === 0xda) return null;
    const size = (jpeg[at + 2]! << 8) | jpeg[at + 3]!;
    if (size < 2) return null;
    const start = at + 4;
    const end = at + 2 + size;
    if (marker === 0xe1 && end - start >= header.length && header.every((byte, i) => jpeg[start + i] === byte)) {
      return new TextDecoder().decode(jpeg.subarray(start + header.length, end));
    }
    at = end;
  }
  return null;
}
