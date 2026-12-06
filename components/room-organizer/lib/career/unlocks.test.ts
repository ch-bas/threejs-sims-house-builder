import { describe, expect, it } from 'vitest';
import { CHALLENGES, challengeFloors } from '../challenges';
import { FURNITURE_CATALOG, MAX_FLOORS } from '../constants';
import { CAREER_LEVELS, levelFor, levelProgress, nextLevel } from './levels';
import {
  careerFloorLimit,
  catalogueTier,
  levelForFloors,
  levelForLot,
  levelForTier,
  nextUnlocks,
  tierSizes,
  typeLockedLevel,
  unlocksAt,
} from './unlocks';

const TYPES = FURNITURE_CATALOG.map((item) => item.type);

describe('career levels', () => {
  it('rise with reputation, in order', () => {
    expect(levelFor(0).level).toBe(1);
    for (let i = 1; i < CAREER_LEVELS.length; i += 1) {
      const level = CAREER_LEVELS[i]!;
      expect(level.reputation).toBeGreaterThan(CAREER_LEVELS[i - 1]!.reputation);
      expect(levelFor(level.reputation).level).toBe(level.level);
      expect(levelFor(level.reputation - 1).level).toBe(level.level - 1);
    }
    expect(nextLevel(CAREER_LEVELS.length)).toBeNull();
  });

  it('report the way to the next one', () => {
    expect(levelProgress(15)).toMatchObject({ into: 15, span: 30, fraction: 0.5 });
    expect(levelProgress(15).next?.level).toBe(2);
    const top = levelProgress(10_000);
    expect(top.next).toBeNull();
    expect(top.fraction).toBe(1);
  });

  it('start a new career on the starter catalogue, small lots and one storey', () => {
    const first = levelFor(0);
    expect(first.lots).toEqual(['starter']);
    expect(first.catalogueTier).toBe(1);
    expect(first.maxFloors).toBe(1);
  });

  it('each open something visible', () => {
    for (const level of CAREER_LEVELS.slice(1)) {
      const opens = unlocksAt(level.level)!;
      const something = opens.lots.length > 0 || opens.catalogueTier !== null || opens.maxFloors !== null;
      expect(something, `level ${level.level}`).toBe(true);
    }
    expect(nextUnlocks(0)?.level).toBe(2);
    expect(nextUnlocks(10_000)).toBeNull();
  });

  it('bring harder clients: never fewer wishes, more by the top', () => {
    for (let i = 1; i < CAREER_LEVELS.length; i += 1) {
      expect(CAREER_LEVELS[i]!.wishes).toBeGreaterThanOrEqual(CAREER_LEVELS[i - 1]!.wishes);
    }
    expect(CAREER_LEVELS.at(-1)!.wishes).toBeGreaterThan(CAREER_LEVELS[0]!.wishes);
  });

  it('open every lot kind, catalogue tier and storey count somewhere', () => {
    for (const kind of ['starter', 'narrow', 'corner', 'sloped', 'wideGarden'] as const) {
      expect(CAREER_LEVELS.some((level) => level.lots.includes(kind)), kind).toBe(true);
    }
    expect(levelForLot('sloped')).toBe(5);
    expect(levelForTier(3)).toBe(5);
    expect(levelForFloors(MAX_FLOORS)).toBeLessThanOrEqual(CAREER_LEVELS.length);
    expect(CAREER_LEVELS.at(-1)!.maxFloors).toBe(MAX_FLOORS);
  });
});

