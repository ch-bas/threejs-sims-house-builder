// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { SelectionProvider, type SelectionContextValue } from '../contexts/selection-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { layoutStore } from '../hooks/use-layout-store';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { registerSaveFlush, type SaveFlushOutcome } from '../lib/career/mode-guard';
import { DESIGN_OPTIONS_KEY, actAsTabForTests, listOptions, makeOption } from '../lib/design-options';
import { subscribeNotices, type Notice } from '../lib/editor-notices';
import { saveLayout } from '../lib/persistence';
import { DesignOptionsPanel } from './design-options-panel';
import type { RoomLayout } from '../lib/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MAIN_KEY = 'standalone-room-organizer-layout';

/** What happened, in order: the flush, each write to the options, the cue, the load. */
let steps: string[] = [];
let notices: Notice[] = [];
let stopNotices: () => void = () => undefined;

beforeEach(() => {
  steps = [];
  notices = [];
  stopNotices = subscribeNotices((notice) => notices.push(notice));
  // The plan thumbnails draw nothing here (jsdom has no 2D canvas).
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  stopNotices();
  registerSaveFlush(null);
  vi.restoreAllMocks();
  actAsTabForTests('default');
  window.localStorage.clear();
});

/** Option B open and edited (its edit in the main save), A beside it. */
function optionBEdited(): RoomLayout {
  makeOption(makeLayout({ id: 'house-1', name: 'A house' }));
  const b = makeLayout({ id: 'house-1', name: 'B work', floors: [makeFloor({ items: [makeItem({ id: 'b-work', position: { x: 0, z: 0 } })] })] });
  expect(saveLayout(b).ok).toBe(true);
  act(() => {
    layoutStore.setState({ layout: b, activeFloorIndex: 0 });
  });
  return b;
}

function renderPanel(layout: RoomLayout, flush: SaveFlushOutcome) {
  registerSaveFlush(() => {
    steps.push(`flush:${flush}`);
    return flush;
  });
  const actions = { applyLayout: vi.fn(() => steps.push('load')) };
  const history = { commitNow: vi.fn(() => steps.push('commit-history')), clear: vi.fn() };
  const playCue = vi.fn((cue: string) => steps.push(`cue:${cue}`));
  const editor = { layout, activeFloor: layout.floors[0], activeFloorIndex: 0, actions, history, isReady: true, playCue } as unknown as RoomEditorContextValue;
  const selection = { selectOnly: vi.fn() } as unknown as SelectionContextValue;
  const store = createEditorViewStore(makeViewSettings());
  store.getState().actions.setGameMode('build');
  render(
    <EditorViewProvider store={store}>
      <RoomEditorProvider value={editor}>
        <SelectionProvider value={selection}>
          <DesignOptionsPanel />
        </SelectionProvider>
      </RoomEditorProvider>
    </EditorViewProvider>
  );
  return { actions, history, playCue };
}

/** Writes to the options key fail with `failure` from here on. */
function optionsWritesFail(failure: DOMException): void {
  const original = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (key === DESIGN_OPTIONS_KEY) {
      steps.push('write-options');
      throw failure;
    }
    original.call(this, key, value);
  });
}

describe('opening a design option when the open one cannot be stored (#1164)', () => {
  it('flushes, tries to store the open option, then refuses with the reason and the cue; nothing loads', async () => {
    const b = optionBEdited();
    const mainBefore = window.localStorage.getItem(MAIN_KEY);
    const optionsBefore = window.localStorage.getItem(DESIGN_OPTIONS_KEY);
    const { actions, history, playCue } = renderPanel(b, 'saved');
    optionsWritesFail(new DOMException('QuotaExceededError', 'QuotaExceededError'));
    fireEvent.click(screen.getByRole('button', { name: 'Open option A' }));
    await waitFor(() => expect(playCue).toHaveBeenCalled());
    expect(steps).toEqual(['flush:saved', 'write-options', 'cue:refused']);
    expect(screen.getByRole('alert').textContent).toBe('There is no room left to keep another option. Free some space in Storage & backup.');
    // One reason: the panel's line, no toast beside it.
    expect(notices).toEqual([]);
    expect(actions.applyLayout).not.toHaveBeenCalled();
    expect(history.commitNow).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(window.localStorage.getItem(MAIN_KEY)).toBe(mainBefore);
    expect(window.localStorage.getItem(DESIGN_OPTIONS_KEY)).toBe(optionsBefore);
    expect(listOptions('house-1').find((option) => option.active)?.letter).toBe('B');
  });

  it('a pending edit that cannot be saved refuses before anything is stored', async () => {
    const b = optionBEdited();
    const { actions, playCue } = renderPanel(b, 'failed');
    optionsWritesFail(new DOMException('SecurityError', 'SecurityError'));
    fireEvent.click(screen.getByRole('button', { name: 'Open option A' }));
    await waitFor(() => expect(playCue).toHaveBeenCalled());
    expect(steps).toEqual(['flush:failed', 'cue:refused']);
    expect(screen.getByRole('alert').textContent).toBe('The house couldn’t be saved, so the option wasn’t opened.');
    expect(actions.applyLayout).not.toHaveBeenCalled();
  });

  it('with storage working, the same click stores, commits history and loads option A', async () => {
    const b = optionBEdited();
    const { actions, playCue } = renderPanel(b, 'saved');
    fireEvent.click(screen.getByRole('button', { name: 'Open option A' }));
    await waitFor(() => expect(actions.applyLayout).toHaveBeenCalled());
    expect(steps).toEqual(['flush:saved', 'commit-history', 'load']);
    expect(playCue).not.toHaveBeenCalled();
  });
});
