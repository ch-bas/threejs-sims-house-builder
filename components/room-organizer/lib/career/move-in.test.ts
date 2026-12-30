import { describe, expect, it } from 'vitest';
import { fastestCpu, measureCpu } from '../__testfixtures__/cpu-time';
import { makeFloor, makeLayout } from '../__testfixtures__/fixtures';
import { ENTRANCE_DOOR_ID } from '../street';
import { big as bigHouse, door, familyCommission, familyHouse, gridHouse, item, resident, shed, spoilt, wall, without } from './__testfixtures__/houses';
import { payFor } from './career-store';
import { CRITIC_KINDS } from './critic';
import { DAY_FROM, DAY_KINDS, DAY_TO, runMoveIn, scoreOf, seededRandom, starsFor, type WishEvaluator } from './move-in';
import type { RoomLayout } from '../types';
import type { Commission, MoveInResult } from './types';

const family = familyCommission();
const goodDay = runMoveIn(familyHouse(), family);

function kindsOf(result: MoveInResult): string[] {
  return result.findings.map((f) => f.kind);
}

function day(layout: RoomLayout, commission: Commission = family): MoveInResult {
  return runMoveIn(layout, commission);
}

describe('the move-in day (#1023)', () => {
  it('rates a well-planned house three stars, with reasons', () => {
    expect(goodDay.stars).toBe(3);
    expect(goodDay.score).toBeGreaterThanOrEqual(80);
    expect(kindsOf(goodDay)).toEqual(expect.arrayContaining(['ateAtTable', 'everyoneHasBed', 'workedAtDesk', 'kidsPlayed']));
    // Most important first.
    const weights = goodDay.findings.map((f) => Math.abs(f.weight));
    expect([...weights].sort((a, b) => b - a)).toEqual(weights);
  });

  it('is deterministic: the same house and commission give the same day', () => {
    expect(runMoveIn(familyHouse(), familyCommission())).toEqual(goodDay);
  });

  it('draws from the commission’s seed, never Math.random', () => {
    const random = Math.random;
    Math.random = () => {
      throw new Error('Math.random');
    };
    try {
      expect(() => runMoveIn(familyHouse(), family)).not.toThrow();
    } finally {
      Math.random = random;
    }
    const other = runMoveIn(familyHouse(), familyCommission({ seed: 7 }));
    expect(other.events).not.toEqual(goodDay.events);
  });

  it('runs a two-storey family day in well under a second of CPU', () => {
    const { cpuMs } = measureCpu(() => runMoveIn(familyHouse(), family));
    expect(cpuMs).toBeLessThan(1000);
  });

  it('lives the day from 07:00 to 23:00: everyone wakes and goes to bed', () => {
    for (const event of goodDay.events) {
      expect(event.hour).toBeGreaterThanOrEqual(DAY_FROM);
      expect(event.hour).toBeLessThanOrEqual(DAY_TO);
    }
    for (const r of family.residents) {
      const own = goodDay.events.filter((e) => e.residentId === r.id);
      expect(own[0]?.what).toBe('woke');
      expect(own.at(-1)?.what).toBe('slept');
    }
    const hours = goodDay.events.map((e) => e.hour);
    expect([...hours].sort((a, b) => a - b)).toEqual(hours);
  });

  it('voices findings when residents meet them, at most one line an hour each (#1024)', () => {
    const said = goodDay.events.filter((e) => e.what === 'said');
    expect(said.length).toBeGreaterThan(0);
    for (const line of said) {
      expect(line.finding?.residentId).toBe(line.residentId);
      expect([...CRITIC_KINDS, ...DAY_KINDS]).toContain(line.finding?.kind);
    }
    for (const r of family.residents) {
      const hours = said.filter((e) => e.residentId === r.id).map((e) => e.hour);
      for (let i = 1; i < hours.length; i++) expect(hours[i]! - hours[i - 1]!).toBeGreaterThanOrEqual(1);
    }
  });

  it('a flawed plan scores lower than the good one, with the flaws as its reasons', () => {
    const flawed = spoilt(({ ground, upper }) => {
      without(ground, 'table', 'chair-n1', 'chair-n2', 'chair-s1', 'chair-s2', 'counter', 'sink');
      without(upper, 'w-bed', 'kid-bed-2');
    });
    const result = day(flawed);
    expect(result.score).toBeLessThan(goodDay.score - 20);
    expect(result.stars).toBeLessThan(goodDay.stars);
    expect(kindsOf(result)).toEqual(expect.arrayContaining(['ateStanding', 'noTable', 'worktopShort', 'darkRoom', 'sleptOnSofa']));
    expect(kindsOf(result)).not.toContain('ateAtTable');
  });

  it('pays the leftover: the client’s funds less the spend, whatever the house’s own funds say (#1129)', () => {
    const priced = familyHouse({ floors: familyHouse().floors.map((f) => ({ ...f, items: f.items.map((it) => ({ ...it, price: 100 })) })) });
    const count = priced.floors.reduce((n, f) => n + f.items.length, 0);
    expect(day(priced).leftover).toBe(family.budget - 100 * count);
    // Funds raised far past the client's: the leftover still counts from the client's.
    expect(day({ ...priced, budget: { writeOff: 0, amount: 100_000_000 } }).leftover).toBe(family.budget - 100 * count);
    expect(day({ ...priced, budget: { writeOff: 0, amount: 10000 } }).leftover).toBe(family.budget - 100 * count);
  });

  it('counts the wishes when given an evaluator', () => {
    const wishes: WishEvaluator = (_layout, commission) => commission.wishes.map((id) => ({ id, met: id === 'homeOffice' }));
    const withWishes = familyCommission({ wishes: ['homeOffice', 'gardenSeat'] });
    const result = runMoveIn(familyHouse(), withWishes, { wishes });
    expect(result.wishes).toEqual([{ id: 'homeOffice', met: true }, { id: 'gardenSeat', met: false }]);
    expect(result.score).toBe(scoreOf(result.findings, result.wishes));
    expect(runMoveIn(familyHouse(), withWishes).wishes).toEqual([]);
  });
});

