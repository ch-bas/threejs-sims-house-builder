import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout, makeUnplacedItem } from './__testfixtures__/fixtures';
import { placeLabel, shoppingGroups, shoppingSheetBody, shoppingText, shoppingTotals } from './shopping-list';
import {
  MARK_GRACE_MS,
  MAX_NOTE_LENGTH,
  MAX_SHOPPING_HOUSES,
  SHOPPING_LIST_STORAGE_KEY,
  parseBackupShoppingLists,
  parseShoppingLists,
  readHouseMarks,
  restoreShoppingLists,
  settleMarks,
  shoppingListsForBackup,
  withMark,
  writeHouseMarks,
} from './shopping-marks';
import { ENTRANCE_DOOR_ID } from './street';
import type { VersionHistoryStore } from './version-history';

function memoryStorage(): VersionHistoryStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

const bed = makeItem({ id: 'bed', type: 'bed', name: 'Bed', price: 500, position: { x: -2, z: 0 } });
const lamp = makeItem({ id: 'lamp', type: 'lamp', name: 'Lamp', price: 40, position: { x: 2, z: 0 } });
const tree = makeItem({ id: 'tree', type: 'tree', name: 'Oak Tree', price: 250, position: { x: 0, z: 7 } });
const sofa = makeUnplacedItem({ id: 'sofa', type: 'sofa', name: 'Sofa', price: 900 });
const door = makeItem({ id: 'door', type: 'door', name: 'Door', price: 320, position: { x: 0, z: 0 }, rotation: Math.PI / 2 });

const house = makeLayout({
  id: 'house-1',
  floors: [
    makeFloor({
      items: [bed, lamp, tree, sofa, door, makeItem({ id: ENTRANCE_DOOR_ID, type: 'door', name: 'Door' })],
      interiorWalls: [{ id: 'w', x1: 0, z1: -4, x2: 0, z2: 4 }],
      zones: [{ id: 'z', name: 'Bedroom', color: '#fff', x: -3.8, z: -3.8, w: 3.6, d: 7.6 }],
    }),
  ],
});

describe('shoppingGroups (#1127)', () => {
  it('groups by zone, then detected room, the storey, the garden and what isn’t placed', () => {
    const groups = shoppingGroups(house, {});
    expect(groups.map((group) => group.place.kind)).toEqual(['zone', 'room', 'floor', 'garden', 'unplaced']);
    expect(groups.map((group) => group.entries.map((entry) => entry.item.id))).toEqual([['bed'], ['lamp'], ['door'], ['tree'], ['sofa']]);
    expect(placeLabel(groups[0]!.place, house)).toBe('Bedroom');
    expect(placeLabel(groups[1]!.place, house)).toBe('Room 2');
    expect(placeLabel(groups[4]!.place, house)).toBe('Not placed yet');
  });

  it('adds the ticks, totals what is bought and left, and writes text and a sheet', () => {
    const marks = withMark(withMark({}, 'bed', { bought: true }), 'lamp', { note: 'the brass one' });
    const groups = shoppingGroups(house, marks);
    expect(shoppingTotals(groups)).toEqual({ total: 2010, bought: 500, left: 1510 });
    const text = shoppingText(house, groups);
    expect(text).toContain('Shopping list: My Home');
    expect(text).toContain('Total $2,010. Bought $500, still to buy $1,510.');
    expect(text).toContain('Bedroom\n[x] Bed — $500');
    expect(text).toContain('[ ] Lamp — $40 — the brass one');
    const sheet = shoppingSheetBody({ ...house, name: '<b>' }, groups);
    expect(sheet.body).toContain('&lt;b&gt;');
    expect(sheet.body).toContain('☑');
  });
});

