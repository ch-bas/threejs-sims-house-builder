import { describe, expect, it } from 'vitest';
import { budgetSpent, isHardBudgetOn } from '../budget';
import { challengeLayout, CHALLENGES } from '../challenges';
import { FURNITURE_CATALOG } from '../constants';
import { isInsideBuilding } from '../footprint';
import { parseStoredLayout } from '../schema';
import { decodeShareUrl, encodeShareUrl } from '../share';
import {
  BASIC_TYPES,
  budgetCeiling,
  commissionBrief,
  commissionFromRef,
  commissionLayout,
  commissionRef,
  commissionTermsBroken,
  dailySeed,
  feeFor,
  generateCommission,
  houseCommission,
  isUntouchedCommissionLot,
  levelSpec,
  offersFor,
  repairBrief,
  repairCommission,
} from './commissions';
import { CAREER_LEVELS } from './levels';
import { FIRST_NAME_KEYS } from './names';
import {
  BASINS,
  COOKERS,
  DESK_SEATS,
  DESKS,
  FRIDGES,
  GARDEN_SEATS,
  MUSIC,
  READING_LAMPS,
  READING_SEATS,
  seatCount,
  deskCount,
  SHELVES,
  TABLES,
  thriftLimit,
  TOILETS,
  windowCount,
  WISH_IDS,
  checkWishes,
} from './wishes';
import type { CatalogItem, FurnitureItem, RoomLayout } from '../types';
import type { Commission } from './types';

const LEVELS = CAREER_LEVELS.map((row) => row.level);
const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 13);

