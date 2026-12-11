import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { jpegHeader, pngHeader, tinyGlb } from './__testfixtures__/tiny-glb';
import { MAX_PIECE_SIDE, MIN_PIECE_SIDE } from './custom-furniture';
import {
  MAX_MODEL_FILE_BYTES,
  MAX_MODEL_TEXTURE_EDGE,
  MAX_MODEL_TEXTURE_PIXELS,
  MAX_MODEL_TEXTURES,
  MAX_MODEL_TRIANGLES,
  MAX_MODEL_VERTICES,
  MODEL_LIMITS,
  decodedAsChecked,
  firstModelSize,
  imageSize,
  inspectGlb,
  proportionalSides,
} from './model-import';
import { isModelRef, itemModelRef, modelRefsOf } from './model-ref';
import type { FurnitureItem } from './types';

const REF = `sha256-${'a'.repeat(64)}`;

function refusalOf(bytes: Uint8Array): string | null {
  const inspection = inspectGlb(bytes);
  return inspection.ok ? null : inspection.refusal;
}

type JsonObject = Record<string, unknown>;
const at = (json: JsonObject, key: string): JsonObject[] => json[key] as JsonObject[];
const primitiveOf = (json: JsonObject): JsonObject => (at(json, 'meshes')[0]!.primitives as JsonObject[])[0]!;

/** `glb` with `chunks` appended after its own, the declared length the new file's unless given. */
function withChunks(glb: Uint8Array, chunks: ReadonlyArray<{ type: number; data: Uint8Array }>, declared?: number): Uint8Array {
  const extra = chunks.reduce((sum, chunk) => sum + 8 + chunk.data.byteLength, 0);
  const out = new Uint8Array(glb.byteLength + extra);
  out.set(glb);
  const view = new DataView(out.buffer);
  let offset = glb.byteLength;
  for (const chunk of chunks) {
    view.setUint32(offset, chunk.data.byteLength, true);
    view.setUint32(offset + 4, chunk.type, true);
    out.set(chunk.data, offset + 8);
    offset += 8 + chunk.data.byteLength;
  }
  view.setUint32(8, declared ?? out.byteLength, true);
  return out;
}

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

function jsonChunk(json: unknown): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = new Uint8Array(Math.ceil(text.byteLength / 4) * 4).fill(0x20);
  padded.set(text);
  return padded;
}

/** The JSON of `glb`, read back. */
function jsonOf(glb: Uint8Array): JsonObject {
  const length = new DataView(glb.buffer, glb.byteOffset).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length))) as JsonObject;
}

