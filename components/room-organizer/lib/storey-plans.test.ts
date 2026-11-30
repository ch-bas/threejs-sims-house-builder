import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutState } from '../hooks/layout-reducer';
import { makeFloor, makeLayout } from './__testfixtures__/fixtures';
import { BACKUP_FORMAT, BACKUP_VERSION, backupNamesPlanImages, inlineBackupPlanImages, type BackupBundle } from './backup';
import { STORAGE_KEY } from './constants';
import { drawnFloorPlanImage, storeyIsTraced, storeyPlanFit } from './floor-plan-fit';
import { addReceivedLayout, listReceivedLayouts } from './pasteboard';
import { compactStoredHouse, saveLayout } from './persistence';
import { anyPlanImagePending, compactPlanImage, heldPlanImages, pendingPlanImageRef } from './plan-image-ref';
import {
  createMemoryPlanImageBackend,
  hashPlanImage,
  inlinePlanImageRefs,
  resetPlanImageStoreForTests,
  resolvePlanImage,
  setPersistenceManagerForTests,
  setPlanImageBackendForTests,
  storePlanImage,
} from './plan-image-store';
import { parseStoredLayout } from './schema';
import { decodeShareUrl, encodeShareUrl } from './share';
import { plansFollowFloors, storeyPlan, withStoreyPlan, withoutPlanImages, withoutSharedPlans } from './storey-plans';
import {
  VERSION_HISTORY_STORAGE_KEY,
  VERSION_KEPT_STORAGE_KEY,
  getSnapshot,
  keepLayout,
  listKeptVersions,
  listSnapshots,
  recordSnapshot,
  snapshotIsLayout,
  withSnapshotPlans,
  type VersionHistoryStore,
} from './version-history';
import type { RoomLayout } from './types';

const GROUND = `data:image/jpeg;base64,${'G'.repeat(5000)}`;
const UPPER = `data:image/jpeg;base64,${'U'.repeat(5000)}`;
const THIRD = `data:image/png;base64,${'T'.repeat(5000)}`;
const PERSISTENT = { persisted: () => Promise.resolve(true) };
const TRANSFORM = { scale: 0.02, offsetX: 0.5, offsetZ: -0.25 };

/** Two storeys, each tracing its own image, the upper one calibrated and kept as an underlay. */
function twoStoreyHouse(): RoomLayout {
  return makeLayout({
    id: 'house-1',
    floorPlanImage: GROUND,
    floorPlanOpacity: 0.4,
    floors: [
      makeFloor({ id: 'ground', name: 'Ground Floor' }),
      makeFloor({
        id: 'first',
        name: 'First Floor',
        floorPlanImage: UPPER,
        floorPlanOpacity: 0.7,
        floorPlanFitMode: 'contain',
        floorPlanTransform: TRANSFORM,
        floorPlanMode: 'underlay',
      }),
    ],
  });
}

function state(layout: RoomLayout, activeFloorIndex = 0): LayoutState {
  return { layout, activeFloorIndex };
}

class MemoryStorage implements VersionHistoryStore {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  /** Every stored value joined, for "never holds X" checks. */
  everything(): string {
    return [...this.map.values()].join('\n');
  }
}

