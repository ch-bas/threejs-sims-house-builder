/**
 * The player's own images (#1111): a photo in a frame, on a TV or as a rug,
 * and an image as a floor or wall finish with a real tile size. The light
 * half, what the schema, the share link and the scene need at once; the
 * images themselves live in the floor-plan image store (IndexedDB, keyed by
 * the SHA-256 of the data URL, `lib/plan-image-store.ts`), loaded through
 * `lib/user-image-store.ts` with `import()`.
 *
 * A house only ever names an image (`sha256-…`): saves, restore points,
 * library copies and kept versions hold the ref, never the pixels, so
 * localStorage never fills with photos. Where the image can't be had (a
 * share link, another browser, a cleared store) the item's colour and the
 * storey's pattern and colour show instead.
 *
 * No React and no Three.js.
 */

import { isPlanImageRef } from './plan-image-ref';
import type { FloorLayout, FurnitureItem, InteriorWall, RoomLayout, SurfaceImage } from './types';

/** The item types that take a photo, and where it goes: the frame's canvas, the screen, the rug's face. */
export const PHOTO_TYPES: ReadonlySet<string> = new Set(['painting', 'tv', 'rug']);

/**
 * Where a downloaded house carries its images, `{ ref: dataUrl }`, beside
 * the house's own keys: the schema leaves it out, the importer stores it.
 */
export const USER_IMAGES_KEY = 'userImages';
/** Most data URL characters of images one house file carries beside the house (about a hundred photos). */
export const MAX_FILE_USER_IMAGE_CHARS = 32 * 1024 * 1024;

const storedListeners = new Set<(ref: string | null) => void>();
/** Where a tab says it stored an image (#1163), like the album's channel. */
const STORED_CHANNEL_NAME = 'standalone-room-organizer-user-images';
let storedChannel: BroadcastChannel | null = null;
let onVisible: (() => void) | null = null;

function emitStored(ref: string | null): void {
  for (const listener of [...storedListeners]) listener(ref);
}

/**
 * Called by the image store each time an image is kept: the scene and the
 * picker try it again. One `stored` in IndexedDB is told to the other tabs
 * too (#1163), which can read it from there; a session-only one is this
 * tab's alone.
 */
export function noteUserImageStored(ref: string, stored = false): void {
  emitStored(ref);
  if (!stored || typeof BroadcastChannel === 'undefined') return;
  try {
    // The tab's own channel never hears what it posts; a fresh one would, here too.
    if (storedChannel) storedChannel.postMessage(ref);
    else {
      const sender = new BroadcastChannel(STORED_CHANNEL_NAME);
      sender.postMessage(ref);
      sender.close();
    }
  } catch {
    // No channel: the other tab retries when it is shown again, or after a while.
  }
}

function listenAcrossTabs(): void {
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      storedChannel = new BroadcastChannel(STORED_CHANNEL_NAME);
      storedChannel.onmessage = (event: MessageEvent) => {
        if (isPlanImageRef(event.data)) emitStored(event.data);
      };
      return;
    } catch {
      storedChannel = null;
    }
  }
  // No channel: another tab may have stored any image while this one was hidden.
  if (typeof document === 'undefined') return;
  onVisible = () => {
    if (document.visibilityState === 'visible') emitStored(null);
  };
  document.addEventListener('visibilitychange', onVisible);
}

function stopListening(): void {
  storedChannel?.close();
  storedChannel = null;
  if (onVisible) document.removeEventListener('visibilitychange', onVisible);
  onVisible = null;
}

/**
 * Follow images kept in this tab or stored by another: `ref` is the image,
 * or null when any image may have been stored elsewhere (no BroadcastChannel
 * here: told when the tab is shown again). Returns the unsubscribe.
 */
export function subscribeUserImageStored(listener: (ref: string | null) => void): () => void {
  if (storedListeners.size === 0) listenAcrossTabs();
  storedListeners.add(listener);
  return () => {
    if (!storedListeners.delete(listener)) return;
    if (storedListeners.size === 0) stopListening();
  };
}

/** Tile edge limits in metres: 2 cm to 20 m (a mural across a whole wall). */
export const MIN_TILE_SIZE = 0.02;
export const MAX_TILE_SIZE = 20;

/** Whether `item` shows its own photo. */
export function itemPhotoRef(item: Pick<FurnitureItem, 'type' | 'photoRef'>): string | null {
  return item.photoRef !== undefined && PHOTO_TYPES.has(item.type) && isPlanImageRef(item.photoRef) ? item.photoRef : null;
}

function isTileSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_TILE_SIZE && value <= MAX_TILE_SIZE;
}

/** A surface image as stored, or null: a bad ref or size is dropped, never the house. */
export function repairSurfaceImage(value: unknown): SurfaceImage | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { ref, w, h } = value as Record<string, unknown>;
  if (!isPlanImageRef(ref) || !isTileSize(w) || !isTileSize(h)) return null;
  const keys = Object.keys(value);
  return keys.length === 3 ? (value as SurfaceImage) : { ref, w, h };
}

/** A tile size clamped into range; null for anything that isn't a positive number. */
export function clampTileSize(metres: number): number | null {
  if (!Number.isFinite(metres) || metres <= 0) return null;
  return Math.min(MAX_TILE_SIZE, Math.max(MIN_TILE_SIZE, metres));
}

