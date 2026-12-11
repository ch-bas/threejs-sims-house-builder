/**
 * The player's own 3D models as furniture (#1179): what is checked before a
 * picked GLB file is decoded at all, and how a placed piece names its model.
 *
 * A model is an ordinary piece of My furniture (`custom-box`, a box body)
 * that also names the GLB's bytes by `modelRef`, the SHA-256 of the file
 * (`lib/model-store.ts` keeps the bytes in IndexedDB). Wherever the bytes
 * can't be had (a share link, another device, an older build) the piece
 * draws as its box, which is also what it collides as and what the plan,
 * the SVG and the DXF draw.
 *
 * The file is untrusted: `inspectGlb` reads only the GLB's container and its
 * JSON, never decodes an image or a mesh, and refuses with a reason past the
 * caps (file size, triangles, texture size and count), for anything that
 * would fetch (a `uri` of any kind: the file must carry everything) and for
 * features the scene can't draw (compressed meshes or textures, rigs).
 *
 * How a piece names its model is `lib/model-ref.ts`, the light half the
 * schema and the scene read at once; this half loads with the import form.
 *
 * Pure: no React, no Three.js.
 */

import { MAX_PIECE_SIDE, MIN_PIECE_SIDE } from './custom-furniture';

/** Largest file read at all. */
export const MAX_MODEL_FILE_BYTES = 20 * 1024 * 1024;
/** Most triangles one model may draw (every node that shows a mesh counts it again). */
export const MAX_MODEL_TRIANGLES = 200_000;
/** Longest texture edge, in pixels. */
export const MAX_MODEL_TEXTURE_EDGE = 4096;
/** Most images one model may carry. */
export const MAX_MODEL_TEXTURES = 32;

/** Why a file isn't imported. */
export type ModelRefusal =
  | 'not-glb'
  | 'too-large'
  | 'external-files'
  | 'unsupported'
  | 'too-many-triangles'
  | 'texture-too-large'
  | 'too-many-textures'
  | 'no-geometry'
  | 'unreadable';

/** What the container says about a model that passed every check. */
export interface GlbSummary {
  triangles: number;
  textures: number;
  /** Longest edge of any texture, pixels (0 without textures). */
  maxTextureEdge: number;
}

export type GlbInspection = { ok: true; summary: GlbSummary } | { ok: false; refusal: ModelRefusal };

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

/** Extensions the loader reads; a model that requires any other is refused. */
const SUPPORTED_REQUIRED = new Set(['KHR_texture_transform', 'KHR_mesh_quantization', 'KHR_lights_punctual']);

function isSupportedRequired(name: unknown): boolean {
  return typeof name === 'string' && (name.startsWith('KHR_materials_') || SUPPORTED_REQUIRED.has(name));
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

/** The JSON chunk and the binary chunk of a GLB, or why not. */
function readContainer(bytes: Uint8Array): { json: Json; bin: Uint8Array | null } | ModelRefusal {
  if (bytes.byteLength < 20) return 'not-glb';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) return 'not-glb';
  if (view.getUint32(4, true) !== 2) return 'unsupported';
  const length = view.getUint32(8, true);
  if (length > bytes.byteLength || length < 20) return 'unreadable';
  let offset = 12;
  let json: Json | null = null;
  let bin: Uint8Array | null = null;
  while (offset + 8 <= length) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + chunkLength > length) return 'unreadable';
    const data = bytes.subarray(start, start + chunkLength);
    if (chunkType === CHUNK_JSON && json === null) {
      try {
        const parsed: unknown = JSON.parse(new TextDecoder().decode(data));
        if (!isObject(parsed)) return 'unreadable';
        json = parsed;
      } catch {
        return 'unreadable';
      }
    } else if (chunkType === CHUNK_BIN && bin === null) {
      bin = data;
    }
    offset = start + chunkLength;
  }
  return json ? { json, bin } : 'unreadable';
}

/** Triangles one primitive draws: a list, a strip or a fan; points and lines draw none. */
function primitiveTriangles(primitive: Json, accessors: unknown[]): number | null {
  const mode = primitive.mode === undefined ? 4 : primitive.mode;
  const attributes = isObject(primitive.attributes) ? primitive.attributes : {};
  const source = primitive.indices !== undefined ? primitive.indices : attributes.POSITION;
  const index = count(source);
  const accessor = index === null ? undefined : accessors[index];
  const vertices = isObject(accessor) ? count(accessor.count) : null;
  if (vertices === null) return null;
  if (mode === 4) return Math.floor(vertices / 3);
  if (mode === 5 || mode === 6) return Math.max(0, vertices - 2);
  if (mode === 0 || mode === 1 || mode === 2 || mode === 3) return 0;
  return null;
}

/** Width and height of a PNG or JPEG from its header, or null. */
export function imageSize(data: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // PNG: the signature, then IHDR's width and height.
  if (data.byteLength >= 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  // JPEG: walk the markers to the first start-of-frame.
  if (data.byteLength >= 4 && data[0] === 0xff && data[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 <= data.byteLength) {
      if (data[offset] !== 0xff) return null;
      const marker = data[offset + 1]!;
      if (marker === 0xff) {
        offset += 1;
        continue;
      }
      const segment = view.getUint16(offset + 2);
      const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isFrame) return { width: view.getUint16(offset + 7), height: view.getUint16(offset + 5) };
      if (segment < 2) return null;
      offset += 2 + segment;
    }
  }
  return null;
}

