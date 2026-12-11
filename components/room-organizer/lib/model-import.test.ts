import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { jpegHeader, pngHeader, tinyGlb } from './__testfixtures__/tiny-glb';
import { MAX_PIECE_SIDE, MIN_PIECE_SIDE } from './custom-furniture';
import {
  MAX_MODEL_FILE_BYTES,
  MAX_MODEL_TEXTURE_EDGE,
  MAX_MODEL_TEXTURES,
  MAX_MODEL_TRIANGLES,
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

describe('inspectGlb (#1179)', () => {
  it('passes a small model and counts its triangles', () => {
    const inspection = inspectGlb(tinyGlb());
    expect(inspection).toEqual({ ok: true, summary: { triangles: 12, textures: 0, maxTextureEdge: 0 } });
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
    expect(refusalOf(tinyGlb({ edit: (json) => ((json.buffers as Record<string, unknown>[])[0]!.uri = 'https://example.com/x.bin') }))).toBe('external-files');
    expect(refusalOf(tinyGlb({ edit: (json) => (json.images = [{ uri: 'data:image/png;base64,AAAA' }]) }))).toBe('external-files');
  });

  it('refuses required extensions the loader lacks and rigs, and reads the supported ones', () => {
    expect(refusalOf(tinyGlb({ edit: (json) => (json.extensionsRequired = ['KHR_draco_mesh_compression']) }))).toBe('unsupported');
    expect(refusalOf(tinyGlb({ edit: (json) => (json.extensionsRequired = ['EXT_meshopt_compression']) }))).toBe('unsupported');
    expect(refusalOf(tinyGlb({ edit: (json) => (json.skins = [{ joints: [0] }]) }))).toBe('unsupported');
    expect(refusalOf(tinyGlb({ edit: (json) => (json.extensionsRequired = ['KHR_materials_unlit', 'KHR_texture_transform']) }))).toBeNull();
  });

  it('counts a mesh once per node that shows it and refuses past the triangle cap', () => {
    const copies = Math.floor(MAX_MODEL_TRIANGLES / 12) + 1;
    const many = tinyGlb({ edit: (json) => (json.nodes = Array.from({ length: copies }, () => ({ mesh: 0 }))) });
    expect(refusalOf(many)).toBe('too-many-triangles');
    const huge = tinyGlb({ edit: (json) => ((json.accessors as Record<string, unknown>[])[1]!.count = (MAX_MODEL_TRIANGLES + 1) * 3) });
    expect(refusalOf(huge)).toBe('too-many-triangles');
  });

  it('counts strips and fans, and nothing for points and lines', () => {
    const strip = tinyGlb({ edit: (json) => (((json.meshes as Record<string, unknown[]>[])[0]!.primitives![0] as Record<string, unknown>).mode = 5) });
    expect(inspectGlb(strip)).toMatchObject({ ok: true, summary: { triangles: 34 } });
    const lines = tinyGlb({ edit: (json) => (((json.meshes as Record<string, unknown[]>[])[0]!.primitives![0] as Record<string, unknown>).mode = 1) });
    expect(refusalOf(lines)).toBe('no-geometry');
  });

  it('refuses a model with nothing to draw or a dangling mesh', () => {
    expect(refusalOf(tinyGlb({ edit: (json) => (json.nodes = [{ name: 'empty' }]) }))).toBe('no-geometry');
    expect(refusalOf(tinyGlb({ edit: (json) => (json.nodes = [{ mesh: 7 }]) }))).toBe('unreadable');
  });

  it('reads texture sizes from PNG and JPEG headers and refuses one past the cap', () => {
    expect(inspectGlb(tinyGlb({ image: { bytes: pngHeader(512, 256), mimeType: 'image/png' } }))).toMatchObject({ ok: true, summary: { textures: 1, maxTextureEdge: 512 } });
    expect(inspectGlb(tinyGlb({ image: { bytes: jpegHeader(300, 1024), mimeType: 'image/jpeg' } }))).toMatchObject({ ok: true, summary: { maxTextureEdge: 1024 } });
    expect(refusalOf(tinyGlb({ image: { bytes: pngHeader(MAX_MODEL_TEXTURE_EDGE + 1, 16), mimeType: 'image/png' } }))).toBe('texture-too-large');
    expect(refusalOf(tinyGlb({ image: { bytes: jpegHeader(16, MAX_MODEL_TEXTURE_EDGE * 2), mimeType: 'image/jpeg' } }))).toBe('texture-too-large');
  });

  it('refuses images it cannot size, other formats, and too many of them', () => {
    expect(refusalOf(tinyGlb({ image: { bytes: new Uint8Array(40), mimeType: 'image/png' } }))).toBe('unreadable');
    expect(refusalOf(tinyGlb({ image: { bytes: pngHeader(8, 8), mimeType: 'image/webp' } }))).toBe('unsupported');
    const crowded = tinyGlb({
      image: { bytes: pngHeader(8, 8), mimeType: 'image/png' },
      edit: (json) => (json.images = Array.from({ length: MAX_MODEL_TEXTURES + 1 }, () => ({ bufferView: 2, mimeType: 'image/png' }))),
    });
    expect(refusalOf(crowded)).toBe('too-many-textures');
  });

  it('checks a large file quickly, without decoding it', () => {
    const copies = Math.floor(MAX_MODEL_TRIANGLES / 12);
    const bytes = tinyGlb({ edit: (json) => (json.nodes = Array.from({ length: copies }, () => ({ mesh: 0 }))) });
    const { result, cpuMs } = measureCpu(() => inspectGlb(bytes));
    expect(result.ok).toBe(true);
    expect(cpuMs).toBeLessThan(500);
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
