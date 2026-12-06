import { DisposableLruCache, PATTERN_CACHE_CAPACITY } from './texture-lru';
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
 * Masters live in an LRU (texture-lru.ts): every surface gets a clone with its
 * own repeat, sharing the master's GPU image, so a disposed clone never frees
 * a picture another surface shows, and `clearTextureCaches` frees the masters
 * at unmount. Nothing here reaches the GLB or USDZ: `building-export` builds
 * the house without them, so a frame shows its painting and a floor its
 * pattern and colour there, as in a share link.
 */
const masters = new DisposableLruCache<ThreeNS.Texture>(PATTERN_CACHE_CAPACITY);
const loading = new Set<string>();
/** Refs that couldn't be had this session (not stored here, not an image): their colour shows. */
const failed = new Set<string>();
/** Waiting for a ref: called with its master once it loads. */
const waiting = new Map<string, Set<(texture: ThreeNS.Texture) => void>>();
const listeners = new Set<() => void>();
let version = 0;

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
  return masters.get(ref) !== undefined;
}

/** `ref`'s master texture, or null while it loads (a load starts) or when it can't be had. */
export function userImageTexture(THREE: ThreeModule, ref: string): ThreeNS.Texture | null {
  const master = masters.get(ref);
  if (master) return master;
  if (loading.has(ref) || failed.has(ref)) return null;
  loading.add(ref);
  import('./user-image-loader')
    .then((loader) => loader.loadUserImageTexture(THREE, ref))
    .then(
      (texture) => {
        loading.delete(ref);
        if (!texture) {
          failed.add(ref);
          waiting.delete(ref);
          return;
        }
        masters.set(ref, texture);
        version += 1;
        const callbacks = waiting.get(ref);
        waiting.delete(ref);
        for (const callback of callbacks ?? []) callback(texture);
        for (const listener of [...listeners]) listener();
      },
      () => {
        loading.delete(ref);
        failed.add(ref);
        waiting.delete(ref);
      }
    );
  return null;
}

/** `ref` was just stored (an import): try it again even if it couldn't be had before. */
export function retryUserImage(ref: string): void {
  failed.delete(ref);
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

/** Called by the frame's, the TV's and the rug's builders. */
export function markPhotoSurface(group: ThreeNS.Object3D, surface: PhotoSurface): void {
  photoSurfaces.set(group, surface);
}

/** The photo's lift off the surface it lies on, clear of z-fighting (#276). */
const PHOTO_GAP = 0.002;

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
    if (!group.parent) return;
    group.add(photoPlane(THREE, master, surface));
    for (const cover of surface.covers ?? []) cover.visible = false;
    onShown();
  };
  const immediate = userImageTexture(THREE, ref);
  if (immediate) {
    show(immediate);
    return;
  }
  if (failed.has(ref)) return;
  let callbacks = waiting.get(ref);
  if (!callbacks) waiting.set(ref, (callbacks = new Set()));
  callbacks.add(show);
}

function imageAspect(texture: ThreeNS.Texture): number {
  const image = texture.image as { width?: number; height?: number } | null;
  return image?.width && image.height ? image.width / image.height : 1;
}

/** A cover crop: the share of the image shown across and up, centred. */
export function coverCrop(imageAspect: number, surfaceAspect: number): { x: number; y: number } {
  return imageAspect > surfaceAspect ? { x: surfaceAspect / imageAspect, y: 1 } : { x: 1, y: imageAspect / surfaceAspect };
}

function photoPlane(THREE: ThreeModule, master: ThreeNS.Texture, surface: PhotoSurface): ThreeNS.Mesh {
  const map = withMaxAnisotropy(master.clone());
  const crop = coverCrop(imageAspect(master), surface.width / surface.height);
  map.repeat.set(crop.x, crop.y);
  map.offset.set((1 - crop.x) / 2, (1 - crop.y) / 2);
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: surface.roughness,
    metalness: 0,
    ...(surface.opacity < 1 ? { transparent: true, opacity: surface.opacity } : {}),
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(surface.width, surface.height), material);
  plane.receiveShadow = true;
  const gap = surface.facing === 'back' ? -PHOTO_GAP : PHOTO_GAP;
  if (surface.facing === 'up') {
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(surface.x, surface.y + PHOTO_GAP, surface.z);
  } else {
    if (surface.facing === 'back') plane.rotation.y = Math.PI;
    plane.position.set(surface.x, surface.y, surface.z + gap);
  }
  // A mirrored item (scale.x −1, set after the build) would show the photo
  // back to front: read it the right way round whatever the group's scale.
  let flipped = false;
  plane.onBeforeRender = () => {
    let mirrored = false;
    for (let node: ThreeNS.Object3D | null = plane.parent; node; node = node.parent) if (node.scale.x < 0) mirrored = !mirrored;
    if (mirrored === flipped) return;
    flipped = mirrored;
    map.repeat.x = mirrored ? -crop.x : crop.x;
    map.offset.x = mirrored ? (1 + crop.x) / 2 : (1 - crop.x) / 2;
  };
  return plane;
}
