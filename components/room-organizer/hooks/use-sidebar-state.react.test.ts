// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyBriefStarted } from './commission-offers-store';
import { useSidebarState } from './use-sidebar-state';

function matchMediaReturning(matches: boolean): void {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
}

describe('useSidebarState', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts closed, opens and closes, with a stable collapse', () => {
    const { result, rerender } = renderHook(() => useSidebarState());
    expect(result.current.sidebarCollapsed).toBe(true);
    const collapse = result.current.collapseSidebar;
    act(() => result.current.setSidebarCollapsed(false));
    expect(result.current.sidebarCollapsed).toBe(false);
    act(() => result.current.collapseSidebar());
    expect(result.current.sidebarCollapsed).toBe(true);
    rerender();
    expect(result.current.collapseSidebar).toBe(collapse);
  });

  it('a started brief folds the drawer away on a phone only', () => {
    matchMediaReturning(false);
    const { result } = renderHook(() => useSidebarState());
    act(() => result.current.setSidebarCollapsed(false));
    act(() => notifyBriefStarted());
    expect(result.current.sidebarCollapsed).toBe(false);
    matchMediaReturning(true);
    act(() => notifyBriefStarted());
    expect(result.current.sidebarCollapsed).toBe(true);
  });
});
