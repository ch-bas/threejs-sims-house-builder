import { describe, expect, it } from 'vitest';
import { layoutReducer } from '../hooks/layout-reducer';
import { parseStoredLayout } from './schema';
import { decodeShareUrl, encodeShareUrl } from './share';
import {
  clampTileSize,
  imageWallSide,
  itemPhotoRef,
  repairSurfaceImage,
  userImageRefs,
  userImageRefsInJson,
  withItemPhoto,
  withSurfaceImage,
  withoutUserImages,
} from './user-images';
import type { FloorLayout, FurnitureItem, InteriorWall, RoomLayout } from './types';

const REF_A = `sha256-${'a'.repeat(64)}`;
const REF_B = `sha256-${'b'.repeat(64)}`;

function item(fields: Partial<FurnitureItem> = {}): FurnitureItem {
  return { id: 'p', type: 'painting', name: 'Painting', width: 0.8, depth: 0.05, height: 0.6, color: '#5D4037', icon: '🖼️', position: { x: 0, z: 0 }, ...fields };
}

function floor(fields: Partial<FloorLayout> = {}): FloorLayout {
  return { id: 'f0', name: 'Ground', items: [], floorColor: '#cccccc', ...fields };
}

function house(floors: FloorLayout[]): RoomLayout {
  return { id: 'h', name: 'House', width: 8, height: 6, floors } as RoomLayout;
}

const wall: InteriorWall = { id: 'w', x1: 0, z1: 0, x2: 2, z2: 0 };