describe('storey plans: reading and writing (#936)', () => {
  it('reads the ground floor from the house and every other storey from its floor', () => {
    const house = twoStoreyHouse();
    expect(storeyPlan(house, 0)).toBe(house);
    expect(storeyPlan(house, 1)).toBe(house.floors[1]);
    expect(storeyPlan(house, 7)).toEqual({});
    expect(drawnFloorPlanImage(house, 0)).toBe(GROUND);
    // An underlay is a 2D guide only: the 3D floor wears nothing.
    expect(drawnFloorPlanImage(house, 1)).toBeNull();
    expect(storeyIsTraced(house, 1)).toBe(false);
    expect(storeyPlanFit(house, 1)).toEqual({ width: 8, depth: 8, mode: 'contain', transform: TRANSFORM });
    expect(storeyPlanFit(house, 0)).toEqual({ width: 8, depth: 8, mode: 'stretch' });
  });

  it('changes one storey only, and returns the same house when nothing changes', () => {
    const house = twoStoreyHouse();
    expect(withStoreyPlan(house, 1, (plan) => plan)).toBe(house);
    expect(withStoreyPlan(house, 5, (plan) => ({ ...plan, floorPlanOpacity: 1 }))).toBe(house);
    const edited = withStoreyPlan(house, 1, (plan) => ({ ...plan, floorPlanOpacity: 0.1 }));
    expect(edited.floors[1]?.floorPlanOpacity).toBe(0.1);
    expect(edited.floorPlanOpacity).toBe(0.4);
    expect(edited.floors[0]).toBe(house.floors[0]);
    const ground = withStoreyPlan(house, 0, (plan) => ({ ...plan, floorPlanOpacity: 0.9 }));
    expect(ground.floorPlanOpacity).toBe(0.9);
    expect(ground.floors).toBe(house.floors);
  });

  it('lists every storey’s image', () => {
    expect(heldPlanImages(twoStoreyHouse())).toEqual([GROUND, UPPER]);
    expect(heldPlanImages(makeLayout())).toEqual([]);
  });
});

