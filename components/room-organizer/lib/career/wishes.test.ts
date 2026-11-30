import { describe, expect, it } from 'vitest';
import { generateCommission } from './commissions';
import { BED_AWAY_DISTANCE, checkWish, checkWishes, thriftLimit, wishForLine, wishLabel, wishOwner, wishReason, wishResults, WISH_IDS, WORKTOP_LENGTH } from './wishes';
import type { FloorLayout, FurnitureItem, RoomLayout } from '../types';
import type { Commission, Resident, WishId } from './types';

let next = 0;
function item(type: string, x: number, z: number, fields: Partial<FurnitureItem> = {}): FurnitureItem {
  next += 1;
  return { id: `${type}-${next}`, type, name: type, width: 1, depth: 1, height: 1, color: '#fff', icon: '', price: 100, category: 'tables', position: { x, z }, rotation: 0, ...fields };
}

function floor(items: FurnitureItem[], id = 'ground'): FloorLayout {
  return { id, name: id, floorColor: '#ccc', items };
}

function house(floors: FurnitureItem[][], fields: Partial<RoomLayout> = {}): RoomLayout {
  return { name: 'Test', width: 10, height: 8, floors: floors.map((items, i) => floor(items, `f${i}`)), ...fields };
}

function resident(id: string, traits: Resident['traits'], age = 40): Resident {
  return { id, nameKey: 'ada', age, traits };
}

function commission(fields: Partial<Commission> = {}): Commission {
  return {
    id: 'c-1-1',
    seed: 1,
    level: 1,
    householdKey: 'couple',
    residents: [resident('r0', ['cook']), resident('r1', ['worksFromHome'])],
    lot: { kind: 'starter', width: 10, depth: 8, floors: 1 },
    budget: 10_000,
    fee: 1_000,
    wishes: [],
    ...fields,
  };
}

const C = commission();
const check = (id: WishId, layout: RoomLayout, c: Commission = C) => checkWish(id, layout, c);