/** A JPEG marker segment: FF, the marker, its length, its payload. */
function segment(marker: number, payload: readonly number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

/** A start-of-frame payload: 8-bit, `height` × `width`, three components. */
function frame(width: number, height: number): number[] {
  return [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
}

const SOS = segment(0xda, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0]);

describe('inspectGlb (#1179)', () => {
  it('passes a small model and counts its triangles', () => {
    const inspection = inspectGlb(tinyGlb());
    expect(inspection).toEqual({ ok: true, summary: { triangles: 12, vertices: 8, textures: 0, maxTextureEdge: 0, texturePixels: 0 } });
  });

  it('refuses what is not a GLB, or a broken one', () => {
    expect(refusalOf(new TextEncoder().encode('{"asset":{"version":"2.0"}}'))).toBe('not-glb');
    expect(refusalOf(new Uint8Array(4))).toBe('not-glb');
    const truncated = tinyGlb().slice(0, 40);
    expect(refusalOf(truncated)).toBe('unreadable');
    const version1 = tinyGlb();
    new DataView(version1.buffer).setUint32(4, 1, true);
    expect(refusalOf(version1)).toBe('unsupported');
  });

  it('refuses a file over the size cap before reading it', () => {
    const big = new Uint8Array(MAX_MODEL_FILE_BYTES + 1);
    expect(refusalOf(big)).toBe('too-large');
  });

  it('refuses any uri: external files and data URLs alike', () => {
    expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'buffers')[0]!.uri = 'https://example.com/x.bin') }))).toBe('external-files');
    expect(refusalOf(tinyGlb({ edit: (json) => (json.images = [{ uri: 'data:image/png;base64,AAAA' }]) }))).toBe('external-files');
  });

  it('reads the file’s own buffer only: no second buffer, no other buffer index (minor 5)', () => {
    expect(refusalOf(tinyGlb({ edit: (json) => at(json, 'buffers').push({ byteLength: 4 }) }))).toBe('unsupported');
    expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'bufferViews')[0]!.buffer = 1) }))).toBe('unsupported');
    expect(refusalOf(tinyGlb({ edit: (json) => delete at(json, 'bufferViews')[0]!.buffer }))).toBe('unsupported');
    expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'bufferViews')[0]!.byteLength = 10_000) }))).toBe('unreadable');
  });

  describe('accessors (blocker 1)', () => {
    it('refuses an accessor with no buffer view, which the loader would zero-fill to its count', () => {
      // 720 bytes that asked for 360 MB: POSITION count 30 M, no bufferView.
      const zeroFilled = tinyGlb({ edit: (json) => { delete at(json, 'accessors')[0]!.bufferView; at(json, 'accessors')[0]!.count = 30_000_000; } });
      expect(zeroFilled.byteLength).toBeLessThan(1024);
      expect(inspectGlb(zeroFilled).ok).toBe(false);
      const small = tinyGlb({ edit: (json) => delete at(json, 'accessors')[0]!.bufferView });
      expect(refusalOf(small)).toBe('unreadable');
    });

    it('refuses an accessor that runs past its buffer view, strided or not', () => {
      expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'accessors')[0]!.count = 9) }))).toBe('unreadable');
      expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'accessors')[0]!.byteOffset = 4) }))).toBe('unreadable');
      expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'bufferViews')[0]!.byteStride = 16) }))).toBe('unreadable');
      // Every accessor, not only the ones a primitive draws from.
      expect(refusalOf(tinyGlb({ edit: (json) => at(json, 'accessors').push({ bufferView: 1, componentType: 5126, count: 1_000, type: 'VEC4' }) }))).toBe('unreadable');
      // A texture coordinate the size of the mesh's positions passes.
      expect(refusalOf(tinyGlb({ extraBytes: 64, edit: (json) => {
        at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: 8, type: 'VEC2' });
        (primitiveOf(json).attributes as JsonObject).TEXCOORD_0 = 2;
      } }))).toBeNull();
    });

    it('refuses sparse accessors, matrices, morph targets, animations and rigs', () => {
      expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'accessors')[0]!.sparse = { count: 1, indices: {}, values: {} }) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => at(json, 'accessors').push({ bufferView: 0, componentType: 5126, count: 1, type: 'MAT4' }) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (primitiveOf(json).targets = [{ POSITION: 0 }]) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (json.animations = [{ channels: [], samplers: [{ input: 0, output: 0 }] }]) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (json.skins = [{ joints: [0] }]) }))).toBe('unsupported');
    });

    it('refuses points and lines', () => {
      expect(refusalOf(tinyGlb({ edit: (json) => (primitiveOf(json).mode = 1) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (primitiveOf(json).mode = 0) }))).toBe('unsupported');
      expect(inspectGlb(tinyGlb({ edit: (json) => (primitiveOf(json).mode = 5) }))).toMatchObject({ ok: true, summary: { triangles: 34 } });
    });

    it('caps the vertices of all primitives together', () => {
      const vertices = MAX_MODEL_VERTICES + 1;
      const many = tinyGlb({
        extraBytes: vertices * 12,
        edit: (json) => {
          at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: vertices, type: 'VEC3' });
          (primitiveOf(json).attributes as JsonObject).POSITION = 2;
        },
      });
      expect(refusalOf(many)).toBe('too-complex');
    });
  });

  describe('extensions (blocker 2)', () => {
    it('refuses GPU instancing on a node, which would draw a mesh millions of times', () => {
      const instanced = tinyGlb({ edit: (json) => (at(json, 'nodes')[0]!.extensions = { EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: 0 } } }) });
      expect(refusalOf(instanced)).toBe('unsupported');
    });

    it('refuses an extension the loader would act on anywhere, not only when required', () => {
      expect(refusalOf(tinyGlb({ edit: (json) => (primitiveOf(json).extensions = { KHR_draco_mesh_compression: {} }) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'meshes')[0]!.extensions = { EXT_something: {} }) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'bufferViews')[0]!.extensions = { EXT_meshopt_compression: {} }) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (json.extensionsUsed = ['EXT_texture_webp']) }))).toBe('unsupported');
      expect(refusalOf(tinyGlb({ edit: (json) => (json.extensionsRequired = ['KHR_draco_mesh_compression']) }))).toBe('unsupported');
    });

    it('reads materials’ extensions, texture transforms and quantization', () => {
      const allowed = tinyGlb({
        edit: (json) => {
          at(json, 'materials')[0]!.extensions = { KHR_materials_unlit: {}, KHR_materials_emissive_strength: { emissiveStrength: 2 } };
          json.extensionsUsed = ['KHR_materials_unlit', 'KHR_materials_emissive_strength', 'KHR_texture_transform'];
          json.extensionsRequired = ['KHR_materials_unlit'];
          json.extras = { anything: { extensions: 'kept' } };
        },
      });
      expect(refusalOf(allowed)).toBeNull();
    });
  });

  describe('counts (blocker 3)', () => {
    it('refuses past the node, mesh, material and primitive caps before walking them', () => {
      const nodes = tinyGlb({ edit: (json) => (json.nodes = Array.from({ length: MODEL_LIMITS.nodes + 1 }, () => ({}))) });
      expect(refusalOf(nodes)).toBe('too-complex');
      const meshes = tinyGlb({ edit: (json) => (json.meshes = Array.from({ length: MODEL_LIMITS.meshes + 1 }, () => at(json, 'meshes')[0])) });
      expect(refusalOf(meshes)).toBe('too-complex');
      const materials = tinyGlb({ edit: (json) => (json.materials = Array.from({ length: MODEL_LIMITS.materials + 1 }, () => ({}))) });
      expect(refusalOf(materials)).toBe('too-complex');
      const primitives = tinyGlb({ edit: (json) => (at(json, 'meshes')[0]!.primitives = Array.from({ length: MODEL_LIMITS.primitives + 1 }, () => primitiveOf(json))) });
      expect(refusalOf(primitives)).toBe('too-complex');
      const accessors = tinyGlb({ edit: (json) => (json.accessors = Array.from({ length: MODEL_LIMITS.accessors + 1 }, () => at(json, 'accessors')[0])) });
      expect(refusalOf(accessors)).toBe('too-complex');
    });

    it('refuses 300 000 nodes in a few megabytes at once, in little CPU time', () => {
      const huge = tinyGlb({ edit: (json) => (json.nodes = Array.from({ length: 300_000 }, () => ({ mesh: 0 }))) });
      const { result, cpuMs } = measureCpu(() => inspectGlb(huge));
      expect(result).toEqual({ ok: false, refusal: 'too-complex' });
      expect(cpuMs).toBeLessThan(500);
    });

    it('counts a mesh once per node that shows it and refuses past the triangle cap', () => {
      const triangles = MAX_MODEL_TRIANGLES + 1;
      const dense = tinyGlb({
        extraBytes: triangles * 3 * 2,
        edit: (json) => {
          at(json, 'accessors').push({ bufferView: 2, componentType: 5123, count: triangles * 3, type: 'SCALAR' });
          primitiveOf(json).indices = 2;
        },
      });
      expect(refusalOf(dense)).toBe('too-many-triangles');
      const twice = tinyGlb({ edit: (json) => { json.nodes = [{ mesh: 0 }, { mesh: 0 }]; json.scenes = [{ nodes: [0, 1] }]; } });
      expect(inspectGlb(twice)).toMatchObject({ ok: true, summary: { triangles: 24 } });
    });

    it('refuses a node placed twice or in a loop, which the loader would clone or walk forever', () => {
      const twoParents = tinyGlb({ edit: (json) => { json.nodes = [{ children: [2] }, { children: [2] }, { mesh: 0 }]; json.scenes = [{ nodes: [0, 1] }]; } });
      expect(refusalOf(twoParents)).toBe('unreadable');
      const loop = tinyGlb({ edit: (json) => { json.nodes = [{ mesh: 0, children: [1] }, { children: [0] }]; json.scenes = [{ nodes: [0] }]; } });
      expect(refusalOf(loop)).toBe('unreadable');
      const twoScenes = tinyGlb({ edit: (json) => (json.scenes = [{ nodes: [0] }, { nodes: [0] }]) });
      expect(refusalOf(twoScenes)).toBe('unreadable');
    });

    it('refuses a model with nothing to draw or a dangling reference', () => {
      expect(refusalOf(tinyGlb({ edit: (json) => (json.nodes = [{ name: 'empty' }]) }))).toBe('no-geometry');
      expect(refusalOf(tinyGlb({ edit: (json) => (json.nodes = [{ mesh: 7 }]) }))).toBe('unreadable');
      expect(refusalOf(tinyGlb({ edit: (json) => (primitiveOf(json).material = 3) }))).toBe('unreadable');
      expect(refusalOf(tinyGlb({ edit: (json) => (primitiveOf(json).indices = 9) }))).toBe('unreadable');
    });
  });

  describe('textures (major 4)', () => {
    it('reads texture sizes from PNG and JPEG headers and refuses one past the edge cap', () => {
      expect(inspectGlb(tinyGlb({ image: { bytes: pngHeader(512, 256), mimeType: 'image/png' } }))).toMatchObject({ ok: true, summary: { textures: 1, maxTextureEdge: 512, texturePixels: 512 * 256 } });
      expect(inspectGlb(tinyGlb({ image: { bytes: jpegHeader(300, 1024), mimeType: 'image/jpeg' } }))).toMatchObject({ ok: true, summary: { maxTextureEdge: 1024 } });
      expect(refusalOf(tinyGlb({ image: { bytes: pngHeader(MAX_MODEL_TEXTURE_EDGE + 1, 16), mimeType: 'image/png' } }))).toBe('texture-too-large');
      expect(refusalOf(tinyGlb({ image: { bytes: jpegHeader(16, MAX_MODEL_TEXTURE_EDGE * 2), mimeType: 'image/jpeg' } }))).toBe('texture-too-large');
    });

    it('caps all textures’ decoded pixels together', () => {
      const edge = MAX_MODEL_TEXTURE_EDGE;
      const images = (n: number) => (json: JsonObject) => (json.images = Array.from({ length: n }, () => ({ bufferView: 2, mimeType: 'image/png' })));
      const four = tinyGlb({ image: { bytes: pngHeader(edge, edge), mimeType: 'image/png' }, edit: images(4) });
      expect(inspectGlb(four)).toMatchObject({ ok: true, summary: { texturePixels: MAX_MODEL_TEXTURE_PIXELS } });
      const five = tinyGlb({ image: { bytes: pngHeader(edge, edge), mimeType: 'image/png' }, edit: images(5) });
      expect(refusalOf(five)).toBe('textures-too-large');
    });

    it('refuses images it cannot size, other formats, and too many images, textures or samplers', () => {
      expect(refusalOf(tinyGlb({ image: { bytes: new Uint8Array(40), mimeType: 'image/png' } }))).toBe('unreadable');
      expect(refusalOf(tinyGlb({ image: { bytes: pngHeader(8, 8), mimeType: 'image/webp' } }))).toBe('unsupported');
      const image = { bytes: pngHeader(8, 8), mimeType: 'image/png' };
      const crowded = tinyGlb({ image, edit: (json) => (json.images = Array.from({ length: MAX_MODEL_TEXTURES + 1 }, () => ({ bufferView: 2, mimeType: 'image/png' }))) });
      expect(refusalOf(crowded)).toBe('too-many-textures');
      expect(refusalOf(tinyGlb({ image, edit: (json) => (json.samplers = Array.from({ length: MAX_MODEL_TEXTURES + 1 }, () => ({}))) }))).toBe('too-many-textures');
      expect(refusalOf(tinyGlb({ image, edit: (json) => (json.textures = Array.from({ length: MAX_MODEL_TEXTURES + 1 }, () => ({ source: 0 }))) }))).toBe('too-many-textures');
      expect(refusalOf(tinyGlb({ image, edit: (json) => (json.textures = [{ source: 4 }]) }))).toBe('unreadable');
    });
  });
  describe('the container, read as the loader reads it (second review)', () => {
    it('refuses a second JSON chunk, which the loader would take over the checked one', () => {
      // 480 MB of zero-filled vertices hidden behind a harmless model.
      const evil = jsonOf(tinyGlb());
      delete at(evil, 'accessors')[0]!.bufferView;
      at(evil, 'accessors')[0]!.count = 40_000_000;
      const hidden = withChunks(tinyGlb(), [{ type: JSON_CHUNK, data: jsonChunk(evil) }]);
      expect(refusalOf(hidden)).toBe('unreadable');
      expect(refusalOf(withChunks(tinyGlb(), [{ type: BIN_CHUNK, data: new Uint8Array(8) }]))).toBe('unreadable');
    });

    it('wants the JSON chunk first and the binary chunk second, and skips other chunks', () => {
      const glb = tinyGlb();
      const binFirst = glb.slice();
      new DataView(binFirst.buffer).setUint32(16, BIN_CHUNK, true);
      expect(refusalOf(binFirst)).toBe('unreadable');
      expect(refusalOf(withChunks(glb, [{ type: 0x12345678, data: new Uint8Array(8) }]))).toBeNull();
      const jsonOnly = withChunks(glb.subarray(0, 20 + new DataView(glb.buffer).getUint32(12, true)), [{ type: 0x12345678, data: new Uint8Array(4) }, { type: BIN_CHUNK, data: new Uint8Array(4) }]);
      expect(refusalOf(jsonOnly)).toBe('unreadable');
    });

    it('refuses a declared length other than the file’s, so nothing hides past it', () => {
      const glb = tinyGlb();
      // The header ends the file inside a chunk header; the loader reads on into a chunk the check never saw.
      const evil = jsonOf(glb);
      at(evil, 'accessors')[0]!.count = 40_000_000;
      const split = withChunks(glb, [{ type: JSON_CHUNK, data: jsonChunk(evil) }], glb.byteLength + 4);
      expect(refusalOf(split)).toBe('unreadable');
      const shorter = glb.slice();
      new DataView(shorter.buffer).setUint32(8, glb.byteLength - 4, true);
      expect(refusalOf(shorter)).toBe('unreadable');
      const trailing = new Uint8Array(glb.byteLength + 4);
      trailing.set(glb);
      expect(refusalOf(trailing)).toBe('unreadable');
      new DataView(trailing.buffer).setUint32(8, trailing.byteLength, true);
      expect(refusalOf(trailing)).toBe('unreadable');
    });
  });

  describe('copies of the same bytes (second review)', () => {
    it('refuses buffer views laid over the same bytes, which the loader would copy each', () => {
      const overlapping = tinyGlb({
        extraBytes: 4096,
        edit: (json) => {
          for (let i = 0; i < 200; i += 1) at(json, 'bufferViews').push({ ...at(json, 'bufferViews')[2]! });
        },
      });
      expect(refusalOf(overlapping)).toBe('unreadable');
      const twice = tinyGlb({ edit: (json) => at(json, 'bufferViews').push({ ...at(json, 'bufferViews')[0]! }) });
      expect(refusalOf(twice)).toBe('unreadable');
    });

    it('refuses attributes other than the standard ones, and attributes longer or shorter than the positions', () => {
      const custom = tinyGlb({ extraBytes: 96, edit: (json) => {
        at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: 8, type: 'VEC3' });
        (primitiveOf(json).attributes as JsonObject)._A0 = 2;
      } });
      expect(refusalOf(custom)).toBe('unsupported');
      const joints = tinyGlb({ extraBytes: 32, edit: (json) => {
        at(json, 'accessors').push({ bufferView: 2, componentType: 5121, count: 8, type: 'VEC4' });
        (primitiveOf(json).attributes as JsonObject).JOINTS_0 = 2;
      } });
      expect(refusalOf(joints)).toBe('unsupported');
      const short = tinyGlb({ extraBytes: 96, edit: (json) => {
        at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: 4, type: 'VEC3' });
        (primitiveOf(json).attributes as JsonObject).NORMAL = 2;
      } });
      expect(refusalOf(short)).toBe('unreadable');
      const normals = tinyGlb({ extraBytes: 96, edit: (json) => {
        at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: 8, type: 'VEC3' });
        (primitiveOf(json).attributes as JsonObject).NORMAL = 2;
      } });
      expect(refusalOf(normals)).toBeNull();
    });

    it('refuses accessors that read the same bytes as more than the file holds', () => {
      // Normals read from the positions' own bytes: 96 + 96 + 72 bytes from a 168-byte chunk.
      const reread = tinyGlb({ edit: (json) => {
        at(json, 'accessors').push({ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3' });
        (primitiveOf(json).attributes as JsonObject).NORMAL = 2;
      } });
      expect(refusalOf(reread)).toBe('unreadable');
      // The same accessor used by many primitives counts once.
      const shared = tinyGlb({ edit: (json) => (at(json, 'meshes')[0]!.primitives = Array.from({ length: 50 }, () => primitiveOf(json))) });
      expect(refusalOf(shared)).toBeNull();
    });

    it('counts a strided accessor at its stride, once per buffer the loader makes of it (third review)', () => {
      // Stride 252 with 12-byte positions: each count makes its own count × 252 interleaved buffer.
      const vertices = 1000;
      const strided = tinyGlb({
        extraBytes: vertices * 252,
        edit: (json) => {
          at(json, 'bufferViews')[2]!.byteStride = 252;
          for (let i = 0; i < 4; i += 1) at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: vertices - i, type: 'VEC3' });
          at(json, 'meshes')[0]!.primitives = [2, 3, 4, 5].map((position) => ({ attributes: { POSITION: position } }));
        },
      });
      expect(refusalOf(strided)).toBe('unreadable');
      // One of them alone is the view's own size, and passes.
      const one = tinyGlb({
        extraBytes: vertices * 252,
        edit: (json) => {
          at(json, 'bufferViews')[2]!.byteStride = 252;
          at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: vertices, type: 'VEC3' });
          at(json, 'meshes')[0]!.primitives = [{ attributes: { POSITION: 2 } }];
        },
      });
      expect(refusalOf(one)).toBeNull();
      // Positions and normals interleaved in one slice share the loader's buffer: counted once.
      const interleaved = tinyGlb({
        extraBytes: 8 * 24,
        edit: (json) => {
          at(json, 'bufferViews')[2]!.byteStride = 24;
          at(json, 'accessors').push({ bufferView: 2, componentType: 5126, count: 8, type: 'VEC3' }, { bufferView: 2, byteOffset: 12, componentType: 5126, count: 8, type: 'VEC3' });
          primitiveOf(json).attributes = { POSITION: 2, NORMAL: 3 };
        },
      });
      expect(refusalOf(interleaved)).toBeNull();
    });

    it('wants each attribute in the types glTF gives it', () => {
      const attribute = (name: string, type: string, componentType: number, bytes: number) => tinyGlb({
        extraBytes: bytes,
        edit: (json) => {
          at(json, 'accessors').push({ bufferView: 2, componentType, count: 8, type });
          (primitiveOf(json).attributes as JsonObject)[name] = 2;
        },
      });
      expect(refusalOf(attribute('NORMAL', 'VEC2', 5126, 64))).toBe('unreadable');
      expect(refusalOf(attribute('TANGENT', 'VEC3', 5126, 96))).toBe('unreadable');
      expect(refusalOf(attribute('COLOR_0', 'VEC4', 5120, 32))).toBe('unreadable');
      expect(refusalOf(attribute('TEXCOORD_0', 'SCALAR', 5126, 32))).toBe('unreadable');
      expect(refusalOf(attribute('TEXCOORD_0', 'VEC2', 5123, 32))).toBeNull();
      expect(refusalOf(attribute('COLOR_0', 'VEC3', 5121, 24))).toBeNull();
      expect(refusalOf(attribute('TANGENT', 'VEC4', 5126, 128))).toBeNull();
      expect(refusalOf(tinyGlb({ edit: (json) => (at(json, 'accessors')[0]!.type = 'VEC4') }))).not.toBeNull();
    });

    it('counts an image again for each other sampler it is used with', () => {
      const edge = MAX_MODEL_TEXTURE_EDGE;
      const image = { bytes: pngHeader(edge, edge), mimeType: 'image/png' };
      const samplers = (n: number, distinct: boolean) => (json: JsonObject) => {
        json.samplers = Array.from({ length: n }, (_, i) => ({ wrapS: 33071 + i }));
        json.textures = Array.from({ length: n }, (_, i) => ({ source: 0, sampler: distinct ? i : 0 }));
      };
      expect(inspectGlb(tinyGlb({ image, edit: samplers(4, true) }))).toMatchObject({ ok: true, summary: { texturePixels: MAX_MODEL_TEXTURE_PIXELS } });
      expect(refusalOf(tinyGlb({ image, edit: samplers(5, true) }))).toBe('textures-too-large');
      expect(inspectGlb(tinyGlb({ image, edit: samplers(20, false) }))).toMatchObject({ ok: true, summary: { texturePixels: edge * edge } });
    });
  });
});

