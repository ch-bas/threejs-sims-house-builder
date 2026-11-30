// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { resetAppModeForTests, setAppMode } from '../lib/career/app-mode';
import { MAIN_MODE_KEY, noteSwitchedHouse, resetModeGuardForTests, setShownMode } from '../lib/career/mode-guard';
import { commitModeSwitch, readParkedHouse, resetModeHousesForTests } from '../lib/career/mode-houses';
import { loadLayout, noteEditorCrashed } from '../lib/persistence';
import { useLayoutPersistence } from './use-layout-persistence';
import type { RoomLayout } from '../lib/types';

// #1036: the editor crashes while the incoming house first draws. The crash
// flush must never write the outgoing house under the new mode's stamp.

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override render(): ReactNode {
    return this.state.failed ? <ErrorScreen /> : this.props.children;
  }
}

function ErrorScreen(): JSX.Element {
  useState(noteEditorCrashed);
  return <p>crashed</p>;
}

function Scene({ layout }: { layout: RoomLayout }): JSX.Element {
  useEffect(() => {
    if (layout.name === 'GAME-HOUSE') throw new Error('first draw crashed');
  }, [layout]);
  return <span />;
}

const DEBOUNCE = 50;

function Editor({ layout }: { layout: RoomLayout }): JSX.Element {
  useLayoutPersistence({ layout, onHydrate: () => {}, debounceMs: DEBOUNCE });
  return <Scene layout={layout} />;
}

describe('a crash right after a mode switch (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
    resetModeHousesForTests();
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('flushes the incoming house, never the outgoing one under the new stamp', () => {
    const home = makeLayout({ id: 'house-home', name: 'HOME-HOUSE', width: 9 });
    const game = makeLayout({ id: 'house-game', name: 'GAME-HOUSE', width: 7 });
    setAppMode('home');
    setShownMode('home');
    const view = render(
      <Boundary>
        <Editor layout={home} />
      </Boundary>
    );
    // An edit of the home still in the debounce window when the switch comes.
    const edited = { ...home, name: 'HOME-HOUSE, edited' };
    view.rerender(
      <Boundary>
        <Editor layout={edited} />
      </Boundary>
    );
    act(() => {
      vi.advanceTimersByTime(DEBOUNCE);
    });
    expect(commitModeSwitch('home', 'game', edited, game).ok).toBe(true);
    noteSwitchedHouse(game);
    // The incoming house crashes the editor as it first draws.
    view.rerender(
      <Boundary>
        <Editor layout={game} />
      </Boundary>
    );
    act(() => {
      vi.runOnlyPendingTimers();
    });
    expect(view.container.textContent).toBe('crashed');
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('game');
    expect(loadLayout()?.name).toBe('GAME-HOUSE');
    expect(readParkedHouse('home')?.name).toBe('HOME-HOUSE, edited');
  });
});
