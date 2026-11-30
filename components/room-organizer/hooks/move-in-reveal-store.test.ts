import { afterEach, describe, expect, it } from 'vitest';
import { generateCommission } from '../lib/career/commissions';
import { afterReveal, finishMoveIn, mountMoveInDriverForTests, playMoveIn, resetMoveInRevealForTests } from './move-in-reveal-store';
import type { MoveInResult } from '../lib/career/types';

const RESULT: MoveInResult = { stars: 2, score: 60, wishes: [], findings: [], events: [], leftover: 0 };

afterEach(() => resetMoveInRevealForTests());

describe('afterReveal (#1030)', () => {
  it('resolves at once with no reveal, and only once the rating card closes while one plays', async () => {
    await expect(afterReveal()).resolves.toBeUndefined();
    const stop = mountMoveInDriverForTests();
    expect(playMoveIn({ commission: generateCommission(7, 1), result: RESULT })).toBe(true);
    let done = false;
    const waiting = afterReveal().then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    finishMoveIn();
    await waiting;
    expect(done).toBe(true);
    stop();
  });
});