describe('storey plans in the reducer (#936)', () => {
  it('uploads to the active storey, leaving the ground floor’s image alone', () => {
    const house = makeLayout({ floorPlanImage: GROUND, floors: [makeFloor(), makeFloor({ id: 'first', name: 'First' })] });
    const next = layoutReducer(state(house, 1), { type: 'setFloorPlan', image: UPPER });
    expect(next.layout.floorPlanImage).toBe(GROUND);
    expect(next.layout.floors[1]?.floorPlanImage).toBe(UPPER);
    expect(next.layout.floors[0]).toBe(house.floors[0]);
  });

  it('uploads to the storey it was picked for, whichever shows now; a removed one is a no-op', () => {
    const house = makeLayout({ floors: [makeFloor(), makeFloor({ id: 'first', name: 'First' })] });
    const onGround = state(house, 0);
    const next = layoutReducer(onGround, { type: 'setFloorPlan', image: UPPER, floorId: 'first' });
    expect(next.layout.floors[1]?.floorPlanImage).toBe(UPPER);
    expect(next.layout.floorPlanImage).toBeUndefined();
    expect(layoutReducer(onGround, { type: 'setFloorPlan', image: UPPER, floorId: 'gone' })).toBe(onGround);
  });

  it('opacity, fit, mode and calibration each edit the active storey; repeats are no-ops', () => {
    let current = state(twoStoreyHouse(), 1);
    current = layoutReducer(current, { type: 'setFloorPlanOpacity', opacity: 2 });
    expect(current.layout.floors[1]?.floorPlanOpacity).toBe(1);
    expect(current.layout.floorPlanOpacity).toBe(0.4);
    current = layoutReducer(current, { type: 'setFloorPlanFitMode', mode: 'cover' });
    expect(current.layout.floors[1]?.floorPlanFitMode).toBe('cover');
    expect(current.layout.floorPlanFitMode).toBeUndefined();
    current = layoutReducer(current, { type: 'setFloorPlanMode', mode: 'drawing' });
    expect(current.layout.floors[1]?.floorPlanMode).toBeUndefined();
    expect(storeyIsTraced(current.layout, 1)).toBe(true);
    current = layoutReducer(current, { type: 'setFloorPlanTransform', transform: null });
    expect(current.layout.floors[1]?.floorPlanTransform).toBeUndefined();
    for (const action of [
      { type: 'setFloorPlanOpacity', opacity: 1 },
      { type: 'setFloorPlanFitMode', mode: 'cover' },
      { type: 'setFloorPlanMode', mode: 'drawing' },
      { type: 'setFloorPlanTransform', transform: null },
      { type: 'setFloorPlan', image: UPPER },
    ] as const) {
      expect(layoutReducer(current, action)).toBe(current);
    }
  });

  it('a calibration on a storey without an image is refused', () => {
    const house = makeLayout({ floorPlanImage: GROUND, floors: [makeFloor(), makeFloor({ id: 'first', name: 'First' })] });
    const before = state(house, 1);
    expect(layoutReducer(before, { type: 'setFloorPlanTransform', transform: TRANSFORM })).toBe(before);
    expect(layoutReducer(before, { type: 'setFloorPlanMode', mode: 'underlay' })).toBe(before);
  });

  it('removing a storey’s image takes its ref, calibration and mode, and only its own', () => {
    const house = twoStoreyHouse();
    const next = layoutReducer(state(house, 1), { type: 'setFloorPlan', image: null });
    const upper = next.layout.floors[1];
    expect(upper && ['floorPlanImage', 'floorPlanImageRef', 'floorPlanTransform', 'floorPlanMode'].some((key) => key in upper)).toBe(false);
    expect(next.layout.floorPlanImage).toBe(GROUND);
  });

  it('a reorder moves each plan with its storey, and moving back is exact', () => {
    const house = twoStoreyHouse();
    const swapped = layoutReducer(state(house, 0), { type: 'reorderFloor', from: 1, to: 0 });
    expect(swapped.layout.floors.map((floor) => floor.id)).toEqual(['first', 'ground']);
    // The first floor is the ground floor now: its plan is the house's.
    expect(swapped.layout.floorPlanImage).toBe(UPPER);
    expect(swapped.layout.floorPlanTransform).toEqual(TRANSFORM);
    expect(swapped.layout.floorPlanMode).toBe('underlay');
    expect(swapped.layout.floors[0]?.floorPlanImage).toBeUndefined();
    expect(swapped.layout.floors[1]?.floorPlanImage).toBe(GROUND);
    expect(swapped.layout.floors[1]?.floorPlanOpacity).toBe(0.4);
    const back = layoutReducer(swapped, { type: 'reorderFloor', from: 1, to: 0 });
    expect(back.layout).toEqual(house);
  });

  it('removing the ground floor promotes the next storey’s plan to the house', () => {
    const house = twoStoreyHouse();
    const next = layoutReducer(state(house, 1), { type: 'removeFloor', index: 0 });
    expect(next.layout.floors.map((floor) => floor.id)).toEqual(['first']);
    expect(next.layout.floorPlanImage).toBe(UPPER);
    expect(next.layout.floorPlanOpacity).toBe(0.7);
    expect(next.layout.floors[0]?.floorPlanImage).toBeUndefined();
    // Removing an upper storey leaves the ground floor's plan where it is.
    const upperGone = layoutReducer(state(house, 0), { type: 'removeFloor', index: 1 });
    expect(upperGone.layout.floorPlanImage).toBe(GROUND);
    expect(heldPlanImages(upperGone.layout)).toEqual([GROUND]);
  });

  it('a duplicated storey starts without a plan of its own', () => {
    const house = twoStoreyHouse();
    const next = layoutReducer(state(house, 1), { type: 'duplicateFloor', sourceIndex: 1, newId: 'copy', idSuffix: 'x' });
    const copy = next.layout.floors[2];
    expect(copy?.id).toBe('copy');
    expect(copy && Object.keys(copy).some((key) => key.startsWith('floorPlan'))).toBe(false);
    expect(next.layout.floors[1]?.floorPlanImage).toBe(UPPER);
  });

  it('a whole-house load drops a calibration and mode left without their image, on every storey', () => {
    const house = makeLayout({
      floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanTransform: TRANSFORM, floorPlanMode: 'underlay', floorPlanOpacity: 0.3 })],
    });
    const next = layoutReducer(state(makeLayout()), { type: 'applyLayout', layout: house });
    expect(next.layout.floors[1]?.floorPlanTransform).toBeUndefined();
    expect(next.layout.floors[1]?.floorPlanMode).toBeUndefined();
    expect(next.layout.floors[1]?.floorPlanOpacity).toBe(0.3);
    // One naming its stored image still has it.
    const named = makeLayout({
      floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImageRef: `sha256-${'a'.repeat(64)}`, floorPlanTransform: TRANSFORM })],
    });
    expect(layoutReducer(state(makeLayout()), { type: 'applyLayout', layout: named }).layout.floors[1]?.floorPlanTransform).toEqual(TRANSFORM);
  });
});