describe('what the day finds', () => {
  it('ateAtTable / ateStanding: meals at the table, or standing for want of one', () => {
    expect(kindsOf(goodDay)).toContain('ateAtTable');
    const noTable = day(spoilt(({ ground }) => without(ground, 'table', 'chair-n1', 'chair-n2', 'chair-s1', 'chair-s2')));
    const standing = noTable.findings.find((f) => f.kind === 'ateStanding');
    expect(standing?.params.count).toBeGreaterThan(0);
    expect(noTable.events.some((e) => e.what === 'ateStanding')).toBe(true);
  });

  it('queuedBathroom / noBathroomQueue: four for one bathroom queue; a household up at different hours does not', () => {
    const queue = goodDay.findings.find((f) => f.kind === 'queuedBathroom');
    expect(queue?.params.minutes).toBeGreaterThanOrEqual(10);
    expect(goodDay.events.some((e) => e.what === 'queued')).toBe(true);
    const small = familyCommission({ residents: [resident('r0', 40), resident('r1', 30, ['nightOwl']), resident('r2', 70, ['nightOwl'])] });
    const calm = day(familyHouse(), small);
    expect(kindsOf(calm)).not.toContain('queuedBathroom');
    expect(kindsOf(calm)).toContain('noBathroomQueue');
  });

  it('longTrip: a long walk to the fridge', () => {
    const long = makeLayout({
      width: 42,
      height: 4,
      floors: [
        makeFloor({
          items: [
            item({ id: 'bed', type: 'bed', width: 1.6, depth: 2.0, height: 0.6, position: { x: -19.5, z: -0.6 }, rotation: Math.PI / 2 }),
            item({ id: 'fridge', type: 'fridge', width: 0.7, depth: 0.7, height: 1.8, position: { x: 20, z: -1.4 }, rotation: 0 }),
            item({ id: 'shower', type: 'shower', width: 0.9, depth: 0.9, height: 2, position: { x: -16, z: -1.3 }, rotation: 0 }),
            item({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 16, z: -1.2 }, rotation: 0, sofaShape: 'standard' }),
          ],
        }),
      ],
    });
    const trip = day(long, familyCommission({ residents: [resident('r0', 30)] })).findings.find((f) => f.kind === 'longTrip');
    expect(trip?.params.metres).toBeGreaterThanOrEqual(30);
    expect(trip?.params.item).toBe('fridge');
    expect(trip?.residentId).toBe('r0');
  });

  it('everyoneHasBed / sleptOnSofa / sleptOnFloor', () => {
    expect(kindsOf(goodDay)).toContain('everyoneHasBed');
    const sofa = day(spoilt(({ upper }) => without(upper, 'kid-bed-2')));
    expect(sofa.findings.filter((f) => f.kind === 'sleptOnSofa').map((f) => f.residentId)).toEqual(['r3']);
    const floor = day(spoilt(({ ground, upper }) => {
      without(upper, 'kid-bed-1', 'kid-bed-2');
      without(ground, 'sofa');
    }));
    expect(floor.findings.filter((f) => f.kind === 'sleptOnFloor').map((f) => f.residentId).sort()).toEqual(['r2', 'r3']);
  });

  it('couldNotEat / couldNotWash / nothingToDo: what the house lacks altogether', () => {
    const bare = day(spoilt(({ ground, upper }) => {
      without(ground, 'fridge', 'stove', 'tv', 'bookshelf');
      without(upper, 'shower', 'basin', 'toys');
    }));
    expect(kindsOf(bare)).toEqual(expect.arrayContaining(['couldNotEat', 'couldNotWash', 'nothingToDo']));
    expect(bare.stars).toBe(1);
    for (const kind of ['couldNotEat', 'couldNotWash', 'nothingToDo']) expect(kindsOf(goodDay)).not.toContain(kind);
  });

  it('stairsForAvoider: someone who avoids stairs sleeping upstairs', () => {
    const avoider = familyCommission({ residents: [resident('r0', 80, ['avoidsStairs'])] });
    const result = day(familyHouse(), avoider);
    expect(result.findings.find((f) => f.kind === 'stairsForAvoider')?.residentId).toBe('r0');
  });

  it('enjoyedGarden / noGarden: a gardener with a bench out of the front door, or none', () => {
    const gardener = familyCommission({ residents: [resident('r0', 50, ['gardener'])] });
    expect(kindsOf(day(familyHouse(), gardener))).toContain('noGarden');
    const garden = spoilt(({ ground }) => {
      ground.push(item({ id: 'bench', type: 'garden-bench', width: 1.5, depth: 0.6, height: 0.8, position: { x: -1.5, z: 6.5 }, rotation: Math.PI }));
      ground.push(item({ id: 'bbq', type: 'bbq', width: 1.0, depth: 0.6, height: 1.0, position: { x: 2, z: 6.5 }, rotation: Math.PI }));
    });
    const result = day(garden, gardener);
    expect(kindsOf(result)).toContain('enjoyedGarden');
    expect(result.events.some((e) => e.what === 'wentOutside')).toBe(true);
  });

  it('workedAtDesk / noDesk', () => {
    expect(goodDay.findings.find((f) => f.kind === 'workedAtDesk')?.residentId).toBe('r0');
    const noDesk = day(spoilt(({ ground }) => without(ground, 'desk', 'desk-chair')));
    expect(noDesk.findings.find((f) => f.kind === 'noDesk')?.residentId).toBe('r0');
  });

  it('kidsPlayed', () => {
    expect(kindsOf(goodDay)).toContain('kidsPlayed');
    const adults = day(familyHouse(), familyCommission({ residents: [resident('r0', 30), resident('r1', 31)] }));
    expect(kindsOf(adults)).not.toContain('kidsPlayed');
  });

  it('a house no one can enter still gives a day: nobody washes, eats or sleeps in a bed', () => {
    const empty = day(makeLayout({ width: 6, height: 5, floors: [makeFloor({ items: [door('d', 0, 2.5, Math.PI)] })] }));
    expect(empty.stars).toBe(1);
    expect(kindsOf(empty)).toEqual(expect.arrayContaining(['couldNotEat', 'couldNotWash', 'sleptOnFloor']));
  });
});

