import { GLTFLoader, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { imageSize, inspectGlb } from '../lib/model-import';
import { readModel } from '../lib/model-store';
import { markSharedGeometry, markSharedTexture, type ThreeModule } from './builder-utils';
import { drawsForPhone } from './texture-settings';
import type * as ThreeNS from 'three';

/**
 * Parsing an imported 3D model (#1179): GLTFLoader, in its own chunk, loaded
 * with `import()` by `three/imported-models.ts` and the import form. Only
 * bytes that pass `inspectGlb` are parsed, here too: a stored model is
 * checked again on every load.
 *
 * Images are decoded from the file's own bytes with `createImageBitmap`
 * (no `blob:` URL, which the page's CSP refuses), at most 1024 px on a
 * phone. Lights and cameras a
 * model carries are dropped: the scene's lights are a fixed pool. The
 * model's geometry and textures are marked shared, so a piece's removal
 * leaves them for the other copies; `dispose` frees them with the model.
 */

/** A parsed model, ready to copy into a piece's box. */
export interface ImportedModel {
  scene: ThreeNS.Group;
  /** Its bounds in its own frame, metres. */
  bounds: { min: ThreeNS.Vector3Like; max: ThreeNS.Vector3Like };
  /** Free its geometry and textures (the copies' materials are theirs). */
  dispose(): void;
}

interface ImageDef {
  bufferView?: number;
  mimeType?: string;
}

/** Longest texture edge decoded on a phone: the file may hold up to 4096. */
const PHONE_TEXTURE_EDGE = 1024;

/** On a phone, a large image is decoded smaller (its memory is the cost, not its detail). */
function phoneSize(data: Uint8Array): ImageBitmapOptions {
  const size = drawsForPhone() ? imageSize(data) : null;
  if (!size) return {};
  const longest = Math.max(size.width, size.height);
  if (longest <= PHONE_TEXTURE_EDGE) return {};
  const scale = PHONE_TEXTURE_EDGE / longest;
  return { resizeWidth: Math.max(1, Math.round(size.width * scale)), resizeHeight: Math.max(1, Math.round(size.height * scale)), resizeQuality: 'high' };
}

/** Decode the file's images from its buffer views, never through a URL. */
function inlineImages(THREE: ThreeModule) {
  return (parser: GLTFParser) => {
    const sources = new Map<number, Promise<ThreeNS.Texture>>();
    parser.loadImageSource = (sourceIndex: number): Promise<ThreeNS.Texture> => {
      const cached = sources.get(sourceIndex);
      if (cached) return cached.then((texture) => texture.clone());
      const json = parser.json as { images?: ImageDef[] };
      const def = json.images?.[sourceIndex];
      const pending = (async () => {
        if (def?.bufferView === undefined || typeof createImageBitmap !== 'function') throw new Error('image');
        const data = (await parser.getDependency('bufferView', def.bufferView)) as ArrayBuffer;
        const bitmap = await createImageBitmap(new Blob([data], { type: def.mimeType ?? 'image/png' }), {
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
          ...phoneSize(new Uint8Array(data)),
        });
        const texture = new THREE.Texture(bitmap);
        texture.needsUpdate = true;
        texture.userData.mimeType = def.mimeType;
        return texture;
      })();
      sources.set(sourceIndex, pending);
      return pending;
    };
    return { name: 'inline-images' };
  };
}

/**
 * Parse `bytes` (already inspected) into a model; rejects when GLTFLoader
 * can't read it or it holds nothing to draw.
 */
export async function parseModel(THREE: ThreeModule, bytes: ArrayBuffer): Promise<ImportedModel> {
  const loader = new GLTFLoader().register(inlineImages(THREE));
  const gltf = await loader.parseAsync(bytes, '');
  const scene = gltf.scene;
  const drop: ThreeNS.Object3D[] = [];
  const geometries = new Set<ThreeNS.BufferGeometry>();
  const textures = new Set<ThreeNS.Texture>();
  scene.traverse((node) => {
    if ((node as ThreeNS.Light).isLight || (node as ThreeNS.Camera).isCamera) {
      drop.push(node);
      return;
    }
    const mesh = node as ThreeNS.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    markSharedGeometry(mesh.geometry);
    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const value of Object.values(material)) {
        const texture = value as ThreeNS.Texture | null;
        if (texture && typeof texture === 'object' && texture.isTexture) textures.add(markSharedTexture(texture));
      }
    }
  });
  for (const node of drop) node.removeFromParent();
  const box = new THREE.Box3().setFromObject(scene);
  if (geometries.size === 0 || box.isEmpty()) {
    for (const geometry of geometries) geometry.dispose();
    for (const texture of textures) texture.dispose();
    throw new Error('empty');
  }
  return {
    scene,
    bounds: { min: box.min.clone(), max: box.max.clone() },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const texture of textures) {
        const image = texture.image as { close?: () => void } | null;
        texture.dispose();
        image?.close?.();
      }
    },
  };
}

/** The stored model `ref` names, checked and parsed; null when it can't be had here or no longer passes. */
export async function loadStoredModel(THREE: ThreeModule, ref: string): Promise<ImportedModel | null> {
  const bytes = await readModel(ref);
  if (!bytes || !inspectGlb(new Uint8Array(bytes)).ok) return null;
  try {
    return await parseModel(THREE, bytes);
  } catch {
    return null;
  }
}