describe('generateCommission (#1022)', () => {
  it('is deterministic: the same seed and level give the same commission', () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS.slice(0, 40)) expect(generateCommission(seed, level)).toEqual(generateCommission(seed, level));
    }
    expect(commissionFromRef(commissionRef(generateCommission(42, 3), 5))).toEqual(generateCommission(42, 3));
  });

  it('folds odd seeds and levels into the range it reads', () => {
    expect(generateCommission(42.7, 2)).toEqual(generateCommission(42, 2));
    expect(generateCommission(Number.NaN, 2)).toEqual(generateCommission(0, 2));
    expect(generateCommission(-1, 2).seed).toBe(0xffffffff);
    expect(generateCommission(5, 0).level).toBe(1);
    expect(generateCommission(5, 99).wishes.length).toBe(levelSpec(99).wishes);
  });

  it('varies: households, names, lots and wishes differ from seed to seed', () => {
    for (const level of LEVELS) {
      const all = SEEDS.map((seed) => generateCommission(seed, level));
      const spec = levelSpec(level);
      expect(new Set(all.map((c) => c.householdKey)).size, `level ${level}`).toBeGreaterThanOrEqual(3);
      expect(new Set(all.map((c) => c.residents[0]!.nameKey)).size).toBeGreaterThanOrEqual(15);
      expect(new Set(all.map((c) => [...c.wishes].sort().join())).size).toBeGreaterThanOrEqual(level === 1 ? 10 : 25);
      expect(new Set(all.map((c) => c.lot.kind))).toEqual(new Set(spec.lots));
      expect(new Set(all.map((c) => c.budget)).size).toBeGreaterThanOrEqual(5);
      // One seed at two levels gives two clients.
      if (level > 1) expect(all.filter((c, i) => c.residents[0]!.nameKey === generateCommission(SEEDS[i]!, level - 1).residents[0]!.nameKey).length).toBeLessThan(all.length / 2);
    }
    const offers = offersFor(2, 17);
    expect(offers).toHaveLength(3);
    expect(new Set(offers.map((c) => c.id)).size).toBe(3);
    expect(offersFor(2, 17)).toEqual(offers);
  });

  it('keeps every commission within its level and sensible', () => {
    // Problems collected and compared once: a few thousand expects would be slow.
    const problems: string[] = [];
    const want = (ok: boolean, what: string, c: Commission) => {
      if (!ok) problems.push(`${c.id}: ${what}`);
    };
    for (const level of LEVELS) {
      const spec = levelSpec(level);
      for (const seed of SEEDS) {
        const c = generateCommission(seed, level);
        want(c.id === `c-${seed}-${level}`, 'id', c);
        want(c.residents.length >= 2 && c.residents.length <= 5, 'household size', c);
        want(new Set(c.residents.map((r) => r.nameKey)).size === c.residents.length, 'names repeat', c);
        for (const r of c.residents) {
          want(FIRST_NAME_KEYS.includes(r.nameKey as (typeof FIRST_NAME_KEYS)[number]), 'name key', c);
          want(r.traits.length > 0, 'no trait', c);
          want(r.traits.includes('child') === r.age < 18, 'child age', c);
        }
        want(spec.lots.includes(c.lot.kind), 'lot kind', c);
        want(c.lot.floors <= spec.maxFloors, 'storeys', c);
        // Floor enough for the household.
        want(c.lot.width * c.lot.depth * c.lot.floors >= 24 + 14 * c.residents.length, 'floor area', c);
        want(c.wishes.length === Math.min(5, spec.wishes), 'wish count', c);
        want(new Set(c.wishes).size === c.wishes.length, 'wishes repeat', c);
        want(c.wishes.every((wish) => WISH_IDS.includes(wish)), 'wish id', c);
        if (c.wishes.includes('noStairsNeeded') || c.wishes.includes('bathroomEveryFloor')) want(c.lot.floors > 1, 'storey wish on one storey', c);
        if (c.wishes.includes('kidsShareBedroom')) want(c.residents.filter((r) => r.traits.includes('child')).length >= 2, 'kids', c);
        if (c.wishes.includes('musicCorner')) want(spec.catalogueTier >= 2, 'music tier', c);
        want(c.budget % 500 === 0 && c.fee > 0, 'money', c);
      }
    }
    expect(problems).toEqual([]);
  }, 30_000);

  it('asks for the storeys a level opens: a third from level 4, a fourth from level 5 (#1134)', () => {
    const most = (level: number) => Math.max(...SEEDS.map((seed) => generateCommission(seed, level).lot.floors));
    const share = (level: number, floors: number) => SEEDS.filter((seed) => generateCommission(seed, level).lot.floors >= floors).length / SEEDS.length;
    expect(most(1)).toBe(1);
    expect(most(2)).toBe(2);
    expect(most(3)).toBe(2);
    expect(most(4)).toBe(3);
    expect(most(5)).toBe(4);
    // A real share of the briefs, not a rare one.
    expect(share(4, 3)).toBeGreaterThan(0.15);
    expect(share(5, 3)).toBeGreaterThan(0.15);
    expect(share(5, 4)).toBeGreaterThan(0.05);
  });

  it('rolls the tall house on its own stream: a brief that stays low draws as it did before (#1134 review)', () => {
    // Pinned from the generator before the tall roll existed (v2.3.0).
    const pins: readonly (readonly [number, number, string, string])[] = [
      [11, 4, 'hana,jonas', 'musicCorner,brightRooms,gardenSeat,underBudget'],
      [33, 4, 'jonas,ben', 'tableSeatsEveryone,gardenSeat,underBudget,bedroomAwayFromLiving'],
      [22, 5, 'ben,felix', 'musicCorner,kitchenWithWorktop,noStairsNeeded,bedroomAwayFromLiving,bathroomEveryFloor'],
    ];
    for (const [seed, level, names, wishes] of pins) {
      const c = generateCommission(seed, level);
      expect(c.lot.floors).toBeLessThanOrEqual(2);
      expect([c.residents.map((r) => r.nameKey).join(','), c.wishes.join(',')]).toEqual([names, wishes]);
    }
  });

  it('gives the daily brief and the quick job their own ids', () => {
    const daily = generateCommission(20261129, 2, { daily: '2026-11-29' });
    expect(daily.id).toBe('daily-2026-11-29');
    expect(daily.daily).toBe('2026-11-29');
    expect(daily.residents).toEqual(generateCommission(20261129, 2).residents);
    const quick = generateCommission(1, 1, { quick: true });
    expect(quick).toMatchObject({ id: 'quick', quick: true, level: 1, lot: { width: 6, depth: 5, floors: 1 } });
    expect({ ...generateCommission(999, 4, { quick: true }), seed: 1 }).toEqual(quick);
    expect(commissionFromRef(commissionRef(quick, 0))).toEqual(quick);
    expect(commissionFromRef(commissionRef(daily, 0))).toEqual(daily);
  });
});

