import { fitWithin, readUserImage } from '../lib/user-image-store';
import { drawsForPhone, withMaxAnisotropy } from './texture-settings';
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
