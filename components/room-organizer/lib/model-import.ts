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
 * JSON, never decodes an image or a mesh, and refuses with a reason anything
 * the loader could turn into a hang or a large allocation, both on import and
 * before every load from the store:
 * - every count is capped before it is walked (nodes, meshes, primitives,
 *   accessors, buffer views, materials, textures, samplers, images);
 * - every accessor has a buffer view and fits inside it, and every buffer
 *   view fits inside the file's own binary chunk (the loader zero-fills an
 *   accessor without one, whatever its count); sparse accessors are refused;
 * - nothing fetches: no `uri` anywhere, one buffer at most, the file's own;
 * - every `extensions` object anywhere holds only extensions on an allow-list
 *   (materials, texture transform, quantization, lights, which are dropped):
 *   no instancing, compression or other formats; no rigs, morph targets,
 *   animations, points or lines;
 * - the container is read as the loader reads it: its declared length is the
 *   file's, one JSON chunk first, one binary chunk second, no other of either;
 * - buffer views don't overlap (their lengths sum to at most the binary
 *   chunk), primitives use only the standard attributes, each as long as the
 *   positions and of the type glTF gives it, and the buffers the loader
 *   makes of the accessors they use (an interleaved slice once, at its
 *   stride) sum to at most the binary chunk;
 * - triangles (per node that shows a mesh), vertices, each texture's edge and
 *   all textures' pixels together (again per extra sampler an image is used
 *   with) are capped; texture sizes come from the PNG header (IHDR first) and
 *   the JPEG's one frame header, and the decoded image must match them.
 *
 * How a piece names its model is `lib/model-ref.ts`, the light half the
 * schema and the scene read at once; this half loads with the import form
 * and the model loader.
 *
 * Pure: no React, no Three.js.
 */

import { MAX_PIECE_SIDE, MIN_PIECE_SIDE } from './custom-furniture';

/** Largest file read at all. */
export const MAX_MODEL_FILE_BYTES = 20 * 1024 * 1024;
/** Most triangles one model may draw (every node that shows a mesh counts it again). */
export const MAX_MODEL_TRIANGLES = 200_000;
/** Most vertices all of a model's primitives hold together. */
export const MAX_MODEL_VERTICES = 300_000;
/** Longest texture edge, in pixels. */
export const MAX_MODEL_TEXTURE_EDGE = 4096;
/** Most images (and textures, and samplers) one model may carry. */
export const MAX_MODEL_TEXTURES = 32;
/** All of a model's images decoded together, pixels: four textures of the largest edge. */
export const MAX_MODEL_TEXTURE_PIXELS = 4 * MAX_MODEL_TEXTURE_EDGE * MAX_MODEL_TEXTURE_EDGE;

/** Most objects of each kind a model may hold, checked before any list is walked. */
export const MODEL_LIMITS = {
  nodes: 2000,
  meshes: 1000,
  primitives: 2000,
  accessors: 4000,
  bufferViews: 4000,
  materials: 256,
  scenes: 16,
  cameras: 16,
} as const;

/** Deepest nesting of the JSON walked for extensions. */
const MAX_JSON_DEPTH = 64;

/** Why a file isn't imported. */
export type ModelRefusal =
  | 'not-glb'
  | 'too-large'
  | 'external-files'
  | 'unsupported'
  | 'too-many-triangles'
  | 'too-complex'
  | 'texture-too-large'
  | 'too-many-textures'
  | 'textures-too-large'
  | 'no-geometry'
  | 'unreadable';

/** What the container says about a model that passed every check. */
export interface GlbSummary {
  triangles: number;
  vertices: number;
  textures: number;
  /** Longest edge of any texture, pixels (0 without textures). */
  maxTextureEdge: number;
  /** All textures' pixels together. */
  texturePixels: number;
}

export type GlbInspection = { ok: true; summary: GlbSummary } | { ok: false; refusal: ModelRefusal };

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

/** Extensions the loader may act on; any other anywhere in the file is refused. */
const ALLOWED_EXTENSIONS = new Set(['KHR_texture_transform', 'KHR_mesh_quantization', 'KHR_lights_punctual']);

