import { subscribePlanImageStored } from '../lib/plan-image-ref';
import { subscribeUserImageStored } from '../lib/user-images';
import { withMaxAnisotropy } from './texture-settings';
import type { SurfaceImage } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * The player's own images in the scene (#1111): the decoded textures, by
 * image ref, and how they are put on a frame, a TV, a rug, a floor or a wall.
 * The light half: decoding (and the image store behind it) is
 * `three/user-image-loader.ts`, loaded with `import()` the first time a house
 * names an image.
 *
 * Masters live in their own map, not the pattern LRU: the images the house
 * on screen names are pinned (`keepUserImageTextures`) and never evicted, so
 * a house with many images can't evict one it shows and rebuild the shell
 * for it, over and over. A master the house no longer names is disposed;
 * every surface wears a clone with its own repeat, sharing the master's GPU
 * image (texture-lru.ts explains why disposing a master is safe for them).
 * `resetUserImageScene` frees everything at unmount. Nothing here reaches
 * the GLB or USDZ: `building-export` builds the house without them, so a
 * frame shows its painting and a floor its pattern and colour there, as in
 * a share link.
 */
const masters = new Map<string, ThreeNS.Texture>();
/** The refs the house on screen names: never evicted. */
let pinned: ReadonlySet<string> = new Set();
const loading = new Set<string>();
/** Loading refs an image was stored under meanwhile: a load that fails is tried again at once (#1163). */
const storedWhileLoading = new Set<string>();
/** Refs that couldn't be had (not stored here, not an image), and when: their colour shows until a retry. */
const failedAt = new Map<string, number>();
/** A failed ref is tried again after this long, or at once when an image is stored under it. */
export const USER_IMAGE_RETRY_MS = 15_000;
/** Waiting for a ref: called with its master once it loads (kept through a failure, for a retry). */
const waiting = new Map<string, Set<(texture: ThreeNS.Texture) => void>>();
const listeners = new Set<() => void>();
let version = 0;
/** Bumped at unmount: a load that finishes after it is dropped. */
let generation = 0;
/** The engine the scene loaded, for a retry that no scene build asked for. */
let engine: ThreeModule | null = null;

/** Bumped each time an image is ready: the shell rebuilds the surfaces that wear one. */
export function userImagesVersion(): number {
  return version;
}

export function subscribeUserImages(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether `ref`'s texture is ready now (no load is started). */
export function userImageReady(ref: string): boolean {
  return masters.has(ref);
}

/** `ref`'s master texture, or null while it loads (a load starts) or when it can't be had. */
export function userImageTexture(THREE: ThreeModule, ref: string, now: number = Date.now()): ThreeNS.Texture | null {
  engine = THREE;
  const master = masters.get(ref);
  if (master) return master;
  const failed = failedAt.get(ref);
  if (loading.has(ref) || (failed !== undefined && now - failed < USER_IMAGE_RETRY_MS)) return null;
  failedAt.delete(ref);
  loading.add(ref);
  const started = generation;
  const fail = (): void => {
    if (started !== generation) return;
    loading.delete(ref);
    // The read may have started before the image was stored: try again now, not after the wait.
    if (storedWhileLoading.delete(ref)) {
      retryUserImage(ref);
      return;
    }
    failedAt.set(ref, Date.now());
  };
  import('./user-image-loader')
    .then((loader) => loader.loadUserImageTexture(THREE, ref))
    .then((texture) => {
      if (started !== generation) {
        texture?.dispose();
        return;
      }
      if (!texture) {
        fail();
        return;
      }
      loading.delete(ref);
      storedWhileLoading.delete(ref);
      masters.set(ref, texture);
      version += 1;
      const callbacks = waiting.get(ref);
      waiting.delete(ref);
      for (const callback of callbacks ?? []) callback(texture);
      for (const listener of [...listeners]) listener();
    }, fail);
  return null;
}

/** `ref` was just stored (an import, a restore, another file): try it again even if it couldn't be had before. */
export function retryUserImage(ref: string): void {
  failedAt.delete(ref);
  if (loading.has(ref)) {
    storedWhileLoading.add(ref);
    return;
  }
  if (engine && !masters.has(ref) && (pinned.has(ref) || waiting.has(ref))) userImageTexture(engine, ref);
}

/** Any image may have been stored in another tab: try every failed one the house names again. */
function retryFailedUserImages(): void {
  for (const ref of loading) storedWhileLoading.add(ref);
  for (const ref of [...failedAt.keys()]) if (pinned.has(ref) || waiting.has(ref)) retryUserImage(ref);
}

// Any image stored in this tab, by the photo store or the plan store (a backup's restore) under the
// same ref, or in another tab (#1163).
subscribeUserImageStored((ref) => {
  if (ref) retryUserImage(ref);
  else retryFailedUserImages();
});
subscribePlanImageStored((ref) => {
  if (ref) retryUserImage(ref);
});

/**
 * The house on screen names `refs`: pin them, dispose any master it no
 * longer names, and retry the pinned ones whose failure has expired (another
 * tab may have stored them since).
 */
export function keepUserImageTextures(refs: Iterable<string>, now: number = Date.now()): void {
  pinned = new Set(refs);
  for (const ref of [...waiting.keys()]) if (!pinned.has(ref)) waiting.delete(ref);
  for (const [ref, texture] of [...masters]) {
    if (pinned.has(ref)) continue;
    masters.delete(ref);
    texture.dispose();
  }
  for (const ref of pinned) {
    const failed = failedAt.get(ref);
    if (engine && failed !== undefined && now - failed >= USER_IMAGE_RETRY_MS && waiting.has(ref)) userImageTexture(engine, ref, now);
  }
}

/** The editor unmounts: free every master and forget every load, wait and failure. */
export function resetUserImageScene(): void {
  generation += 1;
  for (const texture of masters.values()) texture.dispose();
  masters.clear();
  loading.clear();
  storedWhileLoading.clear();
  failedAt.clear();
  waiting.clear();
  pinned = new Set();
  engine = null;
}

/** Tests: put `texture` in as `ref`'s master. */
export function setUserImageTextureForTests(ref: string, texture: ThreeNS.Texture): void {
  masters.set(ref, texture);
}

// ── floors and walls ───────────────────────────────────────────────────

/** A surface image with its texture in hand. */
export interface SurfaceTexture {
  texture: ThreeNS.Texture;
  /** One tile's real size in metres. */
  w: number;
  h: number;
}

/** `image`'s texture for a floor or wall, or null (then the pattern and colour show); starts a load. */
export function surfaceTexture(THREE: ThreeModule, image: SurfaceImage | undefined): SurfaceTexture | null {
  if (!image) return null;
  const texture = userImageTexture(THREE, image.ref);
  return texture ? { texture, w: image.w, h: image.h } : null;
}

/**
 * A finish material for `surface` on geometry whose UVs span 0..1 over
 * `spanW` × `spanH` metres (1 × 1 for UVs in metres): one tile every
 * `w` × `h` metres, from the surface's UV origin.
 */
export function surfaceImageMaterial(THREE: ThreeModule, surface: SurfaceTexture, spanW: number, spanH: number): ThreeNS.MeshStandardMaterial {
  const map = withMaxAnisotropy(surface.texture.clone());
  map.repeat.set(spanW / surface.w, spanH / surface.h);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0 });
}

