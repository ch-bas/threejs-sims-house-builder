// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { SelectionProvider, type SelectionContextValue } from '../contexts/selection-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { layoutStore } from '../hooks/use-layout-store';
import { autoAnswerConfirms, type AutoAnswer } from '../lib/__testfixtures__/confirm';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { answerConfirm, cancelPendingConfirms, currentConfirm } from '../lib/confirm-dialog';
import { notifyWithUndo } from '../lib/editor-notices';
import { ActionsPanel } from './actions-panel';
import { StatusToastHost } from './status-toast';
import type { FloorLayout, InteriorWall, RoomLayout } from '../lib/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WALL: InteriorWall = { id: 'w', x1: 0, z1: 0, x2: 2, z2: 0 };

function house(walls: InteriorWall[]): RoomLayout {
  return makeLayout({
    floors: [makeFloor({ items: [makeItem({ id: 'a', category: 'seating', position: { x: 0, z: 0 } })], interiorWalls: walls })],
  });
}

/** The panel over a house that really loses what a clear removes, so its buttons go disabled. */
function Editor({ initial, notices = false }: { initial: RoomLayout; notices?: boolean }): JSX.Element {
  const [layout, setLayout] = useState(initial);
  const edit = (change: (floor: FloorLayout) => FloorLayout) => {
    const current = layoutStore.getState().layout;
    const next = { ...current, floors: current.floors.map(change) };
    layoutStore.setState({ layout: next, activeFloorIndex: 0 });
    setLayout(next);
  };
  const actions = {
    clearItems: () => edit((floor) => ({ ...floor, items: [] })),
    clearInteriorWalls: () => edit((floor) => ({ ...floor, interiorWalls: [] })),
    setLockAll: vi.fn(),
    replaceItems: vi.fn(),
  };
  const editor = {
    layout,
    activeFloor: layout.floors[0]!,
    activeFloorIndex: 0,
    actions,
    history: { commitNow: vi.fn(), undo: vi.fn() },
    isReady: true,
    playCue: vi.fn(),
  } as unknown as RoomEditorContextValue;
  const selection = { selectOnly: vi.fn(), setSelectedItemId: vi.fn(), setExtraSelectedIds: vi.fn() } as unknown as SelectionContextValue;
  const [store] = useState(() => {
    const view = createEditorViewStore(makeViewSettings());
    view.getState().actions.setGameMode('build');
    return view;
  });
  return (
    <EditorViewProvider store={store}>
      <RoomEditorProvider value={editor}>
        <SelectionProvider value={selection}>
          <ActionsPanel onImport={vi.fn(async () => false)} onExportGlb={vi.fn()} onShareLink={vi.fn()} />
        </SelectionProvider>
      </RoomEditorProvider>
      {notices && <StatusToastHost />}
    </EditorViewProvider>
  );
}

function open(walls: InteriorWall[] = [WALL], notices = false): void {
  const layout = house(walls);
  act(() => {
    layoutStore.setState({ layout, activeFloorIndex: 0 });
  });
  render(<Editor initial={layout} notices={notices} />);
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name: new RegExp(`${name}$`) });

/** Press the button as the keyboard does (a click that counts no presses), or as the mouse does. */
function press(target: HTMLButtonElement, how: 'keyboard' | 'mouse'): void {
  target.focus();
  fireEvent.click(target, { detail: how === 'keyboard' ? 0 : 1 });
}

/**
 * A confirmed clear disables the button that asked. Focus must not be left on
 * it (a browser then drops the keyboard to <body>).
 */