describe('imageSize', () => {
  it('reads PNG and JPEG sizes and nothing else', () => {
    expect(imageSize(pngHeader(640, 480))).toEqual({ width: 640, height: 480 });
    expect(imageSize(jpegHeader(800, 600))).toEqual({ width: 800, height: 600 });
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(imageSize(new Uint8Array([0xff, 0xd8, 0x00, 0x00, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });
  it('refuses a JPEG whose size a decoy frame would hide (second review)', () => {
    const real = [...segment(0xc0, frame(12_000, 12_000))];
    // TEM carries no length: read as one, it skipped the decoy's own bytes.
    const tem = new Uint8Array([0xff, 0xd8, 0xff, 0x01, 0x00, 0x13, ...segment(0xc0, frame(1, 1)), ...real]);
    expect(imageSize(tem)).toBeNull();
    const two = new Uint8Array([0xff, 0xd8, ...segment(0xc0, frame(1, 1)), ...SOS, 0x12, 0x34, ...real, 0xff, 0xd9]);
    expect(imageSize(two)).toBeNull();
    const backToBack = new Uint8Array([0xff, 0xd8, ...segment(0xc0, frame(1, 1)), ...real]);
    expect(imageSize(backToBack)).toBeNull();
    expect(imageSize(new Uint8Array([0xff, 0xd8, ...SOS, ...segment(0xc0, frame(1, 1))]))).toBeNull();
    expect(imageSize(new Uint8Array([0xff, 0xd8, ...segment(0xf7, [0, 0]), ...segment(0xc0, frame(1, 1))]))).toBeNull();
    expect(imageSize(new Uint8Array([0xff, 0xd8, 0xff, 0xd0, ...segment(0xc0, frame(1, 1))]))).toBeNull();
    // A height set after the scan (DNL) is refused.
    expect(imageSize(new Uint8Array([0xff, 0xd8, ...segment(0xc0, frame(8, 0)), ...SOS, 0x00, ...segment(0xdc, [0x2e, 0xe0]), 0xff, 0xd9]))).toBeNull();
  });

  it('walks a whole JPEG: tables, scans with stuffed bytes and restarts, more scans, the end', () => {
    const jpeg = new Uint8Array([
      0xff, 0xd8,
      ...segment(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0]),
      ...segment(0xdb, Array.from({ length: 65 }, () => 1)),
      ...segment(0xdd, [0, 4]),
      ...segment(0xc2, frame(640, 480)),
      ...segment(0xc4, [0, 0]),
      ...SOS, 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xff, 0xd1, 0x78,
      ...segment(0xc4, [0x10, 0]),
      ...SOS, 0x9a, 0xff, 0x00,
      0xff, 0xd9,
    ]);
    expect(imageSize(jpeg)).toEqual({ width: 640, height: 480 });
    // A second frame inside what follows a scan is found.
    const hidden = new Uint8Array([...jpeg.subarray(0, jpeg.byteLength - 2), ...segment(0xc0, frame(12_000, 12_000)), 0xff, 0xd9]);
    expect(imageSize(hidden)).toBeNull();
  });

  it('reads a PNG only from its signature and its first chunk, IHDR', () => {
    const notFirst = pngHeader(640, 480);
    notFirst.set([0x69, 0x43, 0x43, 0x50], 12);
    expect(imageSize(notFirst)).toBeNull();
    const badSignature = pngHeader(640, 480);
    badSignature[5] = 0;
    expect(imageSize(badSignature)).toBeNull();
  });

  it('takes a decoded image only at the size its header said, or turned by its orientation', () => {
    expect(decodedAsChecked({ width: 640, height: 480 }, { width: 640, height: 480 })).toBe(true);
    expect(decodedAsChecked({ width: 480, height: 640 }, { width: 640, height: 480 })).toBe(true);
    expect(decodedAsChecked({ width: 12_000, height: 12_000 }, { width: 1, height: 1 })).toBe(false);
  });
});

describe('firstModelSize', () => {
  it('keeps a model drawn in metres', () => {
    expect(firstModelSize({ width: 2, depth: 0.9, height: 0.8 })).toEqual({ width: 2, depth: 0.9, height: 0.8 });
  });

  it('reads a model too long to be furniture in centimetres, then millimetres', () => {
    expect(firstModelSize({ width: 200, depth: 90, height: 80 })).toEqual({ width: 2, depth: 0.9, height: 0.8 });
    expect(firstModelSize({ width: 2000, depth: 900, height: 800 })).toEqual({ width: 2, depth: 0.9, height: 0.8 });
  });

  it('scales a speck to a metre and keeps every side within a piece’s limits', () => {
    const speck = firstModelSize({ width: 0.01, depth: 0.005, height: 0.0001 });
    expect(speck.width).toBe(1);
    expect(speck.height).toBe(MIN_PIECE_SIDE);
    const flat = firstModelSize({ width: 1.2, depth: 0, height: 0.8 });
    expect(flat.depth).toBe(MIN_PIECE_SIDE);
    const odd = firstModelSize({ width: 5e6, depth: 1, height: 1 });
    expect(Math.max(odd.width, odd.depth, odd.height)).toBeLessThanOrEqual(MAX_PIECE_SIDE);
    expect(firstModelSize({ width: 0, depth: 0, height: 0 })).toEqual({ width: 1, depth: 1, height: 1 });
  });
});

describe('proportionalSides', () => {
  it('scales the other sides with the one set', () => {
    expect(proportionalSides({ width: 2, depth: 1, height: 0.5 }, 'width', 3)).toEqual({ width: 3, depth: 1.5, height: 0.75 });
    expect(proportionalSides({ width: 2, depth: 1, height: 0.5 }, 'height', 1)).toEqual({ width: 4, depth: 2, height: 1 });
  });

  it('keeps a flat side at the thinnest a piece may be, and refuses a flat or bad edit', () => {
    expect(proportionalSides({ width: 2, depth: 0, height: 1 }, 'width', 1)).toEqual({ width: 1, depth: MIN_PIECE_SIDE, height: 0.5 });
    expect(proportionalSides({ width: 2, depth: 0, height: 1 }, 'depth', 1)).toBeNull();
    expect(proportionalSides({ width: 2, depth: 1, height: 1 }, 'width', Number.NaN)).toBeNull();
  });
});

describe('model refs', () => {
  const piece = (fields: Partial<FurnitureItem>): FurnitureItem => ({
    id: 'p', type: 'custom-box', name: 'Sofa', width: 2, depth: 1, height: 0.8, color: '#a1887f', icon: '📦', customShape: 'box', ...fields,
  });

  it('reads a ref only on a piece of My furniture', () => {
    expect(isModelRef(REF)).toBe(true);
    expect(isModelRef('sha256-xyz')).toBe(false);
    expect(itemModelRef(piece({ modelRef: REF }))).toBe(REF);
    expect(itemModelRef(piece({ type: 'sofa', modelRef: REF }))).toBeNull();
    expect(itemModelRef(piece({ modelRef: 'nope' }))).toBeNull();
    expect(itemModelRef(piece({}))).toBeNull();
  });

  it('lists every model the house names once', () => {
    const other = `sha256-${'b'.repeat(64)}`;
    const floors = [
      { items: [piece({ id: 'a', modelRef: REF }), piece({ id: 'b', modelRef: REF })] },
      { items: [piece({ id: 'c', modelRef: other }), piece({ id: 'd' })] },
    ];
    expect(modelRefsOf({ floors } as never)).toEqual([REF, other]);
  });
});