// --- Winnable inside the funds ----------------------------------------------

/** The cheapest catalogue entry of `types`, a tier-1 basic one when any qualifies (as a level-1 player can buy). */
function cheapest(types: readonly string[]): CatalogItem {
  const basic = types.filter((type) => BASIC_TYPES.includes(type));
  const pool = (FURNITURE_CATALOG as readonly CatalogItem[]).filter((entry) => (basic.length > 0 ? basic : types).includes(entry.type));
  const best = [...pool].sort((a, b) => a.price - b.price)[0];
  if (!best) throw new Error(`no catalogue entry for ${types.join()}`);
  return best;
}

let serial = 0;
function buy(types: readonly string[], x: number, z: number): FurnitureItem {
  const { variants: _variants, ...entry } = cheapest(types);
  serial += 1;
  return { ...entry, id: `buy-${serial}`, position: { x, z }, rotation: 0 };
}

/**
 * A house that meets every wish, furnished from the cheapest catalogue
 * items and laid out by hand: a kitchen row at the front left, the
 * bathroom at the front right, the table in the middle, the sofa at the
 * front, beds side by side at the back.
 */
function cheapestWinningHouse(c: Commission): RoomLayout {
  const layout = commissionLayout(c, 0);
  const hw = c.lot.width / 2;
  const hd = c.lot.depth / 2;
  const ground: FurnitureItem[] = [];
  const wishes = new Set(c.wishes);
  // Kitchen: cooker, fridge, counter and sink; a cook gets a second counter.
  ground.push(buy(COOKERS, -hw + 0.5, -hd + 0.5), buy(FRIDGES, -hw + 1.3, -hd + 0.5), buy(['counter'], -hw + 2.3, -hd + 0.5), buy(['kitchen-sink'], -hw + 3.3, -hd + 0.5));
  if (wishes.has('kitchenWithWorktop')) ground.push(buy(['counter'], -hw + 0.5, -hd + 1.5));
  // Bathroom.
  ground.push(buy(TOILETS, hw - 0.4, -hd + 0.5), buy(BASINS, hw - 1.2, -hd + 0.5), buy(['shower', 'bathtub'], hw - 0.5, -hd + 1.5));
  // Table and a seat for each, two more for a host.
  ground.push(buy(TABLES, 0, 0));
  for (let i = 0; i < seatCount(c); i++) ground.push(buy(['chair', 'dining-chair'], -0.6 + (i % 4) * 0.4, i < 4 ? 0.6 : -0.6));
  // Living: a sofa and a lamp, at the front.
  ground.push(buy(['sofa', 'loveseat', 'corner-sofa'], -hw + 1, -hd + 1.5), buy(['lamp', 'floor-lamp'], -hw + 0.3, -hd + 2));
  // Beds at the back, side by side: a couple shares a double, everyone else
  // and every child gets a single (the children's in one room: no walls here).
  const children = c.residents.filter((r) => r.traits.includes('child')).length;
  const doubles = ['couple', 'family', 'grandparents', 'threeGenerations'].includes(c.householdKey) && c.residents.length - children >= 2 ? 1 : 0;
  const beds = [...Array<string[]>(doubles).fill(['bed']), ...Array<string[]>(c.residents.length - 2 * doubles).fill(['single-bed'])];
  beds.forEach((types, i) => ground.push(buy(types, hw - 0.8 - (i % 3) * 1.1, hd - 1 - Math.floor(i / 3) * 0.3)));
  // A door and two windows.
  ground.push(buy(['door'], 0, -hd), buy(['window'], -1, hd), buy(['window'], 1, hd));
  if (wishes.has('homeOffice')) for (let i = 0; i < deskCount(c); i++) ground.push(buy(DESKS, -hw + 1 + i * 1.5, hd - 1.5), buy(DESK_SEATS, -hw + 1 + i * 1.5, hd - 0.9));
  if (wishes.has('gardenSeat')) ground.push(buy(GARDEN_SEATS, 0, hd + 2));
  if (wishes.has('readingCorner')) ground.push(buy(SHELVES, 1.5, -hd + 0.3), buy(READING_SEATS, 1.5, -hd + 1.2), buy(READING_LAMPS, 2.2, -hd + 1.2));
  if (wishes.has('musicCorner')) ground.push(buy(MUSIC, -1.5, -hd + 0.3));
  const floors = layout.floors.map((floor, index) => ({ ...floor, items: index === 0 ? ground : ([] as FurnitureItem[]) }));
  // Stairs up to each storey above.
  for (let i = 1; i < floors.length; i++) floors[i - 1]!.items.push(buy(['stairs'], 0, hd - 2));
  if (wishes.has('bathroomEveryFloor')) for (let i = 1; i < floors.length; i++) floors[i]!.items.push(buy(TOILETS, hw - 0.4, -hd + 0.5), buy(BASINS, hw - 1.2, -hd + 0.5));
  if (wishes.has('brightRooms')) {
    for (const floor of floors) {
      const have = floor.items.filter((it) => it.type === 'window').length;
      const furnished = floor.items.some((it) => it.category !== 'structure' && it.category !== 'outdoor');
      if (!furnished) continue;
      for (let i = have; i < windowCount(layout); i++) floor.items.push(buy(['window'], -hw + 0.5 + i * 0.9, -hd));
    }
  }
  return { ...layout, floors };
}

