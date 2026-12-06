import { fitWithin, readUserImage } from '../lib/user-image-store';
import { drawsForPhone, withMaxAnisotropy } from './texture-settings';
import type { PhotoSurface } from './user-image-textures';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/** Texture edge caps (#1111): phones keep pictures small on the GPU, like their pattern tiles (#757). */
export const USER_TEXTURE_EDGE = 1024;
export const PHONE_USER_TEXTURE_EDGE = 512;

/**
 * The texture for the image `ref` names (#1111), or null when it can't be had
 * here: read from the image store, decoded from its data URL (the CSP allows
 * no `blob:` images) and drawn at most `USER_TEXTURE_EDGE` px (512 on
 * phones). Loaded with `import()` by `three/user-image-textures.ts`.
 */
export async function loadUserImageTexture(THREE: ThreeModule, ref: string): Promise<ThreeNS.Texture | null> {
  const dataUrl = await readUserImage(ref);
  if (!dataUrl || typeof document === 'undefined') return null;
  const image = new Image();
  image.decoding = 'async';
  image.src = dataUrl;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const size = fitWithin(image.naturalWidth, image.naturalHeight, drawsForPhone() ? PHONE_USER_TEXTURE_EDGE : USER_TEXTURE_EDGE);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(image, 0, 0, size.width, size.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return withMaxAnisotropy(texture);
}

/** The photo's lift off the surface it lies on, clear of z-fighting (#276). */
const PHOTO_GAP = 0.002;

function imageAspect(texture: ThreeNS.Texture): number {
  const image = texture.image as { width?: number; height?: number } | null;
  return image?.width && image.height ? image.width / image.height : 1;
}

/** A cover crop: the share of the image shown across and up, centred. */
export function coverCrop(imageAspect: number, surfaceAspect: number): { x: number; y: number } {
  return imageAspect > surfaceAspect ? { x: surfaceAspect / imageAspect, y: 1 } : { x: 1, y: imageAspect / surfaceAspect };
}

/** The photo on a frame, TV or rug (`dressItemPhoto`): a plane cropped to fill `surface`. */
export function photoPlane(THREE: ThreeModule, master: ThreeNS.Texture, surface: PhotoSurface): ThreeNS.Mesh {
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
