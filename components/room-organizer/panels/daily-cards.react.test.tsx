// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { setScoreToBeat, type DailyResult } from '../lib/career/daily-result';
import { setLanguage } from '../lib/i18n';
import { DailyCard, DailyCardView, msToNextLocalMidnight } from './daily-card';
import { DailyResultCard } from './daily-result-card';
import { TourBanner } from './tour-banner';
import type { GenerateCommission } from '../lib/career/daily';
import type { Commission } from '../lib/career/types';

const BRIEF: Commission = {
  id: 'daily-2026-11-29',
  seed: 1,
  level: 2,
  householdKey: 'h',
  residents: [
    { id: 'r0', nameKey: 'a', age: 34, traits: ['cook'] },
    { id: 'r1', nameKey: 'b', age: 8, traits: ['child'] },
  ],
  lot: { kind: 'starter', width: 8, depth: 6, floors: 1 },
  budget: 30_000,
  fee: 2_500,
  wishes: ['kitchenWithWorktop', 'gardenSeat', 'underBudget'],
  daily: '2026-11-29',
};
const RESULT: DailyResult = { date: '2026-11-29', stars: 2, score: 74, leftover: 1250 };

afterEach(async () => {
  cleanup();
  act(() => setScoreToBeat(null));
  await setLanguage('en');
});