describe('marks', () => {
  it('keeps identity on a no-op and drops an empty mark', () => {
    const marks = withMark({}, 'bed', { bought: true });
    expect(withMark(marks, 'bed', { bought: true })).toBe(marks);
    expect(withMark(marks, 'bed', { bought: false })).toEqual({});
    expect(withMark({}, 'x', { note: 'a'.repeat(500) }).x?.note).toHaveLength(MAX_NOTE_LENGTH);
    const kept = { bed: { bought: true as const } };
    expect(settleMarks(kept, house, 5)).toBe(kept);
  });

  it('keeps a removed item’s mark a while, so an undo finds it', () => {
    const missed = settleMarks({ bed: { bought: true }, stool: { note: 'blue' } }, house, 100);
    expect(missed).toEqual({ bed: { bought: true }, stool: { note: 'blue', gone: 100 } });
    // Still missing later: the first stamp stands, and the mark is kept.
    expect(settleMarks(missed, house, 200)).toBe(missed);
    // Back in the house: the stamp goes.
    const back = { ...house, floors: [{ ...house.floors[0]!, items: [...house.floors[0]!.items, makeItem({ id: 'stool' })] }] };
    expect(settleMarks(missed, back, 300)).toEqual({ bed: { bought: true }, stool: { note: 'blue' } });
    // Gone for good: dropped.
    expect(settleMarks(missed, house, 100 + MARK_GRACE_MS + 1)).toEqual({ bed: { bought: true } });
  });

  it('goes into a backup and comes back add-only', () => {
    const from = memoryStorage();
    writeHouseMarks('a', { bed: { bought: true }, lamp: { note: 'brass' } }, { storage: from, now: 1 });
    const part = JSON.parse(JSON.stringify(shoppingListsForBackup(from))) as unknown;
    expect(shoppingListsForBackup(memoryStorage())).toBeNull();
    const parsed = parseBackupShoppingLists(part)!;
    const to = memoryStorage();
    writeHouseMarks('a', { bed: { note: 'mine' } }, { storage: to, now: 2 });
    expect(restoreShoppingLists(parsed, to)).toEqual({ added: 1, skipped: 0 });
    // What this browser had stays; only the missing mark is added.
    expect(readHouseMarks('a', to)).toEqual({ bed: { note: 'mine' }, lamp: { note: 'brass' } });
    expect(restoreShoppingLists(parsed, to)).toEqual({ added: 0, skipped: 0 });
    expect(parseBackupShoppingLists({ houses: { x: 'nope' } })).toBeNull();
  });

  it('stores each house apart from the layout, and reads back only valid marks', () => {
    const storage = memoryStorage();
    expect(writeHouseMarks('a', { bed: { bought: true } }, { storage, now: 1 })).toBe(true);
    expect(writeHouseMarks('b', { lamp: { note: 'x' } }, { storage, now: 2 })).toBe(true);
    expect(readHouseMarks('a', storage)).toEqual({ bed: { bought: true } });
    expect(readHouseMarks('b', storage)).toEqual({ lamp: { note: 'x' } });
    expect(readHouseMarks(undefined, storage)).toEqual({});
    writeHouseMarks('a', {}, { storage, now: 3 });
    expect(readHouseMarks('a', storage)).toEqual({});
    expect(Object.keys(JSON.parse(storage.data.get(SHOPPING_LIST_STORAGE_KEY)!).houses)).toEqual(['b']);

    expect(parseShoppingLists({ houses: { h: { at: 1, marks: { a: { bought: 'yes' }, b: { note: 7 }, c: { bought: true } } } } })).toEqual({
      h: { at: 1, marks: { c: { bought: true } } },
    });
    expect(parseShoppingLists('nope')).toEqual({});
  });

  it('keeps the most recently used houses past the cap', () => {
    const storage = memoryStorage();
    for (let i = 0; i < MAX_SHOPPING_HOUSES + 5; i++) writeHouseMarks(`h${i}`, { a: { bought: true } }, { storage, now: i });
    const houses = Object.keys(JSON.parse(storage.data.get(SHOPPING_LIST_STORAGE_KEY)!).houses);
    expect(houses).toHaveLength(MAX_SHOPPING_HOUSES);
    expect(houses).toContain(`h${MAX_SHOPPING_HOUSES + 4}`);
    expect(houses).not.toContain('h0');
  });
});