describe('a fair rating (#1023 review)', () => {
  /** A deterministic shuffle: the same `n` always gives the same order. */
  function shuffle<T>(list: T[], n: number): T[] {
    const random = seededRandom(n);
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  }

  it('gives the same result whatever order the house stores its things in', () => {
    const base = JSON.stringify(goodDay);
    for (let n = 1; n <= 20; n++) {
      const layout = spoilt((f) => {
        shuffle(f.ground, n);
        shuffle(f.upper, n + 100);
        shuffle(f.groundWalls, n + 200);
        shuffle(f.upperWalls, n + 300);
      });
      expect(JSON.stringify(runMoveIn(layout, family)), `shuffle ${n}`).toBe(base);
    }
  });

  it('barely moves with the seed: the stars never do', () => {
    const scores = Array.from({ length: 30 }, (_, i) => runMoveIn(familyHouse(), familyCommission({ seed: i + 1 })));
    const values = scores.map((r) => r.score);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(2);
    expect(new Set(scores.map((r) => r.stars)).size).toBe(1);
  }, 60000);

  it('gives the reviewer’s degenerate houses one star at most', () => {
    const degenerate: Record<string, RoomLayout> = {
      shed: shed(),
      noToilet: spoilt(({ upper }) => without(upper, 'toilet')),
      noFrontDoor: spoilt(({ ground }) => without(ground, 'front-door')),
      noDoors: spoilt((f) => {
        for (const list of [f.ground, f.upper]) for (const id of list.filter((it) => it.type === 'door').map((it) => it.id)) without(list, id);
      }),
      noStairs: spoilt(({ ground }) => without(ground, 'stairs')),
      empty: makeLayout({ width: 10, height: 8, floors: [makeFloor({ items: [door('front', 0, 4, Math.PI)] })] }),
    };
    for (const [name, layout] of Object.entries(degenerate)) expect(day(layout).stars, name).toBe(1);
  });

  it('counts a bunk bed as two beds', () => {
    const bunk = day(spoilt(({ upper }) => {
      without(upper, 'kid-bed-1', 'kid-bed-2');
      upper.push(item({ id: 'bunk', type: 'bunk-bed', width: 1.0, depth: 2.0, height: 1.65, position: { x: -3.9, z: 2.5 }, rotation: Math.PI / 2 }));
    }));
    expect(kindsOf(bunk)).toContain('everyoneHasBed');
    expect(kindsOf(bunk)).not.toContain('sleptOnSofa');
  });

  it('taking the basin out never raises the score', () => {
    const noBasin = day(spoilt(({ upper }) => without(upper, 'basin')));
    expect(noBasin.score).toBeLessThanOrEqual(goodDay.score);
  });

  it('rates a footprint that is not a number one star instead of throwing', () => {
    for (const width of [Number.NaN, Number.POSITIVE_INFINITY, 0, -4]) {
      const result = day(familyHouse({ width }));
      expect(result.stars).toBe(1);
      expect(result.events).toEqual([]);
    }
  });

  it('lives a day in the reviewer’s big four-storey house within 800 ms of CPU', () => {
    const big = bigHouse();
    const { cpuMs } = fastestCpu(() => runMoveIn(big, family));
    // The fastest of three reads 110 to 150 ms here; `runMoveIn` builds its
    // world on every call, so each run does the whole day. 800 ms leaves a
    // slower CI runner five times that and still catches a day that grows
    // with the square of the cells or the items (seconds).
    expect(cpuMs).toBeLessThan(800);
  }, 30000);
});