function isAllowedExtension(name: unknown): boolean {
  return typeof name === 'string' && (name.startsWith('KHR_materials_') || ALLOWED_EXTENSIONS.has(name));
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

/** Thrown inside the walk; turned into the refusal at the top. */
class Refused extends Error {
  constructor(readonly refusal: ModelRefusal) {
    super(refusal);
  }
}

function refuseWith(refusal: ModelRefusal): never {
  throw new Refused(refusal);
}

/** `json[key]` as a list of at most `max` objects; refuses a longer list or one holding anything else. */
function objects(json: Json, key: string, max: number, refusal: ModelRefusal = 'too-complex'): Json[] {
  const value = json[key];
  if (value === undefined) return [];
  if (!Array.isArray(value)) refuseWith('unreadable');
  if (value.length > max) refuseWith(refusal);
  for (const entry of value) if (!isObject(entry)) refuseWith('unreadable');
  return value as Json[];
}

/** An index into a list of `length`, or a refusal. */
function indexInto(value: unknown, length: number): number {
  const at = count(value);
  if (at === null || at >= length) refuseWith('unreadable');
  return at;
}

/** The JSON chunk and the binary chunk of a GLB, or why not. */
function readContainer(bytes: Uint8Array): { json: Json; bin: Uint8Array | null } | ModelRefusal {
  if (bytes.byteLength < 20) return 'not-glb';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) return 'not-glb';
  if (view.getUint32(4, true) !== 2) return 'unsupported';
  const length = view.getUint32(8, true);
  // The loader reads chunks up to the declared length, keeping the LAST JSON
  // and BIN chunk it meets: the length must be the file's, the JSON chunk
  // first, the BIN chunk (if any) second, and neither may come again.
  if (length !== bytes.byteLength) return 'unreadable';
  let offset = 12;
  let index = 0;
  let json: Json | null = null;
  let bin: Uint8Array | null = null;
  while (offset < length) {
    if (offset + 8 > length) return 'unreadable';
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + chunkLength > length) return 'unreadable';
    const data = bytes.subarray(start, start + chunkLength);
    if (index === 0) {
      if (chunkType !== CHUNK_JSON) return 'unreadable';
      try {
        const parsed: unknown = JSON.parse(new TextDecoder().decode(data));
        if (!isObject(parsed)) return 'unreadable';
        json = parsed;
      } catch {
        return 'unreadable';
      }
    } else if (chunkType === CHUNK_JSON || (chunkType === CHUNK_BIN && index !== 1)) {
      return 'unreadable';
    } else if (chunkType === CHUNK_BIN) {
      bin = data;
    }
    // Any other chunk type is skipped, as the loader skips it.
    offset = start + chunkLength;
    index += 1;
  }
  return json && offset === length ? { json, bin } : 'unreadable';
}

/**
 * Every `extensions` object anywhere in the JSON holds only allowed names,
 * and nothing anywhere names a `uri`. Walked without recursion, to a depth.
 */
function checkEverywhere(json: Json): void {
  const stack: Array<[unknown, number]> = [[json, 0]];
  while (stack.length > 0) {
    const [value, depth] = stack.pop()!;
    if (depth > MAX_JSON_DEPTH) refuseWith('unreadable');
    if (Array.isArray(value)) {
      for (const entry of value) if (typeof entry === 'object' && entry !== null) stack.push([entry, depth + 1]);
      continue;
    }
    if (!isObject(value)) continue;
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'extras') continue;
      if (key === 'uri') refuseWith('external-files');
      if (key === 'extensions') {
        if (!isObject(inner)) refuseWith('unreadable');
        if (!Object.keys(inner).every(isAllowedExtension)) refuseWith('unsupported');
      }
      if (typeof inner === 'object' && inner !== null) stack.push([inner, depth + 1]);
    }
  }
  for (const key of ['extensionsUsed', 'extensionsRequired']) {
    if (!list(json[key]).every(isAllowedExtension)) refuseWith('unsupported');
  }
}