describe('storey plans through the schema (#936)', () => {
  it('an old save with one image keeps it on the ground floor, loaded as stored', () => {
    const old = {
      name: 'Old',
      width: 9,
      height: 7,
      floorPlanImage: GROUND,
      floorPlanOpacity: 0.6,
      floorPlanFitMode: 'cover',
      floorPlanTransform: TRANSFORM,
      floors: [
        { id: 'ground', name: 'Ground Floor', floorColor: '#ccc', items: [] },
        { id: 'first', name: 'First Floor', floorColor: '#ddd', items: [] },
      ],
    };
    const text = JSON.stringify(old);
    const parsed = parseStoredLayout(JSON.parse(text));
    expect(JSON.stringify(parsed)).toBe(text);
    expect(drawnFloorPlanImage(parsed!, 0)).toBe(GROUND);
    expect(drawnFloorPlanImage(parsed!, 1)).toBeNull();
    // And once more through the reducer's load, as the editor applies it.
    const applied = layoutReducer(state(makeLayout()), { type: 'applyLayout', layout: parsed! }).layout;
    expect(JSON.stringify(applied)).toBe(text);
  });

  it('a legacy single-floor save keeps its image on the ground floor', () => {
    const legacy = { name: 'Legacy', width: 6, height: 5, items: [], floorColor: '#eee', floorPlanImage: GROUND, floorPlanOpacity: 0.8 };
    const parsed = parseStoredLayout(legacy);
    expect(parsed?.floorPlanImage).toBe(GROUND);
    expect(parsed?.floors).toHaveLength(1);
    expect(parsed?.floors[0]?.floorPlanImage).toBeUndefined();
  });

  it('a save with storey plans loads as stored', () => {
    const house = twoStoreyHouse();
    const text = JSON.stringify(house);
    expect(JSON.stringify(parseStoredLayout(JSON.parse(text)))).toBe(text);
  });

  it('repairs a storey’s bad plan fields instead of refusing the house', () => {
    const house = JSON.parse(JSON.stringify(twoStoreyHouse())) as Record<string, unknown> & { floors: Record<string, unknown>[] };
    const upper = house.floors[1]!;
    upper.floorPlanImage = 'javascript:alert(1)';
    upper.floorPlanImageRef = 'sha256-nope';
    upper.floorPlanOpacity = 7;
    upper.floorPlanFitMode = 'zoom';
    upper.floorPlanMode = 'hologram';
    upper.floorPlanTransform = { scale: Number.NaN, offsetX: 0, offsetZ: 0 };
    const parsed = parseStoredLayout(house);
    expect(parsed).not.toBeNull();
    const floor = parsed!.floors[1]!;
    expect(floor.floorPlanImage).toBeUndefined();
    expect(floor.floorPlanImageRef).toBeUndefined();
    expect(floor.floorPlanOpacity).toBe(1);
    expect(floor.floorPlanFitMode).toBeUndefined();
    expect(floor.floorPlanMode).toBeUndefined();
    expect(floor.floorPlanTransform).toBeUndefined();
    expect(parsed!.floorPlanImage).toBe(GROUND);
  });

  it('plan fields on floors[0] itself are dropped: the ground floor’s plan is the house’s', () => {
    const house = makeLayout({ floors: [makeFloor({ floorPlanImage: UPPER, floorPlanOpacity: 0.2 }), makeFloor({ id: 'first', name: 'First' })] });
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(house)));
    expect(parsed?.floors[0]?.floorPlanImage).toBeUndefined();
    expect(parsed?.floors[0]?.floorPlanOpacity).toBeUndefined();
    expect(parsed?.floorPlanImage).toBeUndefined();
  });
});

