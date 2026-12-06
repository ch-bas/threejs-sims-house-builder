// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { familyCommission, familyHouse, spoilt, without } from '../lib/career/__testfixtures__/houses';
import { runMoveIn } from '../lib/career/move-in';
import { MOVE_IN_REASONS, MoveInCard, cardReasons } from './move-in-card';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

afterEach(cleanup);

const commission = familyCommission({ wishes: ['homeOffice', 'gardenSeat'] });
const result = runMoveIn(familyHouse(), commission, {
  wishes: (_layout, c) => c.wishes.map((id) => ({ id, met: id === 'homeOffice' })),
});

describe('the move-in rating card (#1023)', () => {
  it('shows the stars, the score, the reasons, the wishes and the money', () => {
    render(<MoveInCard result={result} commission={commission} onDone={vi.fn()} residentName={(r) => `Mia-${r.id}`} />);
    expect(screen.getByRole('dialog', { name: 'Move-in day' })).toBeTruthy();
    expect(screen.getByRole('img', { name: `Rated ${result.stars} stars out of 3` })).toBeTruthy();
    expect(screen.getByText(`Score ${result.score} of 100`)).toBeTruthy();
    expect(screen.getByText('What they loved')).toBeTruthy();
    expect(screen.getByText('Everyone ate at the table')).toBeTruthy();
    expect(screen.getByText(/^Mia-r\d queued \d+ min for the bathroom$/)).toBeTruthy();
    expect(screen.getByText('A home office')).toBeTruthy();
    expect(screen.getByText('Somewhere to sit in the garden')).toBeTruthy();
    // Paid as the career store pays: the fee by stars, a tenth of the leftover up to half the fee.
    expect(screen.getByText('Fee (3 of 3 stars)')).toBeTruthy();
    expect(screen.getByText('$5,000')).toBeTruthy();
    expect(screen.getByText('$2,500')).toBeTruthy();
    expect(screen.getByText('$7,500')).toBeTruthy();
  });

  it('lists at most three of each, the weightiest first', () => {
    const flawed = runMoveIn(
      spoilt(({ ground, upper }) => {
        without(ground, 'table', 'chair-n1', 'chair-n2', 'chair-s1', 'chair-s2', 'counter', 'sink', 'tv');
        without(upper, 'w-bed', 'kid-bed-2');
      }),
      commission
    );
    const { loved, bothered } = cardReasons(flawed.findings);
    expect(bothered).toHaveLength(MOVE_IN_REASONS);
    // One line per kind.
    expect(new Set(bothered.map((f) => f.kind)).size).toBe(bothered.length);
    expect(loved.length).toBeLessThanOrEqual(MOVE_IN_REASONS);
    expect(bothered.map((f) => Math.abs(f.weight))).toEqual([...bothered.map((f) => Math.abs(f.weight))].sort((a, b) => b - a));
  });

  it('rates a practice run (a daily brief played again) and says it is not paid (#1027)', () => {
    render(<MoveInCard result={result} commission={{ ...commission, daily: '2026-11-29', practice: true }} onDone={vi.fn()} />);
    expect(screen.getByRole('img', { name: `Rated ${result.stars} stars out of 3` })).toBeTruthy();
    expect(screen.getByText('Practice, not paid')).toBeTruthy();
    expect(screen.queryByText('Fee (3 of 3 stars)')).toBeNull();
    expect(screen.queryByText('$7,500')).toBeNull();
  });

  it('says the clients refused an unlivable house, and pays nothing', () => {
    const refused = runMoveIn(spoilt(({ upper }) => without(upper, 'toilet')), commission);
    render(<MoveInCard result={refused} commission={commission} onDone={vi.fn()} />);
    expect(screen.getByText('The clients refused the house: it can’t be lived in, so nothing is paid.')).toBeTruthy();
    expect(screen.getAllByText('$0')).toHaveLength(3);
  });

  it('Continue and Escape call onDone; focus starts on Continue', async () => {
    const onDone = vi.fn();
    render(<MoveInCard result={result} commission={commission} onDone={onDone} />);
    const button = screen.getByRole('button', { name: 'Continue' });
    await waitFor(() => expect(document.activeElement).toBe(button));
    fireEvent.click(button);
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onDone).toHaveBeenCalledTimes(2);
  });

  it('shows the reputation change, the level bar and a lost level (#1136)', () => {
    const { container } = render(
      <MoveInCard result={result} commission={commission} onDone={vi.fn()} settled={{ reputationDelta: -10, reputation: 70, levelBefore: 3, levelAfter: 2 }} />
    );
    expect(screen.getByText('Level 2')).toBeTruthy();
    expect(screen.getByText('−10 reputation')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Progress to the next level' }).getAttribute('aria-valuenow')).toBe('40');
    expect(screen.getByText('40 of 50 reputation to level 3')).toBeTruthy();
    expect(screen.getByText('Back to architect level 2. Reach level 3 again to unlock: corner lots, more of the catalogue.')).toBeTruthy();
    cleanup();
    // Nothing recorded (a practice run): no reputation shown.
    render(<MoveInCard result={result} commission={commission} onDone={vi.fn()} />);
    expect(container.querySelector('[data-move-in-reputation]')).toBeNull();
    expect(document.querySelector('[data-move-in-reputation]')).toBeNull();
  });
});
