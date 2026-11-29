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

  it('never writes the list it loaded back over a pick another tab stored during the tour', () => {
    localStorage.setItem(KEY, '["#123456"]');
    window.location.hash = '#layout=2.abc';
    renderHook(() => useRecentColors());
    // Another tab picks a colour while this one shows the tour.
    localStorage.setItem(KEY, '["#abcdef","#123456"]');
    act(() => setTourPhase('kept'));
    expect(localStorage.getItem(KEY)).toBe('["#abcdef","#123456"]');
  });

  it('writes nothing on an ordinary load', () => {
    localStorage.setItem(KEY, '["#123456"]');
    const set = vi.spyOn(Storage.prototype, 'setItem');
    renderHook(() => useRecentColors());
    expect(set).not.toHaveBeenCalled();
  });

  it('stores picks outside a tour', () => {
    const { result } = renderHook(() => useRecentColors());
    act(() => result.current.pushColor('#112233'));
    expect(localStorage.getItem(KEY)).toBe('["#112233"]');
  });
});