describe('funds (#1022)', () => {
  it('are enough to meet every wish with the cheapest items, at every level', () => {
    let tightest = Infinity;
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const c = generateCommission(seed, level);
        const house = cheapestWinningHouse(c);
        const unmet = checkWishes(house, c).filter((check) => !check.met);
        expect(unmet, `${c.id}: ${JSON.stringify(unmet)}`).toEqual([]);
        const spent = budgetSpent(house);
        expect(spent, c.id).toBeLessThanOrEqual(c.budget);
        expect(spent, c.id).toBeLessThanOrEqual(thriftLimit(c));
        expect(commissionTermsBroken(house, c)).toBeNull();
        tightest = Math.min(tightest, c.budget / spent);
      }
    }
    // Room to choose, not a blank cheque either.
    expect(tightest).toBeGreaterThan(1.2);
  }, 30_000);

  it('cover the quick job and the daily brief too', () => {
    for (const c of [generateCommission(0, 1, { quick: true }), generateCommission(20261129, 2, { daily: '2026-11-29' })]) {
      const house = cheapestWinningHouse(c);
      expect(checkWishes(house, c).every((check) => check.met), c.id).toBe(true);
      expect(budgetSpent(house)).toBeLessThanOrEqual(thriftLimit(c));
    }
  });

  it('puts the garden seat where the wish reads it: outside the walls', () => {
    const c = generateCommission(0, 1, { quick: true });
    const seat = cheapestWinningHouse(c).floors[0]!.items.find((it) => GARDEN_SEATS.includes(it.type))!;
    expect(isInsideBuilding(commissionLayout(c, 0), seat.position!.x, seat.position!.z)).toBe(false);
  });
});

// --- The house it starts from, and loading it ----------------------------------

