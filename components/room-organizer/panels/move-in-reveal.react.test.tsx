// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEditorViewStore, type EditorViewStore } from '../hooks/editor-view-store';
import { resetFirstStepsForTests, useCareerStepsDone } from '../hooks/use-first-steps';
import { finishMoveIn, playMoveIn, resetMoveInRevealForTests, useMoveInArrival, useMoveInReveal } from '../hooks/use-move-in-reveal';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { MoveInReveal } from './move-in-reveal';
import type { Commission, MoveInResult } from '../lib/career/types';
import type { SoundCue } from '../lib/sounds';

const COMMISSION: Commission = {
  id: 'c-1029-1',
  seed: 1029,
  level: 1,
  householdKey: 'solo',
  residents: [
    { id: 'r0', nameKey: 'ada', age: 31, traits: ['cook'] },
    { id: 'r1', nameKey: 'ben', age: 33, traits: [] },
  ],
  lot: { kind: 'starter', width: 6, depth: 5, floors: 1 },
  budget: 3000,
  fee: 500,
  wishes: ['kitchenWithWorktop', 'readingCorner'],
  quick: true,
};

const RESULT: MoveInResult = {
  stars: 2,
  score: 64,
  wishes: [
    { id: 'kitchenWithWorktop', met: true },
    { id: 'readingCorner', met: false },
  ],
  findings: [
    { kind: 'daylight', tone: 'good', weight: 10, params: {} },
    { kind: 'longWalkToToilet', tone: 'bad', weight: -6, params: {}, residentId: 'r1' },
  ],
  events: [
    { hour: 7.1, residentId: 'r0', what: 'woke' },
    { hour: 12, residentId: 'r1', what: 'ateStanding' },
    { hour: 13, residentId: 'r1', what: 'said', finding: { kind: 'longWalkToToilet', tone: 'bad', weight: -6, params: {} } },
  ],
  leftover: 250,
};

let cues: SoundCue[] = [];
let store: EditorViewStore;

function Harness(): JSX.Element {
  const renderer = useRef(null);
  const scene = useRef(null);
  const camera = useRef(null);
  const controls = useRef(null);
  useMoveInReveal({ viewStore: store, rendererRef: renderer, sceneRef: scene, cameraRef: camera, controlsRef: controls, invalidate: () => {}, playCue: (cue) => cues.push(cue) });
  const arrival = useMoveInArrival();
  const steps = useCareerStepsDone();
  return (
    <>
      <MoveInReveal />
      <output data-testid="arrival">{arrival ? `${arrival.count}@${arrival.at.z.toFixed(1)}` : 'none'}</output>
      <output data-testid="steps">{[...steps].sort().join(',')}</output>
    </>
  );
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('the move-in reveal (#1030)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    resetFirstStepsForTests();
    resetMoveInRevealForTests();
    cues = [];
    store = createEditorViewStore(makeViewSettings({ timeOfDay: 10, view2D: true, weather: 'clear', wallDisplay: 'down' }));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('plays nothing without an editor to drive it', () => {
    expect(playMoveIn({ commission: COMMISSION, result: RESULT })).toBe(false);
  });

  it('takes the view, brings the household in, plays the day, lands the stars and gives the view back', () => {
    const onDone = vi.fn();
    render(<Harness />);
    let started = false;
    act(() => {
      started = playMoveIn({ commission: COMMISSION, result: RESULT, texts: { household: () => 'The Okafors', resident: (r) => (r.id === 'r0' ? 'Ada' : 'Ben') }, onDone });
    });
    expect(started).toBe(true);
    // A second hand-over waits for this one.
    expect(playMoveIn({ commission: COMMISSION, result: RESULT })).toBe(false);
    expect(store.getState().gameMode).toBe('live');
    expect(store.getState().view.view2D).toBe(false);
    expect(screen.getByRole('heading').textContent).toBe('Move-in day: The Okafors');
    expect(screen.getByText('They’re at the front door…')).toBeTruthy();
    // Walls up for the arrival: the front door shows.
    expect(store.getState().view.wallDisplay).toBe('up');
    expect(screen.getByTestId('arrival').textContent).toBe('none');

    // The glide, then the household at the door with a chime, at 07:00.
    advance(1000);
    expect(screen.getByTestId('arrival').textContent).toBe('2@-4.9');
    expect(cues).toEqual(['success']);
    expect(store.getState().view.timeOfDay).toBe(7);

    // Into the day: the lines follow the clock.
    advance(12_000);
    expect(store.getState().view.timeOfDay).toBeGreaterThan(12);
    // The day is seen with the walls as the player had them.
    expect(store.getState().view.wallDisplay).toBe('down');
    expect(screen.getByText('Ada woke up.')).toBeTruthy();
    expect(screen.getByText('Ben ate standing up.')).toBeTruthy();
    expect(screen.getByText('Ben: “Something that bothered them.”')).toBeTruthy();

    // The rating: two stars, a cue each, then the reasons and the wishes.
    advance(12_000);
    expect(screen.getByRole('img', { name: '2 of 3 stars' })).toBeTruthy();
    advance(6000);
    expect(cues).toEqual(['success', 'place', 'place']);
    expect(screen.getByText('Something they liked.')).toBeTruthy();
    expect(screen.getByText('Wish 2')).toBeTruthy();
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(document.activeElement).toBe(next);

    fireEvent.click(next);
    expect(onDone).toHaveBeenCalledWith(RESULT);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByTestId('arrival').textContent).toBe('none');
    // The view it found: 2D, the hour, Design.
    expect(store.getState().gameMode).toBe('build');
    expect(store.getState().view.view2D).toBe(true);
    expect(store.getState().view.timeOfDay).toBe(10);
    expect(store.getState().view.wallDisplay).toBe('down');
    expect(screen.getByTestId('steps').textContent).toBe('handOver,rated');
  });

  it('Skip goes straight to the rating', () => {
    render(<Harness />);
    act(() => {
      playMoveIn({ commission: COMMISSION, result: RESULT });
    });
    advance(1000);
    fireEvent.click(screen.getByRole('button', { name: 'Skip to the rating' }));
    advance(300);
    expect(store.getState().view.timeOfDay).toBe(23);
    expect(screen.getByText('Their rating')).toBeTruthy();
    advance(5000);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
    act(() => finishMoveIn());
  });

  it('reduced motion: no glide, and every star lands at once with one cue', () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      render(<Harness />);
      act(() => {
        playMoveIn({ commission: COMMISSION, result: RESULT });
      });
      advance(200);
      expect(screen.getByTestId('arrival').textContent).toBe('2@-4.9');
      fireEvent.click(screen.getByRole('button', { name: 'Skip to the rating' }));
      advance(300);
      expect(cues).toEqual(['success', 'place']);
      expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
      act(() => finishMoveIn());
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it('a house loaded over it ends the reveal without settling', () => {
    const onDone = vi.fn();
    const { unmount } = render(<Harness />);
    act(() => {
      playMoveIn({ commission: COMMISSION, result: RESULT, onDone });
    });
    advance(1000);
    unmount();
    expect(onDone).not.toHaveBeenCalled();
    expect(store.getState().gameMode).toBe('build');
  });
});
