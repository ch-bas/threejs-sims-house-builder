// @vitest-environment jsdom
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { disposeObject } from './builder-utils';
import { buildExportBuilding } from './building-export';
import { type PeopleModel, preparePeopleModel, releasePeopleGeometry, setPeopleModelForTests } from './people-model';

/** people-rb.glb without its images, each body's maps put back as GLTFLoader leaves a WebP one. */
async function modelWithWebpMaps(): Promise<{ model: PeopleModel; maps: THREE.Texture[] }> {
  const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  const model = preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned);
  const maps: THREE.Texture[] = [];
  for (const body of model.bodies) {
    body.scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const image = document.createElement('canvas');
      image.width = 2;
      image.height = 2;
      const map = new THREE.Texture(image);
      map.userData.mimeType = 'image/webp';
      (mesh.material as THREE.MeshStandardMaterial).map = map;
      maps.push(map);
    });
  }
  return { model, maps };
}

/** The JSON chunk of a GLB. */
function glbJson(buffer: ArrayBuffer): { extensionsUsed?: string[]; extensionsRequired?: string[]; images?: Array<{ mimeType: string }> } {
  const length = new DataView(buffer).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length))) as ReturnType<typeof glbJson>;
}

afterEach(() => {
  vi.restoreAllMocks();
  setPeopleModelForTests(null);
  releasePeopleGeometry();
});

describe('people in the GLB', () => {
  it('writes their WebP textures as PNG, so the file needs no EXT_texture_webp', async () => {
    const { model, maps } = await modelWithWebpMaps();
    setPeopleModelForTests(model);
    const layout = makeLayout({
      floors: [makeFloor({ items: [makeItem({ id: 'p1', type: 'person', category: 'people', name: 'Adult', width: 0.5, depth: 0.3, height: 1.75, position: { x: 0, z: 0 } })] })],
    });
    const building = buildExportBuilding(THREE, layout);
    // jsdom draws nothing: a canvas that takes any call, and a blob for each image.
    const context = new Proxy({}, { get: () => () => undefined });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback: BlobCallback, type?: string) {
      callback(new Blob([new Uint8Array(8)], { type: type ?? 'image/png' }));
    });
    const glb = (await new GLTFExporter().parseAsync(building, { binary: true })) as ArrayBuffer;
    const json = glbJson(glb);
    expect(json.extensionsRequired ?? []).not.toContain('EXT_texture_webp');
    expect(json.extensionsUsed ?? []).not.toContain('EXT_texture_webp');
    expect(json.images?.some((image) => image.mimeType === 'image/png')).toBe(true);
    expect(json.images?.some((image) => image.mimeType === 'image/webp')).toBe(false);
    // The view's maps are untouched: still WebP, as loaded.
    expect(maps.every((map) => map.userData.mimeType === 'image/webp')).toBe(true);
    disposeObject(building);
  });
});