const COMPONENT_BYTES: Readonly<Record<number, number>> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COMPONENTS: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * Each buffer view inside the binary chunk, and all of them together no
 * longer than it: the loader copies every view, so views laid over the same
 * bytes again and again would copy the file hundreds of times.
 */
function checkBufferViews(json: Json, bin: Uint8Array | null): Json[] {
  const buffers = objects(json, 'buffers', 1, 'unsupported');
  const views = objects(json, 'bufferViews', MODEL_LIMITS.bufferViews);
  if (views.length > 0 && (!bin || buffers.length !== 1)) refuseWith('unreadable');
  let total = 0;
  for (const view of views) {
    // The file's own binary chunk only: another buffer index would be fetched from the page's address.
    if (view.buffer !== 0) refuseWith('unsupported');
    const start = count(view.byteOffset ?? 0);
    const length = count(view.byteLength);
    if (start === null || length === null || !bin || start + length > bin.byteLength) refuseWith('unreadable');
    total += length;
    if (total > bin.byteLength) refuseWith('unreadable');
    if (view.byteStride !== undefined) {
      const stride = count(view.byteStride);
      if (stride === null || stride < 4 || stride > 252) refuseWith('unreadable');
    }
  }
  return views;
}

interface Accessor {
  count: number;
  type: string;
  componentType: number;
  /**
   * The buffer the loader makes of it, keyed as the loader caches it: an
   * accessor of its own, or an interleaved slice of a strided view that
   * accessors of the same view, component type, slice and count share.
   */
  buffer: string;
  /** That buffer's bytes: count × element, or count × stride when interleaved. */
  bytes: number;
}

const FLOAT = 5126;
const BYTE = 5120;
const UNSIGNED_BYTE = 5121;
const SHORT = 5122;
const UNSIGNED_SHORT = 5123;

/**
 * The vertex attributes a still, textured model draws with, each with the
 * types and component types glTF allows (with KHR_mesh_quantization); any
 * other attribute is refused (the loader would upload it too).
 */
const ATTRIBUTES: ReadonlyMap<string, { types: readonly string[]; components: readonly number[] }> = new Map([
  ['POSITION', { types: ['VEC3'], components: [FLOAT, BYTE, UNSIGNED_BYTE, SHORT, UNSIGNED_SHORT] }],
  ['NORMAL', { types: ['VEC3'], components: [FLOAT, BYTE, SHORT] }],
  ['TANGENT', { types: ['VEC4'], components: [FLOAT, BYTE, SHORT] }],
  ['TEXCOORD_0', { types: ['VEC2'], components: [FLOAT, BYTE, UNSIGNED_BYTE, SHORT, UNSIGNED_SHORT] }],
  ['TEXCOORD_1', { types: ['VEC2'], components: [FLOAT, BYTE, UNSIGNED_BYTE, SHORT, UNSIGNED_SHORT] }],
  ['COLOR_0', { types: ['VEC3', 'VEC4'], components: [FLOAT, UNSIGNED_BYTE, UNSIGNED_SHORT] }],
]);

/**
 * Each accessor: a known layout, a buffer view it fits inside (none would be
 * zero-filled to its count), no sparse storage. Returns each one's count.
 */
function checkAccessors(json: Json, views: readonly Json[]): Accessor[] {
  return objects(json, 'accessors', MODEL_LIMITS.accessors).map((accessor, at) => {
    if (accessor.sparse !== undefined) refuseWith('unsupported');
    const componentType = typeof accessor.componentType === 'number' ? accessor.componentType : NaN;
    const componentBytes = COMPONENT_BYTES[componentType];
    const components = typeof accessor.type === 'string' && Object.hasOwn(TYPE_COMPONENTS, accessor.type) ? TYPE_COMPONENTS[accessor.type] : undefined;
    // Matrices only serve rigs and instancing, which are refused.
    if (componentBytes === undefined || components === undefined) refuseWith('unsupported');
    const items = count(accessor.count);
    if (items === null || items < 1) refuseWith('unreadable');
    if (items > MAX_MODEL_VERTICES * 3) refuseWith('too-complex');
    if (accessor.bufferView === undefined) refuseWith('unreadable');
    const view = views[indexInto(accessor.bufferView, views.length)]!;
    const offset = count(accessor.byteOffset ?? 0);
    if (offset === null) refuseWith('unreadable');
    const element = componentBytes * components;
    const stride = count(view.byteStride) ?? element;
    if (stride < element) refuseWith('unreadable');
    if (offset + stride * (items - 1) + element > (view.byteLength as number)) refuseWith('unreadable');
    // As the loader reads it: a strided view other than the element's size is an interleaved buffer of count × stride.
    const interleaved = view.byteStride !== undefined && stride !== element;
    const buffer = interleaved ? `ib:${String(accessor.bufferView)}:${componentType}:${Math.floor(offset / stride)}:${items}` : `a:${at}`;
    return { count: items, type: accessor.type as string, componentType, buffer, bytes: items * (interleaved ? stride : element) };
  });
}