describe('a stored brief (#1022)', () => {
  it('is what the house keeps: the generator can change without changing a saved client', () => {
    const c = generateCommission(4242, 3);
    const ref = commissionRef(c, 9);
    expect(ref.brief).toEqual(commissionBrief(c));
    // A ref whose seed would now generate someone else still reads back its own client.
    const elsewhere = { ...ref, seed: 1 };
    expect(commissionFromRef(elsewhere)).toMatchObject(commissionBrief(c));
    // Through JSON and the schema, unchanged.
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(commissionLayout(c, 9))));
    expect(loaded?.commission).toEqual(ref);
    expect(houseCommission(loaded!)).toEqual(c);
  });

  it('is generated once for a ref that has none', () => {
    const c = generateCommission(77, 2);
    const { brief: _brief, ...old } = commissionRef(c, 5);
    expect(repairCommission(old)?.brief).toEqual(commissionBrief(c));
  });

  it('is checked: kinds, sizes, money and wishes; a bad one is generated again', () => {
    const c = generateCommission(77, 2);
    const ref = commissionRef(c, 5);
    const brief = commissionBrief(c);
    expect(repairBrief(brief, 2)).toBe(brief);
    const unknownWish = repairBrief({ ...brief, wishes: [...brief.wishes, 'flyingCar', brief.wishes[0]] }, 2);
    expect(unknownWish?.wishes).toEqual(brief.wishes);
    const unknownTrait = repairBrief({ ...brief, residents: [{ ...brief.residents[0]!, traits: ['cook', 'juggler'] }, ...brief.residents.slice(1)] }, 2);
    expect(unknownTrait?.residents[0]?.traits).toEqual(['cook']);
    for (const bad of [
      { ...brief, householdKey: 'castle' },
      { ...brief, residents: [] },
      { ...brief, residents: Array.from({ length: 9 }, () => brief.residents[0]) },
      { ...brief, residents: [{ ...brief.residents[0]!, age: 300 }] },
      { ...brief, residents: [{ ...brief.residents[0]!, nameKey: '<script>' }] },
      { ...brief, lot: { ...brief.lot, kind: 'moon' } },
      { ...brief, lot: { ...brief.lot, width: 1e9 } },
      { ...brief, lot: { ...brief.lot, floors: 40 } },
      { ...brief, budget: -5 },
      { ...brief, budget: 1e12 },
      { ...brief, budget: 2 * budgetCeiling(2) + 500 },
      { ...brief, wishes: brief.wishes.slice(0, 1) },
      { ...brief, wishes: Array.from({ length: 50 }, () => 'gardenSeat') },
      'brief',
    ]) {
      expect(repairBrief(bad, 2), JSON.stringify(bad).slice(0, 80)).toBeUndefined();
      expect(repairCommission({ ...ref, brief: bad })?.brief).toEqual(brief);
    }
  });
});