/** Two surface images that look the same. */
export function sameSurfaceImage(a: SurfaceImage | undefined, b: SurfaceImage | undefined): boolean {
  return a === b || (!!a && !!b && a.ref === b.ref && a.w === b.w && a.h === b.h);
}

const REF_IN_JSON = /\\?"(?:photoRef|ref)\\?"\s*:\s*\\?"(sha256-[0-9a-f]{64})\\?"/g;

/**
 * Every image ref a house's JSON names as a photo or a finish (and any
 * `ref` field holding one, which is what a surface image is): for a file
 * that must carry them. Escaped JSON (a recovered copy's raw text) too.
 */
export function userImageRefsInJson(json: string): string[] {
  const refs = new Set<string>();
  for (const match of json.matchAll(REF_IN_JSON)) refs.add(match[1]!);
  return [...refs];
}

/** Every image ref `layout` names as a photo or a finish, each once. */
export function userImageRefs(layout: Pick<RoomLayout, 'floors'>): string[] {
  const refs = new Set<string>();
  for (const floor of layout.floors) {
    for (const item of floor.items) {
      const ref = itemPhotoRef(item);
      if (ref) refs.add(ref);
    }
    if (floor.floorImage) refs.add(floor.floorImage.ref);
    if (floor.wallImage) refs.add(floor.wallImage.ref);
    for (const wall of floor.interiorWalls ?? []) {
      if (wall.image) refs.add(wall.image.ref);
      if (wall.imageB) refs.add(wall.imageB.ref);
    }
  }
  return [...refs];
}

function wallWithoutImages(wall: InteriorWall): InteriorWall {
  if (!wall.image && !wall.imageB) return wall;
  const { image: _a, imageB: _b, ...rest } = wall;
  return rest;
}

function itemWithoutPhoto(item: FurnitureItem): FurnitureItem {
  if (item.photoRef === undefined) return item;
  const { photoRef: _photo, ...rest } = item;
  return rest;
}

function floorWithoutImages(floor: FloorLayout): FloorLayout {
  const items = floor.items.some((item) => item.photoRef !== undefined) ? floor.items.map(itemWithoutPhoto) : floor.items;
  const walls = floor.interiorWalls?.some((wall) => wall.image || wall.imageB) ? floor.interiorWalls.map(wallWithoutImages) : floor.interiorWalls;
  if (items === floor.items && walls === floor.interiorWalls && !floor.floorImage && !floor.wallImage) return floor;
  const { floorImage: _floor, wallImage: _walls, ...rest } = floor;
  return { ...rest, items, ...(walls ? { interiorWalls: walls } : {}) };
}

/**
 * `layout` without any of the player's images (#1111): what a share link
 * carries, as it carries no floor-plan image. Each item keeps its colour and
 * each storey its pattern and colour, which show in their place. The same
 * object when there is nothing to drop.
 */
export function withoutUserImages<T extends Pick<RoomLayout, 'floors'>>(layout: T): T {
  const floors = layout.floors.map(floorWithoutImages);
  return floors.every((floor, index) => floor === layout.floors[index]) ? layout : { ...layout, floors };
}

/** `item` showing the photo `ref` names (null: none); the same object when nothing changes or it can't take one. */
export function withItemPhoto(item: FurnitureItem, ref: string | null): FurnitureItem {
  if ((ref ?? undefined) === item.photoRef) return item;
  if (ref === null) {
    const { photoRef: _old, ...rest } = item;
    return rest;
  }
  return PHOTO_TYPES.has(item.type) && isPlanImageRef(ref) ? { ...item, photoRef: ref } : item;
}

/** Where a storey wears an image finish. */
export type SurfaceTarget = 'floor' | 'walls';

const SURFACE_FIELD = { floor: 'floorImage', walls: 'wallImage' } as const;

function checkedImage(image: SurfaceImage | null): SurfaceImage | null | undefined {
  if (image === null) return null;
  // Not one a load would keep: refused (undefined), so the reducer changes nothing.
  return repairSurfaceImage(image) ?? undefined;
}

/**
 * `floor` with its floor or outer walls wearing `image` (null: none); the
 * same object when nothing changes or the image isn't one a save could keep.
 */
export function withSurfaceImage(floor: FloorLayout, target: SurfaceTarget, image: SurfaceImage | null): FloorLayout {
  const next = checkedImage(image);
  const field = SURFACE_FIELD[target];
  if (next === undefined || sameSurfaceImage(floor[field], next ?? undefined)) return floor;
  const { [field]: _old, ...rest } = floor;
  return next ? { ...rest, [field]: { ref: next.ref, w: next.w, h: next.h } } : rest;
}

/**
 * The partition with one face's image finish set (`side` 'a' or 'b'), or
 * both when `side` is undefined; null clears. The same object when nothing
 * changes or the image isn't valid. Each face has its own: `imageB` doesn't
 * fall back to `image` the way `patternB` does to `pattern`.
 */
export function imageWallSide(wall: InteriorWall, image: SurfaceImage | null, side: 'a' | 'b' | undefined): InteriorWall {
  const next = checkedImage(image);
  if (next === undefined) return wall;
  const front = side === 'b' ? wall.image : next ?? undefined;
  const back = side === 'a' ? wall.imageB : next ?? undefined;
  if (sameSurfaceImage(front, wall.image) && sameSurfaceImage(back, wall.imageB)) return wall;
  const { image: _a, imageB: _b, ...plain } = wall;
  return { ...plain, ...(front ? { image: front } : {}), ...(back ? { imageB: back } : {}) };
}
