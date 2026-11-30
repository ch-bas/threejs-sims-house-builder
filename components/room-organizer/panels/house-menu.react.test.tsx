// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layoutStore } from '../hooks/use-layout-store';
import { resetAppModeForTests, setAppMode } from '../lib/career/app-mode';
import { MAIN_MODE_KEY, resetModeGuardForTests, setShownMode } from '../lib/career/mode-guard';
import { HouseMenuCard } from './house-menu';

vi.mock('../contexts', () => ({
  useRoomEditor: () => ({ actions: layoutStore.getState().actions, history: { commitNow: () => {}, clear: () => {} }, playCue: () => {} }),
  useSelection: () => ({ selectOnly: () => {} }),
}));
vi.mock('./language-picker', () => ({ LanguageSelect: () => null }));
vi.mock('../hooks/use-exploring', () => ({ useExploring: () => false, notWhileExploring: () => 'Not while exploring' }));

const pressed = (name: RegExp): string | null => screen.getByRole('button', { name }).getAttribute('aria-pressed');

describe('the house menu marks the mode of the house on screen (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
  });
  afterEach(() => cleanup());

  it('marks the stored mode in a tab that is up to date', () => {
    setAppMode('home');
    setShownMode('home');
    render(<HouseMenuCard />);
    expect(pressed(/^Home builder/)).toBe('true');
    expect(pressed(/^Game/)).toBe('false');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('keeps marking the game in a stale tab still showing the game house after another tab switched', () => {
    // Another tab switched to the home builder and stamped the save.
    setAppMode('home');
    window.localStorage.setItem(MAIN_MODE_KEY, 'home');
    // This tab still shows its game house.
    setShownMode('game');
    render(<HouseMenuCard />);
    expect(screen.getByRole('note').textContent).toMatch(/Another tab switched modes/);
    expect(pressed(/^Game/)).toBe('true');
    expect(pressed(/^Home builder/)).toBe('false');
  });
});