describe('the money in a stored brief (#1022)', () => {
  it('never pays a fee the save names: it is worked out from the funds', () => {
    const c = generateCommission(3, 1);
    const crafted = { ...commissionRef(c, 1), brief: { ...commissionBrief(c), fee: 100_000_000 } };
    expect(repairCommission(JSON.parse(JSON.stringify(crafted)))?.brief?.fee).toBe(c.fee);
    const quick = generateCommission(0, 1, { quick: true });
    const craftedQuick = { ...commissionRef(quick, 1), brief: { ...commissionBrief(quick), fee: 9_999_999 } };
    expect(repairCommission(craftedQuick)?.brief?.fee).toBe(quick.fee);
    // Funds changed within the cap: the fee follows them.
    const richer = repairCommission({ ...commissionRef(c, 1), brief: { ...commissionBrief(c), budget: c.budget + 1000 } });
    expect(richer?.brief).toMatchObject({ budget: c.budget + 1000, fee: feeFor(c.budget + 1000, 1) });
  });

  it('caps the funds at twice what the level can generate, worked out from the rules', () => {
    for (const level of LEVELS) {
      const ceiling = budgetCeiling(level);
      for (const seed of SEEDS) expect(generateCommission(seed, level).budget).toBeLessThanOrEqual(ceiling);
      if (level > 1) expect(ceiling).toBeGreaterThanOrEqual(budgetCeiling(level - 1) / 1.6);
    }
    expect(generateCommission(0, 1, { quick: true }).budget).toBeLessThanOrEqual(budgetCeiling(1));
    // The crafted 1e8 with no wishes: generated again, not kept.
    const c = generateCommission(3, 1);
    const crafted = { ...commissionRef(c, 1), brief: { ...commissionBrief(c), fee: 100_000_000, budget: 100_000_000, wishes: [] } };
    expect(repairCommission(JSON.parse(JSON.stringify(crafted)))?.brief).toEqual(commissionBrief(c));
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify({ ...commissionLayout(c, 1), commission: crafted })));
    expect(loaded?.commission?.brief).toEqual(commissionBrief(c));
  });

  it("asks for at least the level's wishes, except on the quick job", () => {
    const c = generateCommission(31, 4);
    const few = { ...commissionRef(c, 1), brief: { ...commissionBrief(c), wishes: c.wishes.slice(0, 2) } };
    expect(repairCommission(few)?.brief?.wishes).toEqual(c.wishes);
    const quick = generateCommission(0, 1, { quick: true });
    const oneWish = { ...commissionRef(quick, 1), brief: { ...commissionBrief(quick), wishes: ['gardenSeat'] } };
    expect(repairCommission(oneWish)?.brief?.wishes).toEqual(['gardenSeat']);
  });

  it('gives a ref with no brief the same brief on every load, and keeps it once saved', () => {
    const legacy = { id: 'c-77-2', seed: 77, level: 2, startedAt: 5 };
    const first = repairCommission(JSON.parse(JSON.stringify(legacy)))!;
    const second = repairCommission(JSON.parse(JSON.stringify(legacy)))!;
    expect(second.brief).toEqual(first.brief);
    // Saved and loaded again, it reads back exactly as it is.
    const saved = JSON.parse(JSON.stringify(first)) as unknown;
    expect(repairCommission(saved)).toBe(saved);
    const house = { ...commissionLayout(generateCommission(77, 2), 5), commission: legacy };
    const a = parseStoredLayout(JSON.parse(JSON.stringify(house)));
    const b = parseStoredLayout(JSON.parse(JSON.stringify(house)));
    expect(a?.commission).toEqual(b?.commission);
    expect(parseStoredLayout(JSON.parse(JSON.stringify(a)))?.commission).toEqual(a?.commission);
  });
});