describe('catalogue tiers', () => {
  it('have three tiers over the catalogue, the starter one the largest', () => {
    const sizes = tierSizes(TYPES);
    expect(sizes[1]).toBeGreaterThan(sizes[2]);
    expect(sizes[2]).toBeGreaterThan(sizes[3]);
    expect(sizes[3]).toBeGreaterThan(0);
  });

  it('keep the basics a first job needs in the starter tier', () => {
    for (const type of ['bed', 'single-bed', 'cot', 'sofa', 'table', 'chair', 'desk', 'counter', 'stove', 'fridge', 'kitchen-sink', 'toilet', 'shower', 'bathroom-sink', 'door', 'window', 'stairs', 'bookshelf', 'lamp', 'garden-bench']) {
      expect(catalogueTier(type), type).toBe(1);
    }
    expect(catalogueTier('pool')).toBe(3);
    expect(catalogueTier('loveseat')).toBe(2);
    // #621
    expect(catalogueTier('hot-tub')).toBe(3);
    expect(catalogueTier('car')).toBe(3);
    expect(catalogueTier('treadmill')).toBe(2);
    expect(catalogueTier('exercise-bike')).toBe(2);
  });

  it('never lock a type the table doesn’t know, nor a key of Object', () => {
    expect(catalogueTier('not-a-thing')).toBe(1);
    expect(catalogueTier('constructor')).toBe(1);
    expect(catalogueTier('__proto__')).toBe(1);
  });

  it('name only catalogue types', () => {
    const known = new Set(TYPES);
    const tiered = TYPES.filter((type) => catalogueTier(type) > 1);
    expect(tiered.every((type) => known.has(type))).toBe(true);
    expect(tiered.length).toBeGreaterThan(50);
  });
});

describe('gating', () => {
  it('never gates free build', () => {
    expect(typeLockedLevel('pool', 'home', 0)).toBeNull();
    expect(typeLockedLevel('pool', null, 0)).toBeNull();
    expect(careerFloorLimit('home', 0)).toEqual({ max: MAX_FLOORS, nextLevel: null });
    expect(careerFloorLimit(null, 0)).toEqual({ max: MAX_FLOORS, nextLevel: null });
  });

  it('locks a tier until the level that opens it, in game mode', () => {
    expect(typeLockedLevel('loveseat', 'game', 0)).toBe(3);
    expect(typeLockedLevel('pool', 'game', 0)).toBe(5);
    expect(typeLockedLevel('sofa', 'game', 0)).toBeNull();
    expect(typeLockedLevel('loveseat', 'game', CAREER_LEVELS[2]!.reputation)).toBeNull();
    expect(typeLockedLevel('pool', 'game', CAREER_LEVELS[4]!.reputation)).toBeNull();
  });

  it('limits storeys by level, saying which level allows one more', () => {
    expect(careerFloorLimit('game', 0)).toEqual({ max: 1, nextLevel: 2 });
    expect(careerFloorLimit('game', CAREER_LEVELS[1]!.reputation)).toEqual({ max: 2, nextLevel: 4 });
    expect(careerFloorLimit('game', CAREER_LEVELS[4]!.reputation)).toEqual({ max: MAX_FLOORS, nextLevel: null });
  });

  it('holds a challenge house to its brief’s storeys or the level’s, whichever is more (#1135, #1157)', () => {
    for (const challenge of CHALLENGES) {
      const asked = challengeFloors(challenge);
      expect(asked).toBeLessThan(MAX_FLOORS);
      // At level 1: the brief's storeys, never the app's maximum.
      expect(careerFloorLimit('game', 0, { briefFloors: asked }).max).toBe(Math.max(1, asked));
    }
    // A level that opens more than the brief asks for still opens them.
    expect(careerFloorLimit('game', CAREER_LEVELS[4]!.reputation, { briefFloors: 2 })).toEqual({ max: MAX_FLOORS, nextLevel: null });
  });

  it('reads a brief’s storeys off its shell and its storey goals (#1157)', () => {
    expect(challengeFloors({ floors: 1, goals: [] })).toBe(1);
    expect(challengeFloors({ floors: 1, goals: [{ kind: 'floors', count: 2 }, { kind: 'five-star' }] })).toBe(2);
    expect(challengeFloors({ floors: 3, goals: [{ kind: 'floors', count: 2 }] })).toBe(3);
    expect(CHALLENGES.some((challenge) => challengeFloors(challenge) === 2)).toBe(true);
  });

  it('lets a commission house have the storeys its brief asks for, whatever the level now (#1135 review)', () => {
    expect(careerFloorLimit('game', 0, { briefFloors: 3 })).toEqual({ max: 3, nextLevel: 5 });
    expect(careerFloorLimit('game', CAREER_LEVELS[3]!.reputation, { briefFloors: 2 })).toEqual({ max: 3, nextLevel: 5 });
    expect(careerFloorLimit('game', 0, { briefFloors: 99 })).toEqual({ max: MAX_FLOORS, nextLevel: null });
    expect(careerFloorLimit('game', 0, { briefFloors: Number.NaN })).toEqual({ max: 1, nextLevel: 2 });
  });
});