/** Triangles a primitive draws: lists, strips and fans; anything else is refused. */
function primitiveTriangles(mode: number, vertices: number): number {
  if (mode === 4) return Math.floor(vertices / 3);
  return Math.max(0, vertices - 2);
}

/**
 * The meshes' triangles each and the vertices of all of them. Only the
 * standard attributes, each as long as the positions, and all the accessors
 * the primitives draw from together no larger than the binary chunk: the
 * same bytes read as a hundred attributes would be uploaded a hundred times.
 */
function checkMeshes(json: Json, accessors: readonly Accessor[], materials: number, binBytes: number): { triangles: number[]; vertices: number } {
  const meshes = objects(json, 'meshes', MODEL_LIMITS.meshes);
  let primitives = 0;
  let vertices = 0;
  const buffers = new Set<string>();
  let usedBytes = 0;
  const use = (at: number): Accessor => {
    const accessor = accessors[at]!;
    if (!buffers.has(accessor.buffer)) {
      buffers.add(accessor.buffer);
      usedBytes += accessor.bytes;
      if (usedBytes > binBytes) refuseWith('unreadable');
    }
    return accessor;
  };
  const triangles = meshes.map((mesh) => {
    const parts = objects(mesh, 'primitives', MODEL_LIMITS.primitives);
    primitives += parts.length;
    if (primitives > MODEL_LIMITS.primitives) refuseWith('too-complex');
    let drawn = 0;
    for (const primitive of parts) {
      const mode = primitive.mode === undefined ? 4 : primitive.mode;
      if (mode !== 4 && mode !== 5 && mode !== 6) refuseWith('unsupported');
      // Morph targets: refused, as animations are.
      if (primitive.targets !== undefined) refuseWith('unsupported');
      if (!isObject(primitive.attributes)) refuseWith('unreadable');
      const position = use(indexInto(primitive.attributes.POSITION, accessors.length));
      for (const [name, index] of Object.entries(primitive.attributes)) {
        const allowed = ATTRIBUTES.get(name);
        if (!allowed) refuseWith('unsupported');
        const attribute = use(indexInto(index, accessors.length));
        if (!allowed.types.includes(attribute.type) || !allowed.components.includes(attribute.componentType)) refuseWith('unreadable');
        if (attribute.count !== position.count) refuseWith('unreadable');
      }
      vertices += position.count;
      if (vertices > MAX_MODEL_VERTICES) refuseWith('too-complex');
      let drawnVertices = position.count;
      if (primitive.indices !== undefined) {
        const indices = use(indexInto(primitive.indices, accessors.length));
        if (indices.type !== 'SCALAR' || ![5121, 5123, 5125].includes(indices.componentType)) refuseWith('unreadable');
        drawnVertices = indices.count;
      }
      if (primitive.material !== undefined) indexInto(primitive.material, materials);
      drawn += primitiveTriangles(mode as number, drawnVertices);
    }
    return drawn;
  });
  return { triangles, vertices };
}

/**
 * The node graph: each node at most once anywhere (as a scene's root or a
 * child), so nothing is cloned or loops; no rigs; the triangles every node
 * that shows a mesh draws.
 */