describe('commissionLayout and the schema (#1022)', () => {
  const c = generateCommission(1234, 3);

  it('starts an empty lot with the funds and the hard budget on', () => {
    const layout = commissionLayout(c, 1000);
    expect(layout).toMatchObject({ width: c.lot.width, height: c.lot.depth, budget: { writeOff: 0, amount: c.budget }, commission: commissionRef(c, 1000) });
    expect(layout.floors).toHaveLength(c.lot.floors);
    expect(layout.floors.every((floor) => floor.items.length === 0)).toBe(true);
    expect(layout.challenge).toBeUndefined();
    expect(isHardBudgetOn(layout)).toBe(true);
    expect(houseCommission(layout)).toEqual(c);
    expect(layout.name).toMatch(/^House for /);
  });

  it('gives each lot kind its street', () => {
    const kinds = new Map(SEEDS.map((seed) => generateCommission(seed, 5)).map((x) => [x.lot.kind, x]));
    expect(commissionLayout(kinds.get('narrow')!, 0).neighbours).toMatchObject({ west: true, east: true });
    // The end of a row: a neighbour east, nobody west, no row running on.
    expect(commissionLayout(kinds.get('corner')!, 0).neighbours).toEqual({ east: true, seed: expect.any(Number) as number });
    expect(commissionLayout(kinds.get('sloped')!, 0).terrain).toEqual({ frontY: 0, backY: -1.2 });
    expect(commissionLayout(kinds.get('starter')!, 0).neighbours).toBeUndefined();
  });

  it('loads through the schema as it was stored, and knows an untouched lot', () => {
    const layout = commissionLayout(c, 1000);
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(layout)));
    expect(loaded?.commission).toEqual(layout.commission);
    expect(loaded?.terrain).toEqual(layout.terrain);
    expect(loaded?.neighbours).toEqual(layout.neighbours);
    expect(isUntouchedCommissionLot({ ...loaded!, id: 'abc' })).toBe(true);
    expect(isUntouchedCommissionLot({ ...loaded!, budget: { writeOff: 0, amount: 1 } })).toBe(false);
    expect(isUntouchedCommissionLot(challengeLayout(CHALLENGES[0]!, 0))).toBe(false);
  });

  it('drops a commission it cannot regenerate, and repairs the rest', () => {
    const ref = commissionRef(c, 1000);
    expect(repairCommission(ref)).toBe(ref);
    for (const bad of [null, 'c-1-1', [], { ...ref, id: 'c-1-9' }, { ...ref, seed: -1 }, { ...ref, seed: 1.5 }, { ...ref, level: 0 }, { ...ref, level: 2.5 }, { ...ref, daily: 'today' }, { ...ref, quick: 'yes' }, { ...ref, id: 42 }]) {
      expect(repairCommission(bad), JSON.stringify(bad)).toBeUndefined();
    }
    expect(repairCommission({ ...ref, startedAt: -5 })).toEqual({ ...ref, startedAt: 0 });
    expect(repairCommission({ ...ref, extra: 1 })).toEqual(ref);
    // A quick job is level 1, whatever the ref says.
    expect(repairCommission({ id: 'quick', seed: 3, level: 4, quick: true, startedAt: 1 })).toMatchObject({ id: 'quick', seed: 3, level: 1, quick: true, startedAt: 1, brief: commissionBrief(generateCommission(3, 1, { quick: true })) });
    // A daily ref names a real date, with that date's seed.
    const seed = dailySeed('2026-11-29');
    expect(repairCommission({ id: 'daily-2026-11-29', seed, level: 2, daily: '2026-11-29', startedAt: 1 })?.brief).toEqual(commissionBrief(generateCommission(seed, 2, { daily: '2026-11-29' })));
    expect(repairCommission({ id: 'daily-2026-11-29', seed: 3, level: 2, daily: '2026-11-29', startedAt: 1 })).toBeUndefined();
    expect(repairCommission({ id: 'daily-2026-02-30', seed: dailySeed('2026-02-30'), level: 2, daily: '2026-02-30', startedAt: 1 })).toBeUndefined();
    expect(dailySeed('2026-11-29')).toBe(dailySeed('2026-11-29'));
    expect(dailySeed('2026-11-29')).not.toBe(dailySeed('2026-11-30'));
    // A level past the table plays as the top one.
    const top = CAREER_LEVELS.length;
    expect(repairCommission({ id: 'c-7-99', seed: 7, level: 99, startedAt: 1 })).toMatchObject({ id: `c-7-${top}`, level: top });
    expect(generateCommission(7, 99).level).toBe(top);

    const stored = { ...commissionLayout(c, 1000), commission: { ...ref, id: 'c-0-0' } };
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(stored)));
    expect(loaded).not.toBeNull();
    expect(loaded && 'commission' in loaded).toBe(false);
  });

  it('keeps a house to one of commission or challenge: the commission wins', () => {
    const both = { ...commissionLayout(c, 1000), challenge: { id: CHALLENGES[0]!.id, startedAt: 0 } };
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(both)));
    expect(loaded?.commission).toEqual(commissionRef(c, 1000));
    expect(loaded && 'challenge' in loaded).toBe(false);
  });

  it('leaves the commission out of a share link', async () => {
    const { url } = await encodeShareUrl(commissionLayout(c, 1000), 'https://example.test/');
    const decoded = await decodeShareUrl(url.slice(url.indexOf('#')));
    expect(decoded).not.toBeNull();
    expect(decoded && 'commission' in decoded).toBe(false);
    expect(decoded?.budget).toEqual({ writeOff: 0, amount: c.budget });
  });

  it('says when the house is outside the terms', () => {
    const layout = commissionLayout(c, 0);
    expect(commissionTermsBroken(layout, c)).toBeNull();
    expect(commissionTermsBroken({ ...layout, budget: { writeOff: 0, amount: c.budget, enabled: false } }, c)).toMatch(/\S/);
    expect(commissionTermsBroken({ ...layout, budget: { writeOff: 0, amount: c.budget + 1 } }, c)).toMatch(/\S/);
    expect(commissionTermsBroken({ ...layout, width: layout.width + 1 }, c)).toMatch(/\S/);
    // A storey of the brief's taken away.
    const tall = generateCommission(SEEDS.find((seed) => generateCommission(seed, 3).lot.floors > 1)!, 3);
    const tallHouse = commissionLayout(tall, 0);
    expect(commissionTermsBroken(tallHouse, tall)).toBeNull();
    expect(commissionTermsBroken({ ...tallHouse, floors: tallHouse.floors.slice(0, 1) }, tall)).toMatch(/storeys/);
  });
});