/** The bytes of buffer view `index` inside the GLB's binary chunk, or null. */
function bufferViewBytes(json: Json, bin: Uint8Array | null, index: unknown): Uint8Array | null {
  const at = count(index);
  const bufferView = at === null ? undefined : list(json.bufferViews)[at];
  if (!bin || !isObject(bufferView) || (bufferView.buffer ?? 0) !== 0) return null;
  const start = count(bufferView.byteOffset ?? 0);
  const length = count(bufferView.byteLength);
  if (start === null || length === null || start + length > bin.byteLength) return null;
  return bin.subarray(start, start + length);
}

/**
 * Check a picked file's bytes before anything decodes them: a GLB (glTF 2.0
 * binary) that carries every buffer and image itself, needs no extension
 * the loader lacks, has no rig, and stays under the caps.
 */
export function inspectGlb(bytes: Uint8Array): GlbInspection {
  const refuse = (refusal: ModelRefusal): GlbInspection => ({ ok: false, refusal });
  if (bytes.byteLength > MAX_MODEL_FILE_BYTES) return refuse('too-large');
  const container = readContainer(bytes);
  if (typeof container === 'string') return refuse(container);
  const { json, bin } = container;
  const asset = isObject(json.asset) ? json.asset : null;
  if (!asset || typeof asset.version !== 'string' || !asset.version.startsWith('2')) return refuse('unsupported');
  // Everything inside the file: no uri of any kind, so nothing is fetched (and the page's CSP never meets a data: or blob: URL).
  for (const entry of [...list(json.buffers), ...list(json.images)]) {
    if (isObject(entry) && entry.uri !== undefined) return refuse('external-files');
  }
  if (!list(json.extensionsRequired).every(isSupportedRequired)) return refuse('unsupported');
  // A rig would need its own cloning and pose; the scene draws still furniture.
  if (list(json.skins).length > 0) return refuse('unsupported');

  const accessors = list(json.accessors);
  const meshes = list(json.meshes);
  let triangles = 0;
  for (const node of list(json.nodes)) {
    if (!isObject(node) || node.mesh === undefined) continue;
    const meshIndex = count(node.mesh);
    const mesh = meshIndex === null ? undefined : meshes[meshIndex];
    if (!isObject(mesh)) return refuse('unreadable');
    for (const primitive of list(mesh.primitives)) {
      if (!isObject(primitive)) return refuse('unreadable');
      const drawn = primitiveTriangles(primitive, accessors);
      if (drawn === null) return refuse('unreadable');
      triangles += drawn;
    }
    if (triangles > MAX_MODEL_TRIANGLES) return refuse('too-many-triangles');
  }
  if (triangles === 0) return refuse('no-geometry');

  const images = list(json.images);
  if (images.length > MAX_MODEL_TEXTURES) return refuse('too-many-textures');
  let maxTextureEdge = 0;
  for (const image of images) {
    if (!isObject(image)) return refuse('unreadable');
    if (image.mimeType !== 'image/png' && image.mimeType !== 'image/jpeg') return refuse('unsupported');
    const data = bufferViewBytes(json, bin, image.bufferView);
    const size = data && imageSize(data);
    if (!size) return refuse('unreadable');
    const edge = Math.max(size.width, size.height);
    if (edge > MAX_MODEL_TEXTURE_EDGE) return refuse('texture-too-large');
    maxTextureEdge = Math.max(maxTextureEdge, edge);
  }
  return { ok: true, summary: { triangles, textures: images.length, maxTextureEdge } };
}

/** A model's size, metres: x across (width), z front to back (depth), y up (height). */
export interface ModelSize {
  width: number;
  depth: number;
  height: number;
}

/**
 * The size the form starts at: the model's own, in metres as glTF says.
 * Many downloaded models are drawn in centimetres or millimetres, so one
 * longer than any piece is read in those first; one that still doesn't fit
 * (or a speck) is scaled to a metre on its longest side. Each side is then
 * kept within a piece's limits (a flat model gets the thinnest side).
 */
export function firstModelSize(size: ModelSize): ModelSize {
  const longest = Math.max(size.width, size.depth, size.height);
  let scale = 1;
  if (!(longest > 0) || !Number.isFinite(longest)) return { width: 1, depth: 1, height: 1 };
  if (longest > MAX_PIECE_SIDE) scale = [0.01, 0.001].find((factor) => longest * factor <= MAX_PIECE_SIDE && longest * factor >= 0.2) ?? 1 / longest;
  else if (longest < MIN_PIECE_SIDE) scale = 1 / longest;
  const side = (value: number): number => Math.min(MAX_PIECE_SIDE, Math.max(MIN_PIECE_SIDE, Math.round(value * scale * 1000) / 1000));
  return { width: side(size.width), depth: side(size.depth), height: side(size.height) };
}

/**
 * All three sides after one was set to `value`, keeping the model's
 * proportions (`base`, the model's own size): null when that side of the
 * model is flat or `value` isn't a length. The other sides are rounded to
 * the millimetre and never thinner than a piece may be; the form's check
 * refuses one past the limits.
 */
export function proportionalSides(base: ModelSize, side: keyof ModelSize, value: number): ModelSize | null {
  const from = base[side];
  if (!(from > 1e-6) || !(value > 0) || !Number.isFinite(value)) return null;
  const scale = value / from;
  const other = (metres: number): number => Math.max(MIN_PIECE_SIDE, Math.round(metres * scale * 1000) / 1000);
  const sides: ModelSize = { width: other(base.width), depth: other(base.depth), height: other(base.height) };
  sides[side] = value;
  return sides;
}
