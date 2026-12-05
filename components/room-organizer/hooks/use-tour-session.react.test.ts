// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { createEditorViewStore } from './editor-view-store';
import { useTourSession, type UseTourSessionOptions } from './use-tour-session';
import type { TourPhase } from '../lib/tour-session';

const mocks = vi.hoisted(() => ({
  phase: 'none' as TourPhase,
  seen: '1.0.0' as string | null,
  offersWhatsNew: vi.fn(() => true),
  offerWhatsNew: vi.fn(),
  settleSeenVersion: vi.fn(),
}));

vi.mock('./use-tour-phase', () => ({ useTourPhase: () => mocks.phase }));
vi.mock('./use-whats-new', () => ({ offerWhatsNew: mocks.offerWhatsNew }));
vi.mock('../lib/app-version', () => ({
  APP_VERSION: '9.9.9',
  versionSeenBefore: () => mocks.seen,
  offersWhatsNew: mocks.offersWhatsNew,
  settleSeenVersion: mocks.settleSeenVersion,
}));

function setup(overrides: Partial<UseTourSessionOptions> = {}) {
  const viewStore = createEditorViewStore(makeViewSettings());
  const options: UseTourSessionOptions = {
    viewStore,
    keepTourCopy: vi.fn(),
    playCue: vi.fn(),
    selectOnly: vi.fn(),
    setSelectedWall: vi.fn(),
    isReturningVisit: () => true,
    ...overrides,
  };
  const hook = renderHook((props: UseTourSessionOptions) => useTourSession(props), { initialProps: options });
  return { ...hook, options, viewStore };
}

describe('useTourSession', () => {
  beforeEach(() => {
    mocks.phase = 'none';
    mocks.offersWhatsNew.mockReset().mockReturnValue(true);
    mocks.offerWhatsNew.mockClear();
    mocks.settleSeenVersion.mockClear();
  });

  it("offers What's new to a returning player outside a tour", () => {
    setup();
    expect(mocks.offersWhatsNew).toHaveBeenCalledWith('1.0.0', '9.9.9', true);
    expect(mocks.offerWhatsNew).toHaveBeenCalledWith('1.0.0');
    expect(mocks.settleSeenVersion).not.toHaveBeenCalled();
  });

  it('stamps the seen version when there is nothing to tell, and writes nothing in a tour', () => {
    mocks.offersWhatsNew.mockReturnValue(false);
    setup();
    expect(mocks.settleSeenVersion).toHaveBeenCalledTimes(1);
    mocks.settleSeenVersion.mockClear();
    mocks.phase = 'touring';
    setup();
    expect(mocks.settleSeenVersion).not.toHaveBeenCalled();
    expect(mocks.offerWhatsNew).not.toHaveBeenCalled();
  });

  it('a tour holds EXPLORE, and its end leaves the walk for DESIGN', () => {
    mocks.phase = 'touring';
    const { viewStore, rerender, options, result } = setup();
    expect(result.current.touring).toBe(true);
    // A tour session's store opens in EXPLORE (room-organizer).
    act(() => viewStore.getState().actions.setGameMode('live'));
    act(() => viewStore.getState().actions.setGameMode('build'));
    expect(viewStore.getState().gameMode).toBe('live');
    act(() => viewStore.getState().actions.setView((v) => ({ ...v, walkthroughMode: true })));
    mocks.phase = 'kept';
    rerender({ ...options });
    expect(viewStore.getState().gameMode).toBe('build');
    expect(viewStore.getState().view.walkthroughMode).toBe(false);
  });

  it('a visit that never toured keeps its mode', () => {
    const { viewStore, rerender, options } = setup();
    act(() => viewStore.getState().actions.setGameMode('live'));
    rerender({ ...options });
    expect(viewStore.getState().gameMode).toBe('live');
  });

  it("the banner's Walk through clears the selection and walks in 3D; Keep a copy passes the cue", () => {
    mocks.phase = 'touring';
    const { result, options, viewStore } = setup();
    act(() => viewStore.getState().actions.setView((v) => ({ ...v, view2D: true })));
    act(() => result.current.walk());
    expect(options.selectOnly).toHaveBeenCalledWith(null);
    expect(options.setSelectedWall).toHaveBeenCalledWith(null);
    expect(viewStore.getState().view).toEqual(expect.objectContaining({ view2D: false, walkthroughMode: true }));
    act(() => result.current.togglePlan());
    expect(viewStore.getState().view.view2D).toBe(true);
    result.current.keepCopy();
    expect(options.keepTourCopy).toHaveBeenCalledWith(options.playCue);
  });
});