describe('offers never repeat a commission already handed over (#1022)', () => {
  it('skips a taken id and fills its slot from the next seed, keeping three distinct offers', () => {
    const plain = offersFor(2, 17);
    const taken = new Set([plain[0]!.id, plain[2]!.id]);
    const offers = offersFor(2, 17, (id) => taken.has(id));
    expect(offers).toHaveLength(3);
    expect(offers.some((c) => taken.has(c.id))).toBe(false);
    expect(new Set(offers.map((c) => c.id)).size).toBe(3);
    // The untaken one stays, and the next seeds' clients come in, in order.
    expect(offers[0]).toEqual(plain[1]);
    expect(offers.slice(1)).toEqual([generateCommission(17 * 3 + 3, 2), generateCommission(17 * 3 + 4, 2)]);
    // Deterministic, and nothing taken is the old three.
    expect(offersFor(2, 17, (id) => taken.has(id))).toEqual(offers);
    expect(offersFor(2, 17, () => false)).toEqual(plain);
  });

  it('gives up after a bounded number of seeds when everything is taken', () => {
    expect(offersFor(1, 5, () => true)).toEqual([]);
  });
});

describe('a daily brief played again is practice (#1027)', () => {
  const day = generateCommission(dailySeed('2026-11-29'), 2, { daily: '2026-11-29' });

  it('round-trips the flag through the ref, the house and a load', () => {
    const practice = { ...day, practice: true as const };
    const ref = commissionRef(practice, 5);
    expect(ref.practice).toBe(true);
    expect(commissionFromRef(ref)).toEqual(practice);
    const house = commissionLayout(practice, 5);
    expect(isUntouchedCommissionLot(house)).toBe(true);
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(house)));
    expect(loaded?.commission).toEqual(ref);
    expect(repairCommission(ref)).toBe(ref);
  });

  it('keeps the flag on daily refs only, and only as true', () => {
    const plain = commissionRef(generateCommission(77, 2), 5);
    expect(repairCommission({ ...plain, practice: true })).toEqual(plain);
    const daily = commissionRef(day, 5);
    expect(repairCommission({ ...daily, practice: 'yes' })).toEqual(daily);
    expect(repairCommission({ ...daily, practice: true })?.practice).toBe(true);
    // Not on a paid ref unless asked.
    expect(commissionRef(day, 5).practice).toBeUndefined();
  });

  it('a share link drops the commission, practice or not', async () => {
    const { url } = await encodeShareUrl(commissionLayout({ ...day, practice: true }, 5), 'https://example.test/');
    const decoded = await decodeShareUrl(url.slice(url.indexOf('#')));
    expect(decoded).not.toBeNull();
    expect(decoded && 'commission' in decoded).toBe(false);
  });
});