describe('round-two holes (#1023, #1024 review)', () => {
  const S = Math.PI;
  const toilet = (id: string, x: number, z: number, r = 0) => item({ id, type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x, z }, rotation: r });
  const basin = (id: string, x: number, z: number, r = 0) => item({ id, type: 'bathroom-sink', width: 0.6, depth: 0.45, height: 0.85, position: { x, z }, rotation: r });

  it('a toilet boxed in behind walls is no toilet', () => {
    const sealed = spoilt((f) => {
      without(f.upper, 'toilet');
      f.upperWalls.push(wall('b1', 1.6, -4, 1.6, -3), wall('b2', 1.6, -3, 2.6, -3), wall('b3', 2.6, -3, 2.6, -4));
      f.upper.push(toilet('sealed', 2.1, -3.6));
    });
    const withBasin = spoilt((f) => {
      without(f.upper, 'toilet');
      f.upperWalls.push(wall('b1', 1.4, -4, 1.4, -2.8), wall('b2', 1.4, -2.8, 2.8, -2.8), wall('b3', 2.8, -2.8, 2.8, -4));
      f.upper.push(toilet('sealed', 1.8, -3.6), basin('sb', 2.4, -3.75));
    });
    for (const layout of [sealed, withBasin]) {
      const result = day(layout);
      expect(kindsOf(result)).toContain('noToilet');
      expect(result.stars).toBe(1);
    }
  });

  it('a door that leads nowhere is no way in', () => {
    const cases: Record<string, RoomLayout> = {
      upstairs: spoilt((f) => {
        without(f.ground, 'front-door');
        f.upper.push(door('sky-door', -3, -4, 0));
      }),
      inGarden: spoilt((f) => {
        without(f.ground, 'front-door');
        f.ground.push(door('garden-door', 0, 7, 0));
      }),
      intoSealedCloset: spoilt((f) => {
        without(f.ground, 'front-door');
        f.groundWalls.push(wall('cl1', -1, 3, 0, 3), wall('cl2', -1, 3, -1, 4));
        f.ground.push(door('closet-front', -0.5, 4, S));
      }),
      partyWall: {
        ...spoilt((f) => {
          without(f.ground, 'front-door');
          f.ground.push(door('party-door', 5, 2.8, -Math.PI / 2));
        }),
        neighbours: { east: true },
      },
    };
    for (const [name, layout] of Object.entries(cases)) {
      const result = day(layout);
      expect(kindsOf(result), name).toContain('noFrontDoor');
      expect(result.stars, name).toBe(1);
    }
    // A porch whose door was deleted is no way in; with its door it is.
    const porch = (withDoor: boolean) =>
      spoilt((f) => {
        without(f.ground, 'front-door');
        if (withDoor) f.ground.push({ ...door(ENTRANCE_DOOR_ID, -1.5, 2.8, Math.PI) });
      });
    const doorless = day({ ...porch(false), entrance: { width: 1.6, depth: 1.2, offset: -1.5, door: false } });
    expect(kindsOf(doorless)).toContain('noFrontDoor');
    expect(doorless.stars).toBe(1);
    expect(kindsOf(day({ ...porch(true), entrance: { width: 1.6, depth: 1.2, offset: -1.5 } }))).not.toContain('noFrontDoor');
    // The same door on the open side wall is a way in.
    const side = spoilt((f) => {
      without(f.ground, 'front-door');
      f.ground.push(door('side-door', 5, 2.8, -Math.PI / 2));
    });
    expect(kindsOf(day(side))).not.toContain('noFrontDoor');
  });

  it('basins outside the bathroom never shorten the morning queue', () => {
    const basins = day(spoilt((f) => f.ground.push(basin('kb', -4.6, 2.5, Math.PI / 2), basin('lb', 4.6, 3.6, -Math.PI / 2))));
    const queue = (r: MoveInResult) => r.findings.find((f) => f.kind === 'queuedBathroom')?.weight;
    expect(queue(basins)).toBe(queue(goodDay));
    expect(basins.score).toBeLessThanOrEqual(goodDay.score);
  });

  it('pays nothing for an unlivable house, and no leftover bonus at one star (the career store\'s payFor, the one pay rule)', () => {
    const commission = familyCommission({ budget: 50000, fee: 5150 });
    const plot = makeLayout({ width: 10, height: 8, budget: { writeOff: 0, amount: 50000 }, floors: [makeFloor({ items: [door('front', 0, 4, Math.PI)] })] });
    const result = runMoveIn(plot, commission);
    expect(result.stars).toBe(1);
    expect(result.dealbreaker).toBe(true);
    expect(payFor(commission, result)).toEqual({ fee: 0, bonus: 0, paid: 0 });
    expect(goodDay.dealbreaker).toBeUndefined();
    expect(payFor(commission, { ...goodDay, stars: 1, leftover: 50000 })).toEqual({ fee: Math.round(0.4 * 5150), bonus: 0, paid: Math.round(0.4 * 5150) });
    expect(day(familyHouse({ width: Number.NaN })).dealbreaker).toBe(true);
    expect(payFor(commission, { ...goodDay, stars: 2, leftover: 10000 }).bonus).toBe(500);
    expect(payFor(commission, { ...goodDay, stars: 3, leftover: 100000 }).bonus).toBe(2575);
  });

  it('keeps a 48 m square house of four storeys and six residents under 1000 ms of CPU', () => {
    const six = familyCommission({
      residents: [
        resident('r0', 40, ['worksFromHome', 'gardener']),
        resident('r1', 38, ['cook', 'hostsDinners', 'bookworm']),
        resident('r2', 70, ['avoidsStairs', 'earlyRiser']),
        resident('r3', 12, ['child', 'musician']),
        resident('r4', 25, ['nightOwl', 'gardener']),
        resident('r5', 5, ['child']),
      ],
    });
    for (const walls of [false, true]) {
      const layout = gridHouse(4, 38, 48, 48, walls);
      const { cpuMs } = fastestCpu(() => runMoveIn(layout, six));
      // Fastest-of-three local readings are ~100 ms; 1000 ms leaves room for
      // slower CI runners while still catching a quadratic day simulation (seconds).
      expect(cpuMs, walls ? 'walls' : 'open').toBeLessThan(1000);
    }
  }, 60000);
});

describe('score and stars', () => {
  it('caps each kind and maps scores to stars', () => {
    const many = Array.from({ length: 10 }, () => ({ kind: 'darkRoom', tone: 'bad' as const, weight: -3, params: {} }));
    expect(scoreOf(many, [])).toBe(60 - 15);
    expect(starsFor(80)).toBe(3);
    expect(starsFor(79)).toBe(2);
    expect(starsFor(55)).toBe(2);
    expect(starsFor(54)).toBe(1);
  });

  it('the generator repeats for a seed', () => {
    const a = seededRandom(5);
    const b = seededRandom(5);
    const draws = Array.from({ length: 5 }, () => a());
    expect(draws).toEqual(Array.from({ length: 5 }, () => b()));
    for (const draw of draws) expect(draw >= 0 && draw < 1).toBe(true);
  });
});