describe('storey plans leave share links and received houses (#936)', () => {
  it('a share link carries no storey’s image, ref, calibration or mode', async () => {
    const house = withStoreyPlan(twoStoreyHouse(), 1, (plan) => ({ ...plan, floorPlanImageRef: `sha256-${'b'.repeat(64)}` }));
    const { url, strippedFloorPlan } = await encodeShareUrl(house, 'https://example.test/');
    expect(strippedFloorPlan).toBe(true);
    const decoded = await decodeShareUrl(new URL(url).hash);
    expect(decoded).not.toBeNull();
    const text = JSON.stringify(decoded);
    expect(text).not.toContain('data:image');
    expect(text).not.toContain('floorPlanImageRef');
    expect(text).not.toContain('floorPlanTransform');
    expect(text).not.toContain('floorPlanMode');
    // The opacity and fit stay, as for the ground floor.
    expect(decoded!.floors[1]?.floorPlanOpacity).toBe(0.7);
  });

  it('says the plan was left out when only an upper storey has one', async () => {
    const house = makeLayout({ floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImage: UPPER })] });
    expect((await encodeShareUrl(house, 'https://example.test/')).strippedFloorPlan).toBe(true);
    expect((await encodeShareUrl(makeLayout(), 'https://example.test/')).strippedFloorPlan).toBe(false);
  });

  it('a received house is stored without any storey’s image', () => {
    const storage = new MemoryStorage();
    expect(addReceivedLayout(twoStoreyHouse(), { storage, now: () => 1 })).not.toBeNull();
    expect(storage.everything()).not.toContain('data:image');
    expect(listReceivedLayouts({ storage })).toHaveLength(1);
  });

  it('strip helpers copy on write', () => {
    const bare = makeLayout();
    expect(withoutPlanImages(bare)).toBe(bare);
    expect(withoutSharedPlans(bare)).toBe(bare);
    const house = twoStoreyHouse();
    expect(heldPlanImages(withoutPlanImages(house))).toEqual([]);
    expect(house.floors[1]?.floorPlanImage).toBe(UPPER);
  });
});

describe('storey plans in the image store (#936)', () => {
  let records: Map<string, string>;
  beforeEach(() => {
    records = new Map();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    setPersistenceManagerForTests(PERSISTENT);
  });
  afterEach(() => resetPlanImageStoreForTests());

  it('a save names every confirmed storey image by ref, and a load brings each back to its own storey', async () => {
    const house = twoStoreyHouse();
    // Nothing stored yet: every image stays inline.
    expect(compactPlanImage(house)).toBe(house);
    const groundRef = await storePlanImage(GROUND);
    const upperRef = await storePlanImage(UPPER);
    expect(groundRef).not.toBe(upperRef);
    const compact = compactPlanImage(house);
    expect(JSON.stringify(compact)).not.toContain('data:image');
    expect(compact.floorPlanImageRef).toBe(groundRef);
    expect(compact.floors[1]?.floorPlanImageRef).toBe(upperRef);
    // Its calibration and mode stay beside the ref.
    expect(compact.floors[1]?.floorPlanTransform).toEqual(TRANSFORM);
    expect(anyPlanImagePending(compact)).toBe(true);

    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    const loaded = await resolvePlanImage(parseStoredLayout(JSON.parse(JSON.stringify(compact)))!);
    expect(loaded.floorPlanImage).toBe(GROUND);
    expect(loaded.floors[1]?.floorPlanImage).toBe(UPPER);
    expect(loaded).toEqual(house);
  });

  it('a storey whose image is gone keeps its ref; the others load', async () => {
    const upperRef = (await hashPlanImage(UPPER))!;
    await storePlanImage(GROUND);
    const groundRef = (await hashPlanImage(GROUND))!;
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    const named = makeLayout({
      floorPlanImageRef: groundRef,
      floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImageRef: upperRef })],
    });
    const loaded = await resolvePlanImage(named);
    expect(loaded.floorPlanImage).toBe(GROUND);
    expect(loaded.floors[1]?.floorPlanImage).toBeUndefined();
    expect(loaded.floors[1]?.floorPlanImageRef).toBe(upperRef);
    expect(pendingPlanImageRef(loaded)).toBe(upperRef);
  });

  it('the autosave writes refs for both storeys, and the stored house compacts in place', async () => {
    const storage = new MemoryStorage();
    const house = twoStoreyHouse();
    expect(saveLayout(house, storage, null).ok).toBe(true);
    expect(storage.everything()).toContain(UPPER);
    await storePlanImage(GROUND);
    await storePlanImage(UPPER);
    // The save written before the images were confirmed compacts in place.
    expect(compactStoredHouse(storage, null)).not.toBeNull();
    expect(storage.everything()).not.toContain('data:image');
    expect(saveLayout(house, storage, null).ok).toBe(true);
    expect(storage.everything()).not.toContain('data:image');
    const stored = parseStoredLayout(JSON.parse(storage.getItem(STORAGE_KEY)!));
    expect(stored).not.toBeNull();
    expect(await resolvePlanImage(stored!)).toEqual(house);
  });

  it('a file that must stand alone gets every storey’s image back', async () => {
    const groundRef = (await storePlanImage(GROUND))!;
    const upperRef = (await storePlanImage(UPPER))!;
    const library = [{ id: 'a', layout: compactPlanImage(twoStoreyHouse()) }];
    expect(JSON.stringify(library)).toContain(upperRef);
    expect(JSON.stringify(library)).toContain(groundRef);
    const inlined = await inlinePlanImageRefs(library);
    const text = JSON.stringify(inlined);
    expect(text).not.toContain('floorPlanImageRef');
    expect(text).toContain(UPPER);
    expect(text).toContain(GROUND);
  });
});

