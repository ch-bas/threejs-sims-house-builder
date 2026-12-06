import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { familyCommission, familyHouse, item, resident, spoilt } from './__testfixtures__/houses';
import { runMoveIn } from './move-in';
import type { MoveInResult } from './types';

/** Recorded on v2.4.0 (126155f2). */
const V240 = {
  gardener: { score: 83, kinds: ['ateAtTable', 'everyoneHasBed', 'noGarden', 'seatFacesTv', 'tableSeatsEveryone', 'worktopGenerous', 'brightRoom', 'brightRoom', 'kitchenNearTable', 'privateBedrooms'], digest: 'f355389f8e42b1e6' },
  diningSet: { score: 79, digest: 'e95b91ecf7e7478a' },
};

/** The whole result, as a short digest: any change to a finding, an event or the score changes it. */
function digest(result: MoveInResult): string {
  return createHash('sha256').update(JSON.stringify(result)).digest('hex').slice(0, 16);
}

/**
 * #1156 lets the live walkers rest on any seat set out in the garden. The
 * career's move-in day must not change with it: a seat that isn't an outdoor
 * piece, standing outside the walls, scores exactly as in v2.4.0.
 */
describe('move-in day with a non-outdoor seat outside the walls (#1156 review)', () => {
  it('a gardener and one dining chair on the lawn: as in v2.4.0', () => {
    const gardener = familyCommission({ residents: [resident('r0', 50, ['gardener'])] });
    const house = spoilt(({ ground }) => {
      ground.push(item({ id: 'c', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: -1.5, z: 6.5 }, rotation: Math.PI }));
    });
    const result = runMoveIn(house, gardener);
    expect(result.score).toBe(V240.gardener.score);
    expect(result.findings.map((finding) => finding.kind)).toEqual(V240.gardener.kinds);
    expect(digest(result)).toBe(V240.gardener.digest);
    // The chair changes nothing against the house without it.
    expect(result.score).toBe(runMoveIn(familyHouse(), gardener).score);
  });

  it('a family and a dining set on the lawn: as in v2.4.0', () => {
    const house = spoilt(({ ground }) => {
      ground.push(item({ id: 'lt', type: 'table', width: 1.2, depth: 0.8, height: 0.75, position: { x: 0, z: 7.5 } }));
      ground.push(item({ id: 'l1', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: 0, z: 6.95 }, rotation: 0 }));
      ground.push(item({ id: 'l2', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: 0, z: 8.05 }, rotation: Math.PI }));
    });
    const result = runMoveIn(house, familyCommission());
    expect(result.score).toBe(V240.diningSet.score);
    expect(result.events.some((event) => event.itemId === 'l1' || event.itemId === 'l2' || event.itemId === 'lt')).toBe(false);
    expect(digest(result)).toBe(V240.diningSet.digest);
  });
});
