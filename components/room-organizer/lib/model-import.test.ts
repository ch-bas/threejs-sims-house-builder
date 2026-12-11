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
      expect(refusalOf(tinyGlb({ edit: (json) => {
        at(json, 'accessors').push({ bufferView: 0, componentType: 5126, count: 8, type: 'VEC2' });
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
});

describe('imageSize', () => {
  it('reads PNG and JPEG sizes and nothing else', () => {
    expect(imageSize(pngHeader(640, 480))).toEqual({ width: 640, height: 480 });
    expect(imageSize(jpegHeader(800, 600))).toEqual({ width: 800, height: 600 });
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(imageSize(new Uint8Array([0xff, 0xd8, 0x00, 0x00, 0, 0, 0, 0, 0, 0]))).toBeNull();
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