describe('wishes (#1022)', () => {
  it('kitchenWithWorktop: worktop by a cooker, with a fridge on the storey', () => {
    const cooker = item('stove', 0, 0);
    const fridge = item('fridge', 1, 0);
    const counters = [item('counter', -1, 0, { width: 1.2 }), item('kitchen-sink', 2, 0, { width: 0.9 })];
    expect(check('kitchenWithWorktop', house([[cooker, fridge, ...counters]]))).toMatchObject({ met: false, have: 2.1, need: WORKTOP_LENGTH });
    const more = [...counters, item('counter', -2.2, 0, { width: 1.2 })];
    expect(check('kitchenWithWorktop', house([[cooker, fridge, ...more]])).met).toBe(true);
    // Too far from the cooker, or no fridge: no kitchen.
    expect(check('kitchenWithWorktop', house([[cooker, fridge, ...counters, item('counter', 4.5, 3, { width: 1.2 })]])).met).toBe(false);
    expect(check('kitchenWithWorktop', house([[cooker, ...more]])).met).toBe(false);
    // A kitchen in the garden is no kitchen: the house is 10 × 8.
    const out = (it: FurnitureItem) => ({ ...it, position: { x: it.position!.x + 9, z: it.position!.z } });
    expect(check('kitchenWithWorktop', house([[fridge, ...[cooker, ...more].map(out)]])).met).toBe(false);
    expect(check('kitchenWithWorktop', house([[out(fridge), cooker, ...more]])).met).toBe(false);
  });

  it('homeOffice: one desk with a chair per home worker, each chair serving one desk', () => {
    const desk = item('desk', 0, 0);
    expect(check('homeOffice', house([[desk]])).met).toBe(false);
    expect(check('homeOffice', house([[desk, item('office-chair', 0, 0.8)]])).met).toBe(true);
    expect(check('homeOffice', house([[desk, item('chair', 2, 2)]])).met).toBe(false);
    const two = commission({ residents: [resident('r0', ['worksFromHome']), resident('r1', ['worksFromHome'])] });
    const desks = [item('desk', 0, 0), item('desk', 1, 0)];
    // One chair between two desks serves only one.
    expect(check('homeOffice', house([[...desks, item('chair', 0.5, 0.6)]]), two)).toMatchObject({ met: false, have: 1, need: 2 });
    expect(check('homeOffice', house([[...desks, item('chair', 0, 0.6), item('chair', 1, 0.6)]]), two).met).toBe(true);
  });

  it('noStairsNeeded: bed, toilet, basin, fridge and cooker all on the ground floor', () => {
    const all = ['bed', 'toilet', 'bathroom-sink', 'fridge', 'stove'].map((type, i) => item(type, i, 0));
    expect(check('noStairsNeeded', house([all, []])).met).toBe(true);
    const upstairsBed = house([all.filter((it) => it.type !== 'bed'), [item('bed', 0, 0)]]);
    expect(check('noStairsNeeded', upstairsBed)).toMatchObject({ met: false, have: 4, need: 5 });
    // All of it in the garden counts for nothing.
    const garden = all.map((it, i) => ({ ...it, position: { x: 8, z: i } }));
    expect(check('noStairsNeeded', house([garden, []]))).toMatchObject({ met: false, have: 0 });
  });

  it("kidsShareBedroom: a bunk bed, or two children's beds close together in one room, indoors", () => {
    const kids = commission({ householdKey: 'family', residents: [resident('r0', []), resident('r1', ['child'], 6), resident('r2', ['child'], 8)] });
    const share = (layout: RoomLayout) => check('kidsShareBedroom', layout, kids).met;
    expect(share(house([[item('bunk-bed', 0, 0)]]))).toBe(true);
    expect(share(house([[item('single-bed', 0, 0), item('cot', 1.2, 0)]]))).toBe(true);
    // Open plan, beds in opposite corners: one room, but not a shared bedroom.
    expect(share(house([[item('single-bed', -4, -3), item('single-bed', 4, 3)]]))).toBe(false);
    // A wall between them makes two rooms, however close.
    const split = (items: FurnitureItem[]): RoomLayout => {
      const layout = house([items]);
      return { ...layout, floors: [{ ...layout.floors[0]!, interiorWalls: [{ id: 'w', x1: 0, z1: -4, x2: 0, z2: 4 }] }] };
    };
    expect(share(split([item('single-bed', -0.6, 0), item('single-bed', 0.6, 0)]))).toBe(false);
    expect(share(split([item('single-bed', -2, 0), item('single-bed', -3.5, 0)]))).toBe(true);
    // The parents' double bed is not a child's; nor does the garden count; nor two storeys.
    expect(share(house([[item('bed', -0.8, 0), item('single-bed', 0.8, 0)]]))).toBe(false);
    expect(share(house([[item('single-bed', 8, 0), item('single-bed', 8, 1.2)]]))).toBe(false);
    expect(share(house([[item('bunk-bed', 0, 7)]]))).toBe(false);
    expect(share(house([[item('single-bed', 0, 0)], [item('single-bed', 0, 0)]]))).toBe(false);
    // No child in the household: no children's room to share.
    expect(check('kidsShareBedroom', house([[item('bunk-bed', 0, 0)]]), C).met).toBe(false);
  });

  it('one chair serves one place: the desk or the table nearer to it, never both', () => {
    const desk = item('desk', 0, 0, { width: 1.2, depth: 0.6 });
    const table = item('dining-table', 0, 1.6, { width: 1.8, depth: 1 });
    const chair = item('chair', 0, 0.6);
    const host = commission({ residents: [resident('r0', ['worksFromHome'])] });
    const layout = house([[desk, table, chair]]);
    // The chair is 0.3 m off the desk and 0.5 m off the table: it is the desk's.
    expect(check('homeOffice', layout, host).met).toBe(true);
    expect(check('tableSeatsEveryone', layout, host)).toMatchObject({ met: false, have: 0 });
    const nearTable = house([[desk, table, item('chair', 0, 0.95)]]);
    expect(check('homeOffice', nearTable, host).met).toBe(false);
    expect(check('tableSeatsEveryone', nearTable, host).met).toBe(true);
  });

  it('tableSeatsEveryone: seats at one table for the household, two more for a dinner host', () => {
    const table = item('dining-table', 0, 0, { width: 1.8, depth: 1 });
    const chairs = [item('dining-chair', -0.5, 0.7), item('dining-chair', 0.5, 0.7)];
    expect(check('tableSeatsEveryone', house([[table, ...chairs]])).met).toBe(true);
    const host = commission({ residents: [resident('r0', ['hostsDinners']), resident('r1', [])] });
    expect(check('tableSeatsEveryone', house([[table, ...chairs]]), host)).toMatchObject({ met: false, have: 2, need: 4 });
    // A bench seats two; a chair across the room seats nobody at this table.
    expect(check('tableSeatsEveryone', house([[table, ...chairs, item('bench', 0, -0.7)]]), host).met).toBe(true);
    expect(check('tableSeatsEveryone', house([[table, ...chairs, item('chair', 4, 3), item('chair', 4, 2)]]), host).met).toBe(false);
  });

  it('gardenSeat: a garden seat outside the footprint, on the ground storey', () => {
    expect(check('gardenSeat', house([[item('garden-bench', 0, 6)]])).met).toBe(true);
    expect(check('gardenSeat', house([[item('garden-bench', 0, 0)]])).met).toBe(false);
    expect(check('gardenSeat', house([[], [item('garden-bench', 0, 6)]])).met).toBe(false);
    // In an L's notch is outside too.
    const l = house([[item('picnic-table', 4, 3)]], { cutout: { corner: 'se', width: 3, depth: 3 } });
    expect(check('gardenSeat', l).met).toBe(true);
  });

  it('bathroomEveryFloor: a toilet and a basin on each storey', () => {
    const bath = () => [item('toilet', 0, 0), item('bathroom-sink', 1, 0)];
    expect(check('bathroomEveryFloor', house([bath(), bath()])).met).toBe(true);
    expect(check('bathroomEveryFloor', house([bath(), [item('toilet', 0, 0)]]))).toMatchObject({ met: false, have: 1, need: 2 });
    const gardenLoo = [item('toilet', 0, 6), item('bathroom-sink', 1, 6)];
    expect(check('bathroomEveryFloor', house([gardenLoo, bath()]))).toMatchObject({ met: false, have: 1 });
  });

  it('bedroomAwayFromLiving: every bed far from the sofa and the TV', () => {
    const sofa = item('sofa', -4, -3);
    expect(check('bedroomAwayFromLiving', house([[sofa, item('bed', 3, 3)]])).met).toBe(true);
    expect(check('bedroomAwayFromLiving', house([[sofa, item('bed', 3, 3), item('bed', -3, -1)]]))).toMatchObject({ met: false, need: BED_AWAY_DISTANCE });
    // Upstairs is away; no bed is no bedroom.
    expect(check('bedroomAwayFromLiving', house([[sofa], [item('bed', -4, -3)]])).met).toBe(true);
    expect(check('bedroomAwayFromLiving', house([[sofa]])).met).toBe(false);
  });

  it('readingCorner: a shelf, a comfy seat and a lamp together', () => {
    const seat = item('armchair', 0, 0);
    expect(check('readingCorner', house([[seat, item('bookshelf', 1, 0), item('floor-lamp', 0, 1)]])).met).toBe(true);
    expect(check('readingCorner', house([[seat, item('bookshelf', 1, 0), item('floor-lamp', 4, 3)]])).met).toBe(false);
    expect(check('readingCorner', house([[item('chair', 0, 0), item('bookshelf', 1, 0), item('floor-lamp', 0, 1)]])).met).toBe(false);
  });

  it('musicCorner: a piano or a hi-fi anywhere', () => {
    expect(check('musicCorner', house([[], [item('upright-piano', 0, 0)]])).met).toBe(true);
    expect(check('musicCorner', house([[item('tv', 0, 0)]])).met).toBe(false);
  });

  it('brightRooms: enough windows on every furnished storey', () => {
    // 10 × 8 = 80 m²: five windows a storey.
    const windows = (n: number) => Array.from({ length: n }, (_, i) => item('window', i, -4, { category: 'structure' }));
    const sofa = item('sofa', 0, 0, { category: 'seating' });
    expect(check('brightRooms', house([[sofa, ...windows(5)]]))).toMatchObject({ met: true, need: 5 });
    expect(check('brightRooms', house([[sofa, ...windows(5)], [item('bed', 0, 0, { category: 'bedroom' }), ...windows(2)]]))).toMatchObject({ met: false, have: 2 });
    // A storey with only stairs on it needs none.
    expect(check('brightRooms', house([[sofa, ...windows(5)], [item('stairs', 0, 0, { category: 'structure' })]])).met).toBe(true);
    expect(check('brightRooms', house([[]])).met).toBe(false);
  });

  it('underBudget: spend within the thrift share of the funds, with the hard budget on', () => {
    const c = commission({ budget: 1_000 });
    const on = { budget: { writeOff: 0, amount: 1_000 } };
    expect(thriftLimit(c)).toBe(850);
    expect(check('underBudget', house([[item('sofa', 0, 0, { price: 850 })]], on), c).met).toBe(true);
    expect(check('underBudget', house([[item('sofa', 0, 0, { price: 851 })]], on), c).met).toBe(false);
    // What selling back lost counts as spent, and still does with the budget switched off.
    expect(check('underBudget', house([[item('sofa', 0, 0, { price: 800 })]], { budget: { writeOff: 100, amount: 1_000 } }), c).met).toBe(false);
    const off = check('underBudget', house([[item('sofa', 0, 0, { price: 800 })]], { budget: { writeOff: 100, amount: 1_000, enabled: false } }), c);
    expect(off).toMatchObject({ met: false, have: 900 });
    // The hard budget off breaks the client's terms: no thrift, however little is spent.
    expect(check('underBudget', house([[]], { budget: { writeOff: 0, amount: 1_000, enabled: false } }), c).met).toBe(false);
    expect(check('underBudget', house([[]]), c).met).toBe(false);
  });

  it('is pure: the same house gives the same answer, and nothing is changed', () => {
    const layout = house([[item('stove', 0, 0), item('fridge', 1, 0)]]);
    const before = JSON.stringify(layout);
    const all = commission({ wishes: WISH_IDS });
    expect(checkWishes(layout, all)).toEqual(checkWishes(layout, all));
    expect(JSON.stringify(layout)).toBe(before);
    expect(wishResults(layout, all).map((r) => r.id)).toEqual(WISH_IDS);
  });

  it('says what each wish asks, why it is not met yet, and whose it is', () => {
    const layout = house([[item('vase', 0, 0, { price: 100_000, category: 'decor' })]]);
    const all = commission({ wishes: WISH_IDS, residents: [resident('r0', ['cook']), resident('r1', ['child'], 6)] });
    for (const id of WISH_IDS) {
      expect(wishLabel(id, all, layout, 'metric'), id).toMatch(/\S/);
      const result = checkWish(id, layout, all);
      expect(result.met, id).toBe(false);
      expect(wishReason(result, 'metric'), id).toMatch(/\S/);
      expect(wishReason(result, 'metric'), id).not.toMatch(/\{\w+\}|undefined|NaN/);
    }
    expect(wishReason({ id: 'gardenSeat', met: true, have: 1, need: 1 })).toBeNull();
    expect(wishLabel('kitchenWithWorktop', all, layout, 'metric')).toBe('A kitchen with 2.4 m of worktop by the cooker');
    expect(wishOwner(all, 'kitchenWithWorktop')?.id).toBe('r0');
    expect(wishOwner(all, 'underBudget')).toBeUndefined();
    expect(wishForLine(all, 'kitchenWithWorktop')).toBe('Ada: Loves cooking');
  });

  it("reads a generated commission's wishes without throwing", () => {
    for (let seed = 0; seed < 50; seed++) {
      const c = generateCommission(seed, 1 + (seed % 5));
      expect(checkWishes(house([[]]), c)).toHaveLength(c.wishes.length);
    }
  });
});