describe('DailyCardView (#1027)', () => {
  it('shows the brief and starts it', () => {
    const onStart = vi.fn();
    render(<DailyCardView today="2026-11-29" brief={BRIEF} streak={3} played={null} onStart={onStart} />);
    expect(screen.getByText('2 residents')).toBeTruthy();
    expect(screen.getByText('Budget $30,000')).toBeTruthy();
    expect(screen.getByText('3 wishes')).toBeTruthy();
    expect(screen.getByText('3-day streak')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start today’s brief' }));
    expect(onStart).toHaveBeenCalledWith(BRIEF);
  });

  it('says so while the brief cannot be made, and starts nothing', () => {
    const onStart = vi.fn();
    render(<DailyCardView today="2026-11-29" brief={null} streak={0} played={null} onStart={onStart} />);
    expect(screen.getByText('Today’s brief isn’t ready yet.')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Start today’s brief' });
    expect(button.hasAttribute('disabled')).toBe(true);
    fireEvent.click(button);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('shows today’s result once played', () => {
    const played = { ref: { id: 'x', seed: 1, level: 2, daily: '2026-11-29', startedAt: 0 }, stars: 3 as const, score: 91, paid: 0, reputationDelta: 0, libraryId: 'l', finishedAt: 0 };
    render(<DailyCardView today="2026-11-29" brief={BRIEF} streak={1} played={played} onStart={vi.fn()} />);
    expect(screen.getByRole('img', { name: '3 of 3 stars' })).toBeTruthy();
    expect(screen.getByText('Done today: score 91. A new client comes tomorrow.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play again' })).toBeTruthy();
    // Played again it's practice (#1027): the card says so before the start.
    expect(screen.getByText('Played again, it’s practice: not paid and not counted.')).toBeTruthy();
  });

  it('starts folded to its title on phones, and opens on a tap', () => {
    render(<DailyCardView today="2026-11-29" brief={BRIEF} streak={0} played={null} onStart={vi.fn()} compact />);
    const toggle = screen.getByRole('button', { name: 'Daily brief' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Start today’s brief' })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Start today’s brief' })).toBeTruthy();
  });

  it('reads in German', async () => {
    await setLanguage('de');
    render(<DailyCardView today="2026-11-29" brief={BRIEF} streak={2} played={null} onStart={vi.fn()} />);
    expect(screen.getByText('Tagesauftrag')).toBeTruthy();
    expect(screen.getByText('2 Tage in Folge')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Heutigen Auftrag starten' })).toBeTruthy();
  });
});

describe('DailyCard', () => {
  it('asks the generator for the brief of the local date, and survives a refusing one', () => {
    const generate = vi.fn<GenerateCommission>(() => BRIEF);
    render(<DailyCard onStart={vi.fn()} now={() => new Date(2026, 10, 29, 21, 0)} generate={generate} />);
    expect(generate).toHaveBeenCalledWith(expect.any(Number), 2, { daily: '2026-11-29' });
    cleanup();
    const refusing: GenerateCommission = () => {
      throw new Error('not yet');
    };
    render(<DailyCard onStart={vi.fn()} now={() => new Date(2026, 10, 29)} generate={refusing} />);
    expect(screen.getByText('Today’s brief isn’t ready yet.')).toBeTruthy();
  });
});

describe('DailyCard at midnight', () => {
  it('times the turn of the local date', () => {
    expect(msToNextLocalMidnight(new Date(2026, 10, 29, 23, 59, 0))).toBe(60_500);
    expect(msToNextLocalMidnight(new Date(2026, 10, 29, 23, 59, 59, 900))).toBe(1_000);
  });

  it('offers the new day’s brief once the date turns, with one timer, cleared on unmount', () => {
    vi.useFakeTimers();
    try {
      let clock = new Date(2026, 10, 29, 23, 59, 0);
      const generate = vi.fn<GenerateCommission>((seed, _level, options = {}) => ({ ...BRIEF, seed, ...(options.daily ? { daily: options.daily } : {}) }));
      const view = render(<DailyCard onStart={vi.fn()} now={() => clock} generate={generate} />);
      expect(generate).toHaveBeenLastCalledWith(expect.any(Number), 2, { daily: '2026-11-29' });
      expect(vi.getTimerCount()).toBe(1);
      clock = new Date(2026, 10, 30, 0, 0, 1);
      act(() => {
        vi.advanceTimersByTime(60_500);
      });
      expect(generate).toHaveBeenLastCalledWith(expect.any(Number), 2, { daily: '2026-11-30' });
      expect(vi.getTimerCount()).toBe(1);
      view.unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('DailyResultCard (#1027)', () => {
  it('shows the result and shares the house with it, once per tap', async () => {
    let finish: () => void = () => {};
    const share = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const onDone = vi.fn();
    const layout = makeLayout();
    render(<DailyResultCard result={RESULT} layout={layout} topReason="The kitchen is a long walk from the table." streak={2} share={share} onDone={onDone} />);
    expect(screen.getByRole('img', { name: '2 of 3 stars' })).toBeTruthy();
    expect(screen.getByText('74')).toBeTruthy();
    expect(screen.getByText('$1,250')).toBeTruthy();
    expect(screen.getByText('The kitchen is a long walk from the table.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Share result' }));
    fireEvent.click(screen.getByRole('button', { name: 'Share result' }));
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith(layout, RESULT);
    await act(async () => finish());
    fireEvent.click(screen.getByRole('button', { name: 'Share result' }));
    expect(share).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('compares with the score to beat of the same day only', () => {
    act(() => setScoreToBeat({ ...RESULT, score: 70 }));
    render(<DailyResultCard result={RESULT} layout={makeLayout()} streak={0} onDone={vi.fn()} />);
    expect(screen.getByText('You beat the score to beat: 70.')).toBeTruthy();
    cleanup();
    render(<DailyResultCard result={RESULT} layout={makeLayout()} streak={0} toBeat={{ ...RESULT, stars: 3, score: 60 }} onDone={vi.fn()} />);
    expect(screen.getByText('Not quite: the score to beat was 60.')).toBeTruthy();
    cleanup();
    render(<DailyResultCard result={RESULT} layout={makeLayout()} streak={0} toBeat={{ ...RESULT, date: '2026-11-28' }} onDone={vi.fn()} />);
    expect(screen.queryByText(/score to beat/)).toBeNull();
  });
});

describe('the tour’s score to beat (#1027)', () => {
  const props = { name: 'Daily house', walking: false, plan: false, onTogglePlan: vi.fn(), onWalk: vi.fn(), onKeepCopy: vi.fn(), onBuildOwn: vi.fn() };

  it('shows nothing for a plain link', () => {
    render(<TourBanner {...props} />);
    expect(screen.queryByText('Score to beat')).toBeNull();
  });

  it('shows the linked result under the name', () => {
    act(() => setScoreToBeat({ ...RESULT, date: '2020-01-02' }));
    render(<TourBanner {...props} />);
    expect(screen.getByText('Score to beat')).toBeTruthy();
    expect(screen.getByText('Score 74 · $1,250 left')).toBeTruthy();
    expect(screen.getByText('To beat: score 74 · $1,250 left')).toBeTruthy();
    expect(screen.getByText(/^Daily brief of /)).toBeTruthy();
  });
});
