import { itemLabel } from '../lib/i18n/names';
import { mountBand } from '../lib/mount-band';
import { itemForStorey, storeyHeight } from '../lib/storeys';
import { disposeObject } from './builder-utils';
import { markOcclusionOverlay } from './occlusion-overlays';
import { DisposableLruCache } from './texture-lru';
import type { FloorLayout, FurnitureItem } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

const LABEL_TAG = 'item-label';

/**
 * Cache the 256×64 label texture keyed on the label text. Regenerating the
 * canvas + CanvasTexture on every scene rebuild is wasteful when the item
 * names haven't changed. Each caller gets a `.clone()` of the cached master
 * so the clone shares the underlying canvas image (cheap) yet is independently
 * disposable. The cache is LRU-capped because label text is user-authored:
 * evicted masters are disposed, which is safe for live clones (see
 * texture-lru.ts), while cached masters keep the shared GPU image alive.
 */
const labelTextureCache = new DisposableLruCache<ThreeNS.CanvasTexture>();

export function clearItemLabels(scene: ThreeNS.Scene): void {
  for (const obj of scene.children.filter((child) => child.userData.type === LABEL_TAG)) {
    scene.remove(obj);
    disposeObject(obj);
  }
}

/** How far above the top of an item's mesh its label floats. */
export const LABEL_RISE = 0.4;

/**
 * Where an item's label floats: above the top of its built mesh, from the
 * same band the selection outline uses, so a label sits over a pendant's
 * canopy or a painting rather than at floor + height, which put it 60 cm
 * under the shade and across the window glass (#657).
 */
export function itemLabelY(item: FurnitureItem, floor: Pick<FloorLayout, 'height'> | undefined, yOffset: number, roofed = false): number {
  const height = storeyHeight(floor);
  return yOffset + mountBand(itemForStorey(item, floor, roofed), height).top + LABEL_RISE;
}

export function renderItemLabels(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  items: readonly FurnitureItem[],
  yOffset: number,
  floor?: Pick<FloorLayout, 'height'>,
  roofed = false,
  /** The ground a garden item stands on, where it isn't `yOffset` (#665). */
  groundUnder?: (item: FurnitureItem) => number | null
): void {
  clearItemLabels(scene);
  for (const item of items) {
    if (!item.position) continue;
    const sprite = createLabelSprite(THREE, itemLabel(item));
    const standY = groundUnder?.(item) ?? yOffset;
    sprite.position.set(item.position.x, itemLabelY(item, floor, standY, roofed), item.position.z);
    sprite.userData.type = LABEL_TAG;
    sprite.userData.itemId = item.id;
    scene.add(sprite);
  }
}

function createLabelSprite(THREE: ThreeModule, text: string): ThreeNS.Sprite {
  const master = getLabelTexture(THREE, text);
  // Clone per sprite so each mesh owns a disposable copy sharing the cached
  // canvas image. (`Texture.clone()` already flags needsUpdate.)
  const texture = master.clone();

  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = markOcclusionOverlay(new THREE.Sprite(material));
  sprite.scale.set(1.2, 0.3, 1);
  return sprite;
}

function getLabelTexture(THREE: ThreeModule, text: string): ThreeNS.CanvasTexture {
  const cached = labelTextureCache.get(text);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  const padding = 12;
  const fontSize = 28;
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.roundRect(0, 0, canvas.width, canvas.height, 12);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Truncate over-long names with an ellipsis so the texture stays readable.
    const maxWidth = canvas.width - padding * 2;
    const display = fitText(ctx, text, maxWidth);
    ctx.fillText(display, canvas.width / 2, canvas.height / 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  // Crisper sampling at oblique angles.
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  labelTextureCache.set(text, texture);
  return texture;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

