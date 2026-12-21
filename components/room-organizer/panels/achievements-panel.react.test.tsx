// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../lib/achievements';
import { resetAppModeForTests, setAppMode, setShowAllTools } from '../lib/career/app-mode';
import { AchievementsPanel } from './achievements-panel';

const MAIN = ACHIEVEMENTS.filter((achievement) => achievement.challengeId === undefined);
const WIFI = ACHIEVEMENTS.find((achievement) => achievement.id === 'wifi-everywhere')!;

describe('the achievements list in game mode (#1134)', () => {
  afterEach(() => {
    cleanup();
    resetAppModeForTests();
    localStorage.clear();
  });

  it('leaves out Wi-Fi Everywhere while the Wi-Fi tools are hidden, and counts without it', () => {
    act(() => {
      setAppMode('game');
    });
    render(<AchievementsPanel unlocked={new Set()} />);
    expect(screen.queryByText(WIFI.name)).toBeNull();
    expect(screen.getByText(`0/${MAIN.length - 1}`)).toBeTruthy();
  });

  it('lists it again with every tool shown, and keeps it once earned', () => {
    act(() => {
      setAppMode('game');
      setShowAllTools(true);
    });
    const { unmount } = render(<AchievementsPanel unlocked={new Set()} />);
    expect(screen.getByText(WIFI.name)).toBeTruthy();
    unmount();
    act(() => {
      setShowAllTools(false);
    });
    render(<AchievementsPanel unlocked={new Set([WIFI.id])} />);
    expect(screen.getByText(WIFI.name)).toBeTruthy();
    expect(screen.getByText(`1/${MAIN.length}`)).toBeTruthy();
  });

  it('exposes the scrolling achievements list as a named, keyboard-focusable region (#1280)', () => {
    render(<AchievementsPanel unlocked={new Set()} />);
    const region = screen.getByRole('region', { name: 'Achievements' });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.className).toContain('overflow-y-auto');
    expect(region.className).toContain('focus-visible:ring-2');
    expect(region.querySelector('ul')).not.toBeNull();
  });
});