function checkNodes(json: Json, meshTriangles: readonly number[]): number {
  const nodes = objects(json, 'nodes', MODEL_LIMITS.nodes);
  const scenes = objects(json, 'scenes', MODEL_LIMITS.scenes);
  objects(json, 'cameras', MODEL_LIMITS.cameras);
  // Rigs and animations: the scene draws still furniture.
  objects(json, 'skins', 0, 'unsupported');
  objects(json, 'animations', 0, 'unsupported');
  const placed = new Uint8Array(nodes.length);
  const place = (value: unknown): void => {
    const at = indexInto(value, nodes.length);
    if (placed[at]) refuseWith('unreadable');
    placed[at] = 1;
  };
  for (const scene of scenes) for (const root of list(scene.nodes)) place(root);
  let triangles = 0;
  for (const node of nodes) {
    if (node.skin !== undefined) refuseWith('unsupported');
    if (node.weights !== undefined) refuseWith('unsupported');
    for (const child of list(node.children)) place(child);
    if (node.mesh !== undefined) {
      triangles += meshTriangles[indexInto(node.mesh, meshTriangles.length)]!;
      if (triangles > MAX_MODEL_TRIANGLES) refuseWith('too-many-triangles');
    }
  }
  return triangles;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR = 0x49484452;

/** A start-of-frame marker: the one that gives the image's size. */
function isFrameMarker(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/** Markers with a length a JPEG may carry outside its scans: tables, restart interval, comments, APPn. */
function isTableMarker(marker: number): boolean {
  return marker === 0xc4 || marker === 0xcc || marker === 0xdb || marker === 0xdd || marker === 0xfe || (marker >= 0xe0 && marker <= 0xef);
}

/**
 * A JPEG's size from its one frame header. The whole file is walked, scans
 * included, so a small decoy frame can't hide the real one behind it:
 * a second frame, a marker it doesn't know, a restart or a scan before the
 * frame, or a height set later (DNL) are refused.
 */
function jpegSize(data: Uint8Array, view: DataView): { width: number; height: number } | null {
  let offset = 2;
  let size: { width: number; height: number } | null = null;
  let inScan = false;
  while (offset < data.byteLength) {
    if (inScan) {
      // Entropy-coded bytes: FF 00 is a data byte, FF D0-D7 a restart, FF FF fill.
      if (data[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const next = data[offset + 1];
      if (next === undefined) break;
      if (next === 0xff) offset += 1;
      else if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) offset += 2;
      else inScan = false;
      continue;
    }
    if (data[offset] !== 0xff) return null;
    const marker = data[offset + 1];
    if (marker === undefined) break;
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // TEM and restarts carry no length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      if (!size) return null;
      offset += 2;
      continue;
    }
    if (marker === 0xd9) break;
    if (offset + 4 > data.byteLength) break;
    const segment = view.getUint16(offset + 2);
    if (segment < 2) return null;
    if (isFrameMarker(marker)) {
      if (size || segment < 8 || offset + 9 > data.byteLength) return null;
      size = { width: view.getUint16(offset + 7), height: view.getUint16(offset + 5) };
    } else if (marker === 0xda) {
      if (!size) return null;
      inScan = true;
    } else if (!isTableMarker(marker)) {
      return null;
    }
    offset += 2 + segment;
  }
  return size;
}

/** Width and height of a PNG (its IHDR, the first chunk) or a JPEG (its one frame), or null. */
export function imageSize(data: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.byteLength >= 24 && PNG_SIGNATURE.every((byte, at) => data[at] === byte)) {
    if (view.getUint32(8) !== 13 || view.getUint32(12) !== IHDR) return null;
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (data.byteLength >= 4 && data[0] === 0xff && data[1] === 0xd8) return jpegSize(data, view);
  return null;
}

/** A decoded image is the size its header said (turned a quarter by its EXIF orientation at most). */
export function decodedAsChecked(bitmap: { width: number; height: number }, expected: { width: number; height: number }): boolean {
  const same = bitmap.width === expected.width && bitmap.height === expected.height;
  const turned = bitmap.width === expected.height && bitmap.height === expected.width;
  return same || turned;
}

/** The images (PNG or JPEG in the binary chunk), their sizes and pixels together; textures and samplers in range. */
function checkImages(json: Json, views: readonly Json[], bin: Uint8Array | null): { textures: number; maxTextureEdge: number; texturePixels: number } {
  const images = objects(json, 'images', MAX_MODEL_TEXTURES, 'too-many-textures');
  const textures = objects(json, 'textures', MAX_MODEL_TEXTURES, 'too-many-textures');
  const samplers = objects(json, 'samplers', MAX_MODEL_TEXTURES, 'too-many-textures');
  for (const texture of textures) {
    if (texture.source !== undefined) indexInto(texture.source, images.length);
    if (texture.sampler !== undefined) indexInto(texture.sampler, samplers.length);
  }
  let maxTextureEdge = 0;
  let texturePixels = 0;
  const pixels: number[] = [];
  for (const image of images) {
    if (image.mimeType !== 'image/png' && image.mimeType !== 'image/jpeg') refuseWith('unsupported');
    if (image.bufferView === undefined || !bin) refuseWith('unreadable');
    const view = views[indexInto(image.bufferView, views.length)]!;
    const start = view.byteOffset === undefined ? 0 : (view.byteOffset as number);
    const size = imageSize(bin.subarray(start, start + (view.byteLength as number)));
    if (!size || size.width < 1 || size.height < 1) refuseWith('unreadable');
    const edge = Math.max(size.width, size.height);
    if (edge > MAX_MODEL_TEXTURE_EDGE) refuseWith('texture-too-large');
    maxTextureEdge = Math.max(maxTextureEdge, edge);
    pixels.push(size.width * size.height);
    texturePixels += size.width * size.height;
    if (texturePixels > MAX_MODEL_TEXTURE_PIXELS) refuseWith('textures-too-large');
  }
  // One image under two samplers is two textures on the GPU: each pair counts its pixels again.
  const pairs = new Set<string>();
  let gpuPixels = 0;
  for (const texture of textures) {
    if (texture.source === undefined) continue;
    const pair = `${String(texture.source)}:${String(texture.sampler)}`;
    if (pairs.has(pair)) continue;
    pairs.add(pair);
    gpuPixels += pixels[texture.source as number]!;
    if (gpuPixels > MAX_MODEL_TEXTURE_PIXELS) refuseWith('textures-too-large');
  }
  return { textures: images.length, maxTextureEdge, texturePixels: Math.max(texturePixels, gpuPixels) };
}

/**
 * Check a file's bytes before anything decodes them, on import and before
 * every load from the store: see the module comment for what is refused.
 */
export function inspectGlb(bytes: Uint8Array): GlbInspection {
  if (bytes.byteLength > MAX_MODEL_FILE_BYTES) return { ok: false, refusal: 'too-large' };
  const container = readContainer(bytes);
  if (typeof container === 'string') return { ok: false, refusal: container };
  const { json, bin } = container;
  try {
    const asset = isObject(json.asset) ? json.asset : null;
    if (!asset || typeof asset.version !== 'string' || !asset.version.startsWith('2')) refuseWith('unsupported');
    // Every list's length first, before anything walks one.
    for (const [key, max] of Object.entries(MODEL_LIMITS)) objects(json, key, max);
    for (const key of ['images', 'textures', 'samplers']) objects(json, key, MAX_MODEL_TEXTURES, 'too-many-textures');
    checkEverywhere(json);
    const views = checkBufferViews(json, bin);
    const accessors = checkAccessors(json, views);
    const materials = objects(json, 'materials', MODEL_LIMITS.materials).length;
    const images = checkImages(json, views, bin);
    const meshes = checkMeshes(json, accessors, materials, bin?.byteLength ?? 0);
    const triangles = checkNodes(json, meshes.triangles);
    if (triangles === 0) refuseWith('no-geometry');
    return { ok: true, summary: { triangles, vertices: meshes.vertices, ...images } };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, refusal: error.refusal };
    return { ok: false, refusal: 'unreadable' };
  }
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
