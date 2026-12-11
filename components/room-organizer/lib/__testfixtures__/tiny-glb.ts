/**
 * A small GLB built by hand for the model import tests (#1179): one box
 * mesh of `size` metres (12 triangles), optionally with one embedded image
 * and a hook to change the JSON before it is written.
 */

export interface TinyGlbOptions {
  /** Width, height, depth of the box, metres. */
  size?: readonly [number, number, number];
  /** An image carried in the binary chunk and used as the material's base colour map. */
  image?: { bytes: Uint8Array; mimeType: string };
  /** Zero bytes appended to the binary chunk as one more buffer view (index 2 without an image, 3 with one). */
  extraBytes?: number;
  /** Change the JSON (add a uri, an extension, more nodes…) before it is written. */
  edit?: (json: Record<string, unknown>) => void;
}

function pad(bytes: Uint8Array, fill: number): Uint8Array {
  const padded = new Uint8Array(Math.ceil(bytes.byteLength / 4) * 4).fill(fill);
  padded.set(bytes);
  return padded;
}

export function tinyGlb(options: TinyGlbOptions = {}): Uint8Array {
  const [w, h, d] = options.size ?? [1, 0.5, 0.4];
  const x = w / 2;
  const z = d / 2;
  const positions = new Float32Array([
    -x, 0, -z, x, 0, -z, x, h, -z, -x, h, -z,
    -x, 0, z, x, 0, z, x, h, z, -x, h, z,
  ]);
  const indices = new Uint16Array([
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4,
    3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
  ]);
  const parts: Uint8Array[] = [new Uint8Array(positions.buffer), new Uint8Array(indices.buffer)];
  const bufferViews: Record<string, unknown>[] = [
    { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
    { buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength },
  ];
  let offset = positions.byteLength + indices.byteLength;
  const json: Record<string, unknown> = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'box' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.8, 0.3, 0.2, 1] } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-x, 0, -z], max: [x, h, z] },
      { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
    ],
    bufferViews,
    buffers: [{ byteLength: 0 }],
  };
  if (options.image) {
    const start = Math.ceil(offset / 4) * 4;
    if (start > offset) parts.push(new Uint8Array(start - offset));
    parts.push(options.image.bytes);
    bufferViews.push({ buffer: 0, byteOffset: start, byteLength: options.image.bytes.byteLength });
    offset = start + options.image.bytes.byteLength;
    json.images = [{ bufferView: 2, mimeType: options.image.mimeType }];
    json.textures = [{ source: 0 }];
    json.materials = [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }];
  }
  if (options.extraBytes) {
    const start = Math.ceil(offset / 4) * 4;
    if (start > offset) parts.push(new Uint8Array(start - offset));
    parts.push(new Uint8Array(options.extraBytes));
    bufferViews.push({ buffer: 0, byteOffset: start, byteLength: options.extraBytes });
    offset = start + options.extraBytes;
  }
  const bin = new Uint8Array(offset);
  let at = 0;
  for (const part of parts) {
    bin.set(part, at);
    at += part.byteLength;
  }
  (json.buffers as Record<string, unknown>[])[0]!.byteLength = bin.byteLength;
  options.edit?.(json);
  const jsonChunk = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const binChunk = pad(bin, 0);
  const total = 12 + 8 + jsonChunk.byteLength + 8 + binChunk.byteLength;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonChunk.byteLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(jsonChunk, 20);
  const binAt = 20 + jsonChunk.byteLength;
  view.setUint32(binAt, binChunk.byteLength, true);
  view.setUint32(binAt + 4, 0x004e4942, true);
  out.set(binChunk, binAt + 8);
  return out;
}

/** The first bytes of a PNG of `width` × `height` (signature and IHDR): enough for a size check. */
export function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

/** The first bytes of a baseline JPEG of `width` × `height` (SOI, an APP0, SOF0). */
export function jpegHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, 0, 0, 0, 0, 0x03,
  ]);
  const view = new DataView(bytes.buffer);
  view.setUint16(13, height);
  view.setUint16(15, width);
  return bytes;
}