describe('storey plans in backups (#936)', () => {
  let records: Map<string, string>;
  beforeEach(() => {
    records = new Map();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    setPersistenceManagerForTests(PERSISTENT);
  });
  afterEach(() => resetPlanImageStoreForTests());

  it('a backup holds every storey’s image of the house, the library and recovered copies', async () => {
    await storePlanImage(GROUND);
    await storePlanImage(UPPER);
    await storePlanImage(THIRD);
    const compact = compactPlanImage(twoStoreyHouse());
    const third = compactPlanImage(makeLayout({ floors: [makeFloor(), makeFloor({ id: 'up', name: 'Up', floorPlanImage: THIRD })] }));
    const bundle: BackupBundle = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: 1,
      main: compact,
      library: [{ name: 'Lib', savedAt: 1, layout: third }],
      restorePoints: [],
      keptVersions: [],
      recoveryCopies: [{ savedAt: 1, raw: JSON.stringify(compact) }],
      received: [],
      customSets: [],
      settings: {},
    };
    expect(backupNamesPlanImages(bundle)).toBe(true);
    // A fresh session: the images come from the store, not from memory.
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    const whole = await inlineBackupPlanImages(bundle);
    expect(backupNamesPlanImages(whole)).toBe(false);
    const text = JSON.stringify(whole);
    for (const image of [GROUND, UPPER, THIRD]) expect(text).toContain(image);
    expect(parseStoredLayout(whole.main)).toEqual(twoStoreyHouse());
  });

  it('a storey image the store lost leaves the backup partial, so it isn’t counted', async () => {
    const upperRef = (await storePlanImage(UPPER))!;
    const compact = compactPlanImage(makeLayout({ floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImage: UPPER })] }));
    records.delete(upperRef);
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    const bundle: BackupBundle = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: 1,
      main: compact,
      library: [],
      restorePoints: [],
      keptVersions: [],
      recoveryCopies: [],
      received: [],
      customSets: [],
      settings: {},
    };
    expect(backupNamesPlanImages(await inlineBackupPlanImages(bundle))).toBe(true);
  });
});

