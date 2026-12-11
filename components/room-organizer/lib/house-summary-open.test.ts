import { describe, expect, it } from 'vitest';
import { closeHouseSummary, isHouseSummaryOpen, openHouseSummary, subscribeHouseSummary } from './house-summary-open';

describe('house summary store (#1182)', () => {
  it('opens, closes and tells its listeners only on a change', () => {
    let calls = 0;
    const stop = subscribeHouseSummary(() => calls++);
    openHouseSummary();
    openHouseSummary();
    expect(isHouseSummaryOpen()).toBe(true);
    closeHouseSummary();
    expect(isHouseSummaryOpen()).toBe(false);
    expect(calls).toBe(2);
    stop();
    openHouseSummary();
    expect(calls).toBe(2);
    closeHouseSummary();
  });
});
