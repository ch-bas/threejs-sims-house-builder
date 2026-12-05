// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { SelectionProvider, type SelectionContextValue } from '../contexts/selection-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { COZY_FINISHED_KEY, clearCozyPhotoMoment, isCozyPhotoMoment, resetCozyFinishedCache, setCozyPhotoMoment } from '../lib/cozy-finished';
import { COZY_PROMPT_LIST, cozyLayout, cozyPromptById } from '../lib/cozy-prompts';
import { isPhotoMode, leavePhotoMode } from '../lib/photo-mode';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import { CozyPromptCard } from './cozy-prompt-card';
import { CozyPromptsPanel } from './cozy-prompts-panel';
import { PhotoBar } from './photo-bar';
import type { RoomLayout } from '../lib/types';

const calls: string[] = [];

vi.mock('../lib/restore-point', async (original) => {
  const actual = await original<typeof import('../lib/restore-point')>();
  return {
    ...actual,
    snapshotBeforeReplace: () => {
      calls.push('snapshot');
    },
  };
});

vi.mock('../hooks/use-achievements', async (original) => {
  const actual = await original<typeof import('../hooks/use-achievements')>();
  return {
    ...actual,
    markLayoutLoaded: () => {
      calls.push('markLoaded');
    },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  calls.length = 0;
  localStorage.clear();
  resetTourPhaseForTests();
  setTourPhase('none');
  resetCozyFinishedCache();
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  leavePhotoMode();
  clearCozyPhotoMoment();
  resetTourPhaseForTests();
});

function renderWith(layout: RoomLayout, ui: JSX.Element, applied: RoomLayout[] = []) {
  const editor = {
    layout,
    activeFloor: layout.floors[0],
    activeFloorIndex: 0,
    collidingIds: new Set<string>(),
    isReady: true,
    playCue: vi.fn(),
    actions: {
      applyLayout: (next: RoomLayout) => {
        calls.push('apply');
        applied.push(next);
      },
    },
    history: {
      commitNow: () => {
        calls.push('commit');
      },
    },
  } as unknown as RoomEditorContextValue;
  const selection = { selectOnly: vi.fn() } as unknown as SelectionContextValue;
  const store = createEditorViewStore(makeViewSettings());
  render(
    <EditorViewProvider store={store}>
      <RoomEditorProvider value={editor}>
        <SelectionProvider value={selection}>{ui}</SelectionProvider>
      </RoomEditorProvider>
    </EditorViewProvider>
  );
  return store;
}

describe('cosy prompts panel (#1124)', () => {
  it('lists every prompt and tells them apart from the challenges', () => {
    renderWith(makeLayout(), <CozyPromptsPanel />);
    expect(screen.getByText('Cosy prompts')).toBeTruthy();
    expect(screen.getByText(/no money, no stars, no clock/)).toBeTruthy();
    expect(screen.getByText(/Challenges, above, have funds and goals/)).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(COZY_PROMPT_LIST.length);
    expect(screen.getByText('0 of 10 finished')).toBeTruthy();
  });

  it('starts a prompt through the whole-house load path, in order', async () => {
    const applied: RoomLayout[] = [];
    renderWith(makeLayout(), <CozyPromptsPanel />, applied);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Home office/ }));
    });
    expect(calls).toEqual(['snapshot', 'commit', 'apply', 'markLoaded']);
    expect(applied[0]).toEqual(cozyLayout(cozyPromptById('home-office')!));
    expect(screen.getByRole('status').textContent).toContain('Started “Home office”.');
  });

  it('marks finished prompts', () => {
    localStorage.setItem(COZY_FINISHED_KEY, '["guest-room"]');
    resetCozyFinishedCache();
    renderWith(makeLayout(), <CozyPromptsPanel />);
    expect(screen.getByRole('button', { name: /Guest room/ }).textContent).toContain('Finished');
    expect(screen.getByRole('button', { name: /Home office/ }).textContent).not.toContain('Finished');
    expect(screen.getByText('1 of 10 finished')).toBeTruthy();
  });
});

describe('cosy prompt checklist (#1124)', () => {
  it('shows the wishes, softly, and no money', () => {
    renderWith(cozyLayout(cozyPromptById('tiny-bathroom')!), <CozyPromptCard />);
    expect(screen.getByText('Tiny bathroom')).toBeTruthy();
    expect(screen.getByText(/No money, no stars, no clock/)).toBeTruthy();
    expect(screen.getByText('A toilet')).toBeTruthy();
    expect(screen.getByLabelText('0 of 4 wishes ticked')).toBeTruthy();
    // "I'm done" never waits for the wishes: nothing can fail.
    expect((screen.getByRole('button', { name: 'I’m done: take a photo' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('finishing remembers the prompt and opens photo mode on the album, the room framed', () => {
    const onFit = vi.fn();
    renderWith(cozyLayout(cozyPromptById('tiny-bathroom')!), <CozyPromptCard onFit={onFit} />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'I’m done: take a photo' }));
    });
    expect(isPhotoMode()).toBe(true);
    expect(onFit).toHaveBeenCalledTimes(1);
    expect(isCozyPhotoMoment()).toBe(true);
    expect(localStorage.getItem(COZY_FINISHED_KEY)).toBe('["tiny-bathroom"]');
    expect(screen.getByText('Finished. Keep decorating if you like.')).toBeTruthy();
    // A load earned nothing, and finishing loads nothing.
    expect(calls).toEqual([]);
  });

  it('in a tour, finishing writes nothing', () => {
    setTourPhase('touring');
    resetCozyFinishedCache();
    renderWith(cozyLayout(cozyPromptById('guest-room')!), <CozyPromptCard />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'I’m done: take a photo' }));
    });
    expect(localStorage.getItem(COZY_FINISHED_KEY)).toBeNull();
    expect(isPhotoMode()).toBe(true);
  });

  it('from the plan, the scene comes back before photo mode', async () => {
    const store = renderWith(cozyLayout(cozyPromptById('guest-room')!), <CozyPromptCard />);
    act(() => {
      store.getState().actions.toggle('view2D');
    });
    expect(store.getState().view.view2D).toBe(true);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'I’m done: take a photo' }));
    });
    expect(store.getState().view.view2D).toBe(false);
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    });
    expect(isPhotoMode()).toBe(true);
  });
});

describe('the photo moment (#1124)', () => {
  const bar = () => (
    <PhotoBar onTake={() => Promise.resolve()} onKeep={() => Promise.resolve({ kind: 'cancelled' })} houseId="house-1" houseName="Tiny bathroom" onDone={vi.fn()} />
  );

  it('opens the shutter on the album: the hint asks, Save to album has focus', () => {
    setCozyPhotoMoment();
    render(bar());
    expect(screen.getByText('Lovely. Save a shot to the album?')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Save to album');
  });

  it('opens an ordinary shutter on Take photo', () => {
    render(bar());
    expect(screen.getByText('Frame the shot')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Take photo');
  });
});
