import { describe, expect, it } from 'vitest';
import { item } from './__testfixtures__/houses';
import { runMoveIn, scoreOf, starsFor } from './move-in';
import { forgiveQuickJobPieces, quickJobCommission, quickJobLayout } from './quick-job';
import { checkWishes } from './wishes';
import type { FurnitureItem, RoomLayout } from '../types';

const SOUTH = Math.PI;
const WEST_WALL = Math.PI / 2;

function withAdded(layout: RoomLayout, added: readonly FurnitureItem[]): RoomLayout {
  const floor = layout.floors[0]!;
  return { ...layout, floors: [{ ...floor, items: [...floor.items, ...added] }] };
}

/** What the hints ask for, as a new player might place it: a kitchen along the back wall, a bench in the garden. */
function kitchenAtTheBack(layout: RoomLayout): RoomLayout {
  const west = -layout.width / 2;
  const back = layout.height / 2;
  return withAdded(layout, [
    item({ id: 'p-fridge', type: 'fridge', width: 0.7, depth: 0.7, height: 1.8, position: { x: west + 0.35, z: back - 0.35 }, rotation: SOUTH }),
    item({ id: 'p-stove', type: 'stove', width: 0.7, depth: 0.65, height: 0.9, position: { x: west + 1.05, z: back - 0.325 }, rotation: SOUTH }),
    item({ id: 'p-counter1', type: 'counter', width: 1.2, depth: 0.6, height: 0.9, position: { x: west + 2.0, z: back - 0.3 }, rotation: SOUTH }),
    item({ id: 'p-counter2', type: 'counter', width: 1.2, depth: 0.6, height: 0.9, position: { x: west + 3.2, z: back - 0.3 }, rotation: SOUTH }),
    item({ id: 'p-bench', type: 'garden-bench', width: 1.5, depth: 0.5, height: 0.85, position: { x: 0, z: back + 2.5 }, rotation: 0 }),
  ]);
}

/** The same, with the kitchen run along the west wall instead and the bench in the front garden. */
function kitchenOnTheSide(layout: RoomLayout): RoomLayout {
  const west = -layout.width / 2;
  const back = layout.height / 2;
  return withAdded(layout, [
    item({ id: 'p-fridge', type: 'fridge', width: 0.7, depth: 0.7, height: 1.8, position: { x: west + 0.35, z: back - 0.35 }, rotation: WEST_WALL }),
    item({ id: 'p-stove', type: 'stove', width: 0.7, depth: 0.65, height: 0.9, position: { x: west + 0.325, z: back - 1.05 }, rotation: WEST_WALL }),
    item({ id: 'p-counter1', type: 'counter', width: 1.2, depth: 0.6, height: 0.9, position: { x: west + 1.6, z: back - 0.3 }, rotation: SOUTH }),
    item({ id: 'p-counter2', type: 'counter', width: 1.2, depth: 0.6, height: 0.9, position: { x: west + 2.8, z: back - 0.3 }, rotation: SOUTH }),
    item({ id: 'p-bench', type: 'garden-bench', width: 1.5, depth: 0.5, height: 0.85, position: { x: -1, z: -back - 2.5 }, rotation: 0 }),
  ]);
}

describe('the quick job rating (#1131)', () => {
  it.each([
    ['at the back', kitchenAtTheBack],
    ['on the side', kitchenOnTheSide],
  ])('following the hints exactly (kitchen %s) earns at least two stars', (_where, follow) => {
    const commission = quickJobCommission();
    const result = runMoveIn(follow(quickJobLayout(commission, 1)), commission, { wishes: checkWishes });
    expect(result.wishes.every((wish) => wish.met)).toBe(true);
    expect(result.dealbreaker).toBeUndefined();
    expect(result.stars).toBeGreaterThanOrEqual(2);
    // What the job came with is not what the household complains of first.
    const kinds = result.findings.map((finding) => finding.kind);
    for (const kind of ['openToilet', 'ateStanding', 'noTable', 'doorsClash', 'doorBlocked', 'crampedRoom']) expect(kinds, kind).not.toContain(kind);
  });

  it.each([
    ['at the back', kitchenAtTheBack],
    ['on the side', kitchenOnTheSide],
  ])('the studio’s own pieces cost the player nothing (kitchen %s)', (_where, follow) => {
    const commission = quickJobCommission();
    const result = runMoveIn(follow(quickJobLayout(commission, 1)), commission, { wishes: checkWishes });
    // The rating already leaves out the faults that name only the studio's own pieces.
    const kinds = result.findings.map((finding) => finding.kind);
    expect(kinds).not.toContain('bathroomOffLiving');
    expect(kinds).not.toContain('bedInOpenSpace');
    // Good findings about the studio's pieces stay, and so does every finding naming the player's.
    expect(kinds).toContain('tableSeatsEveryone');
    expect(forgiveQuickJobPieces(result.findings, commission)).toEqual(result.findings);
    expect(scoreOf(result.findings, result.wishes)).toBe(result.score);
    expect(starsFor(result.score)).toBe(3);
  });

  it('forgives nothing outside the quick job, and never a fault that names the player’s own piece', () => {
    const fault = { kind: 'bedInOpenSpace', tone: 'bad' as const, weight: -4, params: {}, itemIds: ['quick-bed'] };
    const mixed = { ...fault, kind: 'doorsClash', itemIds: ['quick-door', 'p-door'] };
    const bare = { kind: 'noToilet', tone: 'bad' as const, weight: -15, params: {} };
    expect(forgiveQuickJobPieces([fault, mixed, bare], { quick: true })).toEqual([mixed, bare]);
    expect(forgiveQuickJobPieces([fault, mixed, bare], {})).toEqual([fault, mixed, bare]);
  });
});