// ── photos on items ────────────────────────────────────────────────────

/**
 * Where a builder's photo goes, in the group's own frame: a rectangle
 * `width` × `height` centred on (x, y, z), facing +z ('front'), −z ('back')
 * or up ('up', `height` running along +z). `covers` are parts the photo
 * replaces (a painting's blobs of paint), hidden once it shows.
 */
export interface PhotoSurface {
  width: number;
  height: number;
  x: number;
  y: number;
  z: number;
  facing: 'front' | 'back' | 'up';
  roughness: number;
  opacity: number;
  covers?: readonly ThreeNS.Object3D[];
}

/** Kept by group, never in `userData` (the GLB would carry it). */
const photoSurfaces = new WeakMap<ThreeNS.Object3D, PhotoSurface>();

/** Where `group`'s photo goes, if its builder marked one (tests). */
export function photoSurfaceOf(group: ThreeNS.Object3D): PhotoSurface | undefined {
  return photoSurfaces.get(group);
}

/** Called by the frame's, the TV's and the rug's builders. */
export function markPhotoSurface(group: ThreeNS.Object3D, surface: PhotoSurface): void {
  photoSurfaces.set(group, surface);
}

/**
 * Put the photo `ref` names on `group`, a freshly built frame, TV or rug, as
 * soon as its texture is ready (`onShown` then, to redraw). Cropped to fill
 * the surface. Call it once the group is in the scene: one gone from it by
 * the time the image loads (removed and disposed) is left alone.
 */
export function dressItemPhoto(THREE: ThreeModule, group: ThreeNS.Object3D, ref: string, onShown: () => void): void {
  const surface = photoSurfaces.get(group);
  if (!surface) return;
  const show = (master: ThreeNS.Texture): void => {
    // The plane's code comes with the loader, which made `master`: already loaded.
    void import('./user-image-loader').then(({ photoPlane }) => {
      if (!group.parent) return;
      group.add(photoPlane(THREE, master, surface));
      for (const cover of surface.covers ?? []) cover.visible = false;
      onShown();
    });
  };
  const immediate = userImageTexture(THREE, ref);
  if (immediate) {
    show(immediate);
    return;
  }
  let callbacks = waiting.get(ref);
  if (!callbacks) waiting.set(ref, (callbacks = new Set()));
  callbacks.add(show);
}
