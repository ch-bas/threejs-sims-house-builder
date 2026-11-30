import { describe, expect, it } from 'vitest';
import { houseMenuFits } from './lot-badge';

const box = (left: number, right: number, top = 8, bottom = 52) => ({ left, right, top, bottom });

describe('houseMenuFits (#1036)', () => {
  // A phone toggle at 8..52 with the 🌐 button hidden; 44 wide, gap 4.
  const folded = { toggle: box(8, 52), menuWidth: 44, gap: 4 };
  // The same badge with the button shown: the toggle moved one slot right.
  const shown = { toggle: box(56, 100), menuWidth: 44, gap: 4 };

  it('fits when the pills start clear of the badge with the button', () => {
    expect(houseMenuFits({ ...shown, pills: [box(114, 200), box(206, 380)] }, true)).toBe(true);
    expect(houseMenuFits({ ...folded, pills: [box(114, 200)] }, false)).toBe(true);
  });

  it('folds when a pill would sit over the badge, shown or not', () => {
    expect(houseMenuFits({ ...shown, pills: [box(92, 200)] }, true)).toBe(false);
    expect(houseMenuFits({ ...folded, pills: [box(92, 200)] }, false)).toBe(false);
    // Clearance: touching the badge is not clear.
    expect(houseMenuFits({ ...shown, pills: [box(102, 200)] }, true)).toBe(false);
    expect(houseMenuFits({ ...shown, pills: [box(104, 200)] }, true)).toBe(true);
  });

  it('gives the same answer either way, so it cannot flip back', () => {
    for (const left of [60, 90, 103, 104, 105, 140]) {
      const pills = [box(left, 380)];
      expect(houseMenuFits({ ...shown, pills }, true)).toBe(houseMenuFits({ ...folded, pills }, false));
    }
  });

  it('ignores pills on another row and empty boxes', () => {
    expect(houseMenuFits({ ...shown, pills: [box(20, 200, 60, 104)] }, true)).toBe(true);
    expect(houseMenuFits({ ...shown, pills: [box(40, 40)] }, true)).toBe(true);
    expect(houseMenuFits({ ...shown, pills: [] }, true)).toBe(true);
  });
});