describe('focus after a confirmed clear', () => {
  let confirms: AutoAnswer | null = null;

  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    confirms?.stop();
    confirms = null;
    cancelPendingConfirms();
    cleanup();
  });

  it.each([
    ['Clear floor', 'Clear interior walls'],
    ['Clear interior walls', 'Clear floor'],
  ])('%s, confirmed by keyboard, hands focus to its neighbour %s', async (asker, neighbour) => {
    confirms = autoAnswerConfirms(true);
    open();
    press(button(asker), 'keyboard');
    await waitFor(() => expect(button(asker).disabled).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(button(neighbour)));
    expect(button(neighbour).disabled).toBe(false);
  });

  it('leaves the group when nothing in it is left to use', async () => {
    confirms = autoAnswerConfirms(true);
    open([]);
    press(button('Clear floor'), 'keyboard');
    await waitFor(() => expect(button('Clear floor').disabled).toBe(true));
    // Lock all and Clear interior walls are off too: the next control down.
    await waitFor(() => expect(document.activeElement).toBe(button('JSON')));
  });

  it('a cancelled question leaves focus on the button that asked', async () => {
    confirms = autoAnswerConfirms(false);
    open();
    press(button('Clear floor'), 'keyboard');
    await waitFor(() => expect(confirms?.asked).toHaveLength(1));
    await act(async () => {});
    expect(button('Clear floor').disabled).toBe(false);
    expect(document.activeElement).toBe(button('Clear floor'));
  });

  it('a mouse answer moves focus nowhere', async () => {
    confirms = autoAnswerConfirms(true);
    open();
    press(button('Clear floor'), 'mouse');
    await waitFor(() => expect(button('Clear floor').disabled).toBe(true));
    await act(async () => {});
    expect(document.activeElement).not.toBe(button('Clear interior walls'));
    expect(document.activeElement).not.toBe(button('JSON'));
  });

  it('goes by how the answer was given, not by how the question was asked', async () => {
    open();
    // Asked with the mouse, answered with Enter.
    press(button('Clear floor'), 'mouse');
    await waitFor(() => expect(currentConfirm()).not.toBeNull());
    fireEvent.keyDown(document.body, { key: 'Enter' });
    act(() => answerConfirm(currentConfirm()!.id, true));
    await waitFor(() => expect(document.activeElement).toBe(button('Clear interior walls')));
    cleanup();

    // Asked with the keyboard, answered with a click.
    open();
    press(button('Clear floor'), 'keyboard');
    await waitFor(() => expect(currentConfirm()).not.toBeNull());
    fireEvent.pointerDown(document.body);
    act(() => answerConfirm(currentConfirm()!.id, true));
    await waitFor(() => expect(button('Clear floor').disabled).toBe(true));
    await act(async () => {});
    expect(document.activeElement).not.toBe(button('Clear interior walls'));
  });

  it('never takes focus back from where the player has moved it', async () => {
    open();
    press(button('Clear floor'), 'keyboard');
    await waitFor(() => expect(currentConfirm()).not.toBeNull());
    button('Link').focus();
    act(() => answerConfirm(currentConfirm()!.id, true));
    await waitFor(() => expect(button('Clear floor').disabled).toBe(true));
    await act(async () => {});
    expect(document.activeElement).toBe(button('Link'));
  });

  /** With the notices on screen, as in the editor: the clear's own Undo is the better place. */
  describe('with its Undo notice on screen', () => {
    const undo = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Undo: Removed Chair/ });

    it('Clear floor, confirmed by keyboard, hands focus to the Undo of its notice', async () => {
      confirms = autoAnswerConfirms(true);
      open([WALL], true);
      press(button('Clear floor'), 'keyboard');
      await waitFor(() => expect(button('Clear floor').disabled).toBe(true));
      await waitFor(() => expect(document.activeElement).toBe(undo()));
      // Said once: focus moving onto the button raises no second notice.
      expect(screen.getAllByRole('status')).toHaveLength(1);
    });

    it('a clear that raises no notice still goes to the neighbour', async () => {
      confirms = autoAnswerConfirms(true);
      open([WALL], true);
      press(button('Clear interior walls'), 'keyboard');
      await waitFor(() => expect(button('Clear interior walls').disabled).toBe(true));
      await waitFor(() => expect(document.activeElement).toBe(button('Clear floor')));
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('never goes to the Undo of an earlier edit', async () => {
      confirms = autoAnswerConfirms(true);
      open([WALL], true);
      act(() => {
        notifyWithUndo('Removed Sofa', { current: () => 1, undo: vi.fn() });
      });
      press(button('Clear interior walls'), 'keyboard');
      await waitFor(() => expect(button('Clear interior walls').disabled).toBe(true));
      await waitFor(() => expect(document.activeElement).toBe(button('Clear floor')));
    });

    it('a mouse answer moves focus nowhere', async () => {
      confirms = autoAnswerConfirms(true);
      open([WALL], true);
      press(button('Clear floor'), 'mouse');
      await waitFor(() => expect(button('Clear floor').disabled).toBe(true));
      await act(async () => {});
      expect(screen.getAllByRole('status')).toHaveLength(1);
      expect(document.activeElement).not.toBe(undo());
      expect(document.activeElement).not.toBe(button('Clear interior walls'));
    });
  });
});