describe('storey plans in restore points (#936)', () => {
  let records: Map<string, string>;
  let storage: MemoryStorage;
  beforeEach(() => {
    records = new Map();
    storage = new MemoryStorage();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    setPersistenceManagerForTests(PERSISTENT);
  });
  afterEach(() => resetPlanImageStoreForTests());

  it('a restore point and a kept version carry only refs, never an image', async () => {
    const upperRef = await storePlanImage(UPPER);
    const groundRef = await storePlanImage(GROUND);
    const house = twoStoreyHouse();
    expect(recordSnapshot(house, { storage, now: () => 1000 })).toBe(true);
    expect(keepLayout(house, { storage, now: () => 2000 }).ok).toBe(true);
    for (const key of [VERSION_HISTORY_STORAGE_KEY, VERSION_KEPT_STORAGE_KEY]) {
      const text = storage.getItem(key) ?? '';
      expect(text).not.toContain('data:image');
      // The layout names no image; the header does, by ref.
      expect(text).not.toContain('floorPlanImageRef');
      expect(text).toContain(upperRef!);
      expect(text).toContain(groundRef!);
    }
    const [summary] = listSnapshots({ storage });
    expect(summary?.hadFloorPlan).toBe(true);
    expect(summary?.storeyPlans.first?.ref).toBe(upperRef);
    expect(listKeptVersions({ storage })[0]?.storeyPlans.first?.ref).toBe(upperRef);
    // The house on screen is the point's house.
    expect(snapshotIsLayout(summary!.id, house, { storage })).toBe(true);
  });

  it('a restore brings back every storey’s image from the store', async () => {
    await storePlanImage(UPPER);
    await storePlanImage(GROUND);
    const house = twoStoreyHouse();
    recordSnapshot(house, { storage, now: () => 1000 });
    const [summary] = listSnapshots({ storage });
    const snapshot = getSnapshot(summary!.id, { storage })!;
    expect(heldPlanImages(snapshot)).toEqual([]);
    // A fresh session, another house on screen.
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    const restored = await withSnapshotPlans(snapshot, summary!, makeLayout());
    expect(restored).toEqual(house);
  });

  it('without the store, a restore takes each image from the house on screen when it is the very same image', async () => {
    setPlanImageBackendForTests(null);
    const house = twoStoreyHouse();
    recordSnapshot(house, { storage, now: () => 1000 });
    const [summary] = listSnapshots({ storage });
    expect(summary?.storeyPlans.first?.print).toBeTruthy();
    expect(summary?.storeyPlans.first?.ref).toBeUndefined();
    const snapshot = getSnapshot(summary!.id, { storage })!;
    expect(await withSnapshotPlans(snapshot, summary!, house)).toEqual(house);
    // Another image on screen is not put back.
    const other = withStoreyPlan(house, 1, (plan) => ({ ...plan, floorPlanImage: THIRD }));
    const restored = await withSnapshotPlans(snapshot, summary!, other);
    expect(restored.floors[1]?.floorPlanImage).toBeUndefined();
    expect(restored.floorPlanImage).toBe(GROUND);
  });

  it('a ref whose image is gone for good is dropped, unless the house on screen names it too', async () => {
    const upperRef = (await storePlanImage(UPPER))!;
    const house = twoStoreyHouse();
    recordSnapshot(house, { storage, now: () => 1000 });
    const [summary] = listSnapshots({ storage });
    const snapshot = getSnapshot(summary!.id, { storage })!;
    records.delete(upperRef);
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    const restored = await withSnapshotPlans(snapshot, summary!, makeLayout());
    expect(restored.floors[1]?.floorPlanImageRef).toBeUndefined();
    const naming = makeLayout({ floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImageRef: upperRef })] });
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    expect((await withSnapshotPlans(snapshot, summary!, naming)).floors[1]?.floorPlanImageRef).toBe(upperRef);
  });
});

describe('plansFollowFloors (#936)', () => {
  it('leaves the house alone when the ground floor stays', () => {
    const house = twoStoreyHouse();
    const after = { ...house, floors: [...house.floors] };
    expect(plansFollowFloors(house, after)).toBe(after);
  });
});