describe('user images (#1111)', () => {
  it('shows a photo only on a frame, a TV or a rug with a real ref', () => {
    expect(itemPhotoRef(item({ photoRef: REF_A }))).toBe(REF_A);
    expect(itemPhotoRef(item({ type: 'tv', photoRef: REF_A }))).toBe(REF_A);
    expect(itemPhotoRef(item({ type: 'sofa', photoRef: REF_A }))).toBeNull();
    expect(itemPhotoRef(item({ photoRef: 'nope' }))).toBeNull();
  });

  it('keeps a valid surface image and drops a bad one', () => {
    const image = { ref: REF_A, w: 0.6, h: 0.6 };
    expect(repairSurfaceImage(image)).toBe(image);
    expect(repairSurfaceImage({ ...image, extra: 1 })).toEqual(image);
    expect(repairSurfaceImage({ ref: 'x', w: 0.6, h: 0.6 })).toBeNull();
    expect(repairSurfaceImage({ ref: REF_A, w: 0, h: 0.6 })).toBeNull();
    expect(repairSurfaceImage({ ref: REF_A, w: Number.NaN, h: 0.6 })).toBeNull();
    expect(repairSurfaceImage({ ref: REF_A, w: 0.6, h: 999 })).toBeNull();
    expect(clampTileSize(100)).toBe(20);
    expect(clampTileSize(-1)).toBeNull();
  });

  it('loads saves with images by ref and drops what is broken, never the house', () => {
    const stored = house([
      floor({
        items: [item({ photoRef: REF_A }), item({ id: 'q', photoRef: 'data:image/png;base64,AAAA' })],
        floorImage: { ref: REF_B, w: 0.6, h: 0.3 },
        wallImage: { ref: 'bad', w: 1, h: 1 } as never,
        interiorWalls: [{ ...wall, image: { ref: REF_A, w: 1, h: 2 }, imageB: { ref: REF_A, w: -1, h: 2 } }],
      }),
    ]);
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(stored)));
    const loaded = parsed!.floors[0]!;
    expect(loaded.items[0]!.photoRef).toBe(REF_A);
    expect('photoRef' in loaded.items[1]!).toBe(false);
    expect(loaded.floorImage).toEqual({ ref: REF_B, w: 0.6, h: 0.3 });
    expect('wallImage' in loaded).toBe(false);
    expect(loaded.interiorWalls![0]!.image).toEqual({ ref: REF_A, w: 1, h: 2 });
    expect('imageB' in loaded.interiorWalls![0]!).toBe(false);
  });

  it('lists the refs a house names, once each, and finds them in JSON', () => {
    const layout = house([
      floor({ items: [item({ photoRef: REF_A }), item({ id: 'r', type: 'rug', photoRef: REF_A })], floorImage: { ref: REF_B, w: 1, h: 1 } }),
    ]);
    expect(userImageRefs(layout).sort()).toEqual([REF_A, REF_B]);
    expect(userImageRefsInJson(JSON.stringify(layout)).sort()).toEqual([REF_A, REF_B]);
    // Escaped, as a recovered copy's raw text holds it.
    expect(userImageRefsInJson(JSON.stringify(JSON.stringify(layout))).sort()).toEqual([REF_A, REF_B]);
  });

  it('strips every image for a share link, and is the same object when there are none', () => {
    const plain = house([floor({ items: [item()] })]);
    expect(withoutUserImages(plain)).toBe(plain);
    const dressed = house([
      floor({
        items: [item({ photoRef: REF_A })],
        floorImage: { ref: REF_B, w: 1, h: 1 },
        wallImage: { ref: REF_B, w: 1, h: 1 },
        interiorWalls: [{ ...wall, image: { ref: REF_A, w: 1, h: 1 } }],
      }),
    ]);
    const stripped = withoutUserImages(dressed);
    expect(userImageRefs(stripped)).toEqual([]);
    expect(stripped.floors[0]!.items[0]!.color).toBe('#5D4037');
  });

  it('leaves the images out of a share link', async () => {
    const dressed = house([floor({ items: [item({ photoRef: REF_A })], floorImage: { ref: REF_B, w: 1, h: 1 } })]);
    const { url } = await encodeShareUrl(dressed, 'https://example.test/');
    const decoded = await decodeShareUrl(url.slice(url.indexOf('#')));
    expect(decoded).not.toBeNull();
    expect(userImageRefs(decoded!)).toEqual([]);
    expect(decoded!.floors[0]!.items[0]!.color).toBe('#5D4037');
  });

  it('sets and clears a photo, refusing other types and bad refs', () => {
    const frame = item();
    const shown = withItemPhoto(frame, REF_A);
    expect(shown.photoRef).toBe(REF_A);
    expect(withItemPhoto(shown, REF_A)).toBe(shown);
    expect('photoRef' in withItemPhoto(shown, null)).toBe(false);
    expect(withItemPhoto(item({ type: 'sofa' }), REF_A).photoRef).toBeUndefined();
    expect(withItemPhoto(frame, 'bad')).toBe(frame);
  });

  it('sets a floor or wall finish, keeping identity for no-ops and refusals', () => {
    const storey = floor();
    const image = { ref: REF_A, w: 0.6, h: 0.6 };
    const tiled = withSurfaceImage(storey, 'floor', image);
    expect(tiled.floorImage).toEqual(image);
    expect(withSurfaceImage(tiled, 'floor', { ...image })).toBe(tiled);
    expect(withSurfaceImage(tiled, 'floor', { ...image, w: 0 })).toBe(tiled);
    expect('floorImage' in withSurfaceImage(tiled, 'floor', null)).toBe(false);
    expect(withSurfaceImage(storey, 'walls', null)).toBe(storey);
  });

  it('sets one face of a partition or both', () => {
    const image = { ref: REF_A, w: 1, h: 1 };
    const both = imageWallSide(wall, image, undefined);
    expect(both.image).toEqual(image);
    expect(both.imageB).toEqual(image);
    const front = imageWallSide(wall, image, 'a');
    expect(front.image).toEqual(image);
    expect(front.imageB).toBeUndefined();
    const cleared = imageWallSide(both, null, 'b');
    expect(cleared.image).toEqual(image);
    expect('imageB' in cleared).toBe(false);
    expect(imageWallSide(wall, null, undefined)).toBe(wall);
  });

  it('reducer: each edit is one action, a no-op keeps the state', () => {
    const state = { layout: house([floor({ items: [item()], interiorWalls: [wall] })]), activeFloorIndex: 0 };
    const photographed = layoutReducer(state, { type: 'setItemPhoto', id: 'p', ref: REF_A });
    expect(photographed.layout.floors[0]!.items[0]!.photoRef).toBe(REF_A);
    expect(layoutReducer(photographed, { type: 'setItemPhoto', id: 'p', ref: REF_A })).toBe(photographed);
    expect(layoutReducer(state, { type: 'setItemPhoto', id: 'missing', ref: REF_A })).toBe(state);
    const tiled = layoutReducer(state, { type: 'setSurfaceImage', target: 'walls', image: { ref: REF_B, w: 0.5, h: 1 } });
    expect(tiled.layout.floors[0]!.wallImage).toEqual({ ref: REF_B, w: 0.5, h: 1 });
    const papered = layoutReducer(state, { type: 'setInteriorWallImage', id: 'w', image: { ref: REF_B, w: 0.5, h: 1 }, side: 'a' });
    expect(papered.layout.floors[0]!.interiorWalls![0]!.image?.ref).toBe(REF_B);
    expect(layoutReducer(state, { type: 'setInteriorWallImage', id: 'nope', image: null })).toBe(state);
  });

  it('reducer: an image picked on one storey is refused once another is active', () => {
    const state = { layout: house([floor({ items: [item()], interiorWalls: [wall] })]), activeFloorIndex: 0 };
    const here = state.layout.floors[0]!.id;
    const image = { ref: REF_B, w: 0.5, h: 1 };
    expect(layoutReducer(state, { type: 'setItemPhoto', id: 'p', ref: REF_A, floorId: 'elsewhere' })).toBe(state);
    expect(layoutReducer(state, { type: 'setSurfaceImage', target: 'floor', image, floorId: 'elsewhere' })).toBe(state);
    expect(layoutReducer(state, { type: 'setInteriorWallImage', id: 'w', image, floorId: 'elsewhere' })).toBe(state);
    expect(layoutReducer(state, { type: 'setSurfaceImage', target: 'floor', image, floorId: here }).layout.floors[0]!.floorImage).toEqual(image);
  });
});
