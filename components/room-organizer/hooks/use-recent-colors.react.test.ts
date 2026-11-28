// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import { useRecentColors } from './use-recent-colors';

const KEY = 'standalone-room-organizer-recent-colors';

describe('recent colours and the shared-link tour', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTourPhaseForTests();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.location.hash = '';
    resetTourPhaseForTests();
  });

  it('writes nothing to storage during a tour, and stores the list once the tour ends', () => {
    window.location.hash = '#layout=2.abc';
    const set = vi.spyOn(Storage.prototype, 'setItem');
    const { result } = renderHook(() => useRecentColors());
    act(() => result.current.pushColor('#AABBCC'));
    expect(result.current.recent).toEqual(['#aabbcc']);
    expect(set).not.toHaveBeenCalled();
    act(() => setTourPhase('kept'));
    expect(localStorage.getItem(KEY)).toBe('["#aabbcc"]');
  });

  it('stores picks outside a tour', () => {
    const { result } = renderHook(() => useRecentColors());
    act(() => result.current.pushColor('#112233'));
    expect(localStorage.getItem(KEY)).toBe('["#112233"]');
  });
});
