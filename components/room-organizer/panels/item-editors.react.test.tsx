// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { SelectionProvider, type SelectionContextValue } from '../contexts/selection-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { NOT_WHILE_EXPLORING } from '../hooks/use-exploring';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { subscribeNotices, type Notice } from '../lib/editor-notices';
import { setDisplayUnit, type LengthUnit } from '../lib/format';
import { setLanguage } from '../lib/i18n';
import { COMPACT_OVERLAY_QUERY } from '../lib/overlay-queue';
import { ItemContextPopover } from './item-context-popover';
import { ItemResizePanel } from './item-resize-panel';
import type { FurnitureItem, GameMode } from '../lib/types';

function renderEditor(editor: 'popover' | 'panel', item: FurnitureItem, mode: GameMode = 'build', floorAboveHeight = 2.8, lengthUnit: LengthUnit = 'metric') {
  const actions = {
    toggleMirror: vi.fn(),
    toggleSwingOut: vi.fn(),
    setOpeningStyle: vi.fn(),
    setSofaShape: vi.fn(),
    resizeItem: vi.fn(),
    setLocked: vi.fn(),
    moveItem: vi.fn(),
    setColor: vi.fn(),
    updateItem: vi.fn(),
    setSignalRange: vi.fn(),
    setStairsShape: vi.fn(),
    setSillHeight: vi.fn(),
  };
  const callbacks = { onRemove: vi.fn(), onDuplicate: vi.fn(), onRotate: vi.fn(), onToggleCameraBracket: vi.fn(), onClose: vi.fn() };
  const store = createEditorViewStore(makeViewSettings(), { lengthUnit });
  store.getState().actions.setGameMode(mode);
  const lower = makeFloor({ id: 'lower', height: 2.8, items: [item] });
  const layout = makeLayout({ floors: [lower, makeFloor({ id: 'upper', height: floorAboveHeight })], roof: { style: 'flat', color: '#888888' } });
  const editorValue = { actions, recentColors: [], pushColor: () => {}, layout, activeFloor: lower, activeFloorIndex: 0 } as unknown as RoomEditorContextValue;
  const selection = {
    selectedItemId: item.id,
    setSelectedItemId: () => {},
    selectedItem: item,
    extraSelectedIds: new Set<string>(),
    setExtraSelectedIds: () => {},
    allSelectedIds: new Set([item.id]),
    selectOnly: () => {},
  } as SelectionContextValue;
  render(
    <EditorViewProvider store={store}>
    <RoomEditorProvider value={editorValue}>
      <SelectionProvider value={selection}>
        {editor === 'popover' ? (
          <ItemContextPopover collision={null} {...callbacks} />
        ) : (
          <ItemResizePanel collision={null} onDuplicate={() => {}} />
        )}
      </SelectionProvider>
    </RoomEditorProvider>
    </EditorViewProvider>
  );
  return Object.assign(actions, callbacks);
}

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }) as unknown as MediaQueryList
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setDisplayUnit('metric');
});

describe('item editors: a locked sofa offers no reshape (#636)', () => {
  const sofa = makeItem({ id: 's', type: 'sofa', name: 'Sofa', sofaShape: 'standard', locked: true });

  it('the popover disables Mirror and the Std/L/U row', () => {
    const actions = renderEditor('popover', sofa);
    const mirror = screen.getByRole('button', { name: 'Mirror' });
    expect(mirror).toHaveProperty('disabled', true);
    expect(mirror.getAttribute('title')).toBe('Locked — unlock to mirror');
    const shapes = screen.getByRole('group', { name: 'Sofa' });
    for (const button of shapes.querySelectorAll('button')) expect(button.disabled).toBe(true);
    fireEvent.click(mirror);
    expect(actions.toggleMirror).not.toHaveBeenCalled();
  });

  it('the Style panel disables Mirror and the shape select', () => {
    renderEditor('panel', sofa);
    expect(screen.getByRole('button', { name: /Mirror/ })).toHaveProperty('disabled', true);
    expect(screen.getByLabelText('Sofa Shape')).toHaveProperty('disabled', true);
  });

  it('an unlocked sofa keeps both live', () => {
    renderEditor('popover', { ...sofa, locked: false });
    expect(screen.getByRole('button', { name: 'Mirror' })).toHaveProperty('disabled', false);
  });
});

describe('item editors: the size sliders reach tall catalogue items (#547)', () => {
  const pine = makeItem({ id: 'p', type: 'pine-tree', name: 'Pine Tree', height: 4.5, width: 1.6, depth: 1.6 });

  const heightSlider = (): HTMLInputElement => {
    const sliders = screen.getAllByRole('slider') as HTMLInputElement[];
    const found = sliders.find((slider) => Number(slider.value) > 4);
    if (!found) throw new Error(`no slider at the tree's height: ${sliders.map((s) => s.value).join(', ')}`);
    return found;
  };

  it.each(['popover', 'panel'] as const)('the %s shows a Pine Tree at 4.5 m, not pinned at 3 m', (editor) => {
    renderEditor(editor, pine);
    expect(heightSlider().value).toBe('4.5');
  });

  it('a shrunk tree can grow back to its catalogue height', () => {
    renderEditor('panel', { ...pine, height: 2 });
    const sliders = screen.getAllByRole('slider') as HTMLInputElement[];
    expect(sliders.some((slider) => slider.max === '4.5')).toBe(true);
  });
});

describe('item popover in EXPLORE (#699)', () => {
  const editable = (): HTMLElement[] =>
    [...screen.getByRole('dialog').querySelectorAll<HTMLElement>('button, input, select')].filter(
      (el) =>
        !['Close', 'Show all options', 'Show fewer options'].includes(el.getAttribute('aria-label') ?? '') &&
        // The delivery check only reads the house (#1109).
        el.textContent !== 'Check delivery'
    );

  it.each([
    ['a sofa', makeItem({ id: 's', type: 'sofa', name: 'Sofa', sofaShape: 'standard' })],
    ['stairs', makeItem({ id: 't', type: 'stairs', name: 'Stairs', stairsShape: 'winder' })],
    ['a window', makeItem({ id: 'w', type: 'window', name: 'Window' })],
    ['a camera', makeItem({ id: 'c', type: 'security-camera', name: 'Camera', isCCTV: true })],
    ['an access point', makeItem({ id: 'ap', type: 'wifi', name: 'Wi-Fi AP', isWiFiAccessPoint: true })],
  ])('turns off every control that edits %s, with the hint', (_label, item) => {
    const calls = renderEditor('popover', item, 'live');
    expect(screen.getByRole('note').textContent).toContain(NOT_WHILE_EXPLORING);
    const controls = editable();
    expect(controls.length).toBeGreaterThan(8);
    for (const control of controls) {
      expect(control.matches(':disabled'), control.getAttribute('aria-label') ?? control.textContent ?? '').toBe(true);
      // A browser sends no input to a disabled control; clicks are the
      // event jsdom would still deliver, so they must do nothing either.
      fireEvent.click(control);
    }
    for (const [name, fn] of Object.entries(calls)) {
      if (name === 'onClose') continue;
      expect(fn, name).not.toHaveBeenCalled();
    }
    // Close and the sheet handle stay: looking around isn't editing.
    expect(screen.getByRole('button', { name: 'Close' })).toHaveProperty('disabled', false);
  });

  it('names EXPLORE, not the lock, as the reason', () => {
    renderEditor('popover', makeItem({ id: 's', type: 'sofa', name: 'Sofa', locked: true }), 'live');
    expect(screen.getByRole('button', { name: 'Rotate' }).getAttribute('title')).toBe(NOT_WHILE_EXPLORING);
    expect(screen.getByRole('button', { name: 'Unlock' }).getAttribute('title')).toBe(NOT_WHILE_EXPLORING);
  });

  it('leaves the controls on in FURNISH', () => {
    const calls = renderEditor('popover', makeItem({ id: 's', type: 'sofa', name: 'Sofa' }), 'buy');
    expect(screen.queryByRole('note')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Demolish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(calls.onRemove).toHaveBeenCalledWith('s');
    expect(calls.onDuplicate).toHaveBeenCalledWith('s');
  });
});

describe('the stair headroom warning (#631)', () => {
  const stairs = makeItem({ id: 't', type: 'stairs', name: 'Stairs', width: 1, depth: 2.8, height: 2.8 });

  it.each(['popover', 'panel'] as const)('warns in the %s when the storey above is too low', (editor) => {
    renderEditor(editor, stairs, 'build', 1.5);
    expect(screen.getByRole('status').textContent).toContain('Only 1.5 m of headroom');
  });

  it.each(['popover', 'panel'] as const)('stays quiet in the %s with enough headroom', (editor) => {
    renderEditor(editor, stairs, 'build', 2.8);
    expect(screen.queryByText(/of headroom/)).toBeNull();
  });
});

describe('the locked note in the popover (#635)', () => {
  it('says why the actions are off, for a locked item only', () => {
    renderEditor('popover', makeItem({ id: 'a', locked: true }));
    expect(screen.getByRole('note').textContent).toContain('Press U or Unlock');
    cleanup();
    renderEditor('popover', makeItem({ id: 'b' }));
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('gives way to the EXPLORE note', () => {
    renderEditor('popover', makeItem({ id: 'a', locked: true }), 'live');
    expect(screen.getByRole('note').textContent).toContain(NOT_WHILE_EXPLORING);
  });
});

describe('the bottom sheet (#675)', () => {
  it('turns Demolish off in EXPLORE, with the reason', () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({ media: query, matches: query === COMPACT_OVERLAY_QUERY, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList
    );
    const calls = renderEditor('popover', makeItem({ id: 's', type: 'sofa', name: 'Sofa' }), 'live');
    const tile = screen.getByRole<HTMLButtonElement>('button', { name: 'Demolish' });
    expect(tile.disabled).toBe(true);
    expect(tile.getAttribute('title')).toBe(NOT_WHILE_EXPLORING);
    fireEvent.click(tile);
    expect(calls.onRemove).not.toHaveBeenCalled();
  });

  it('offers Demolish among the actions, once', () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({ media: query, matches: query === COMPACT_OVERLAY_QUERY, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList
    );
    const calls = renderEditor('popover', makeItem({ id: 's', type: 'sofa', name: 'Sofa', locked: true }), 'buy');
    fireEvent.click(screen.getByRole('button', { name: 'Demolish' }));
    expect(calls.onRemove).toHaveBeenCalledWith('s');
  });
});

describe('item position in feet and inches (#725)', () => {
  it('shows X and Z in feet and inches and moves the item to a typed length', () => {
    const chair = makeItem({ id: 'c', type: 'armchair', name: 'Chair', position: { x: 1, z: -0.5 } });
    const actions = renderEditor('panel', chair, 'build', 2.8, 'imperial');
    const x = screen.getByLabelText('X (ft)') as HTMLInputElement;
    expect(x.value).toBe(`3' 3"`);
    expect((screen.getByLabelText('Z (ft)') as HTMLInputElement).value).toBe(`-1' 8"`);
    fireEvent.change(x, { target: { value: `4'6"` } });
    expect(actions.moveItem).toHaveBeenCalledTimes(1);
    const [id, movedX, movedZ] = actions.moveItem.mock.calls[0] as [string, number, number];
    expect(id).toBe('c');
    expect(movedX).toBeCloseTo(4 * 0.3048 + 6 * 0.0254, 9);
    expect(movedZ).toBe(-0.5);
  });

  it('says so when a typed position cannot be read, rather than snapping back in silence', () => {
    const chair = makeItem({ id: 'c', type: 'armchair', name: 'Chair', position: { x: 1, z: -0.5 } });
    const actions = renderEditor('panel', chair, 'build', 2.8, 'imperial');
    const notices: Notice[] = [];
    const stop = subscribeNotices((notice) => notices.push(notice));
    try {
      const x = screen.getByLabelText('X (ft)') as HTMLInputElement;
      fireEvent.change(x, { target: { value: '3,5' } });
      fireEvent.blur(x);
      expect(actions.moveItem).not.toHaveBeenCalled();
      expect(x.value).toBe(`3' 3"`);
      expect(notices).toHaveLength(1);
      expect(notices[0]?.message).toContain(`"3,5" isn't a length`);
    } finally {
      stop();
    }
  });
});

describe('labels with break points (#1044)', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  it('show the soft hyphen but name and title the tile with the plain word', async () => {
    await setLanguage('fr');
    renderEditor('popover', makeItem({ id: 's', type: 'sofa', name: 'Sofa', sofaShape: 'standard' }));
    const lock = screen.getByRole('button', { name: 'Verrouiller' });
    expect(lock.getAttribute('aria-label')).toBe('Verrouiller');
    expect(lock.getAttribute('title')).toBe('Verrouiller');
    expect(lock.textContent).toContain('Verrouil­ler');
  });
});

describe('item editors: a person wears its own clothes', () => {
  const person = makeItem({ id: 'p', type: 'person', category: 'people', name: 'Adult', width: 0.5, depth: 0.3, height: 1.75 });
  const chair = makeItem({ id: 'c', type: 'chair', name: 'Chair' });
  const colourInputs = () => document.querySelectorAll('input[type="color"]').length;

  it('the popover and the Style panel offer no colour for a person', () => {
    renderEditor('popover', person);
    expect(colourInputs()).toBe(0);
    cleanup();
    renderEditor('panel', person);
    expect(colourInputs()).toBe(0);
    expect(screen.queryByRole('button', { name: /Randomise colour/i })).toBeNull();
  });

  it('a chair keeps its colour picker in both', () => {
    renderEditor('popover', chair);
    expect(colourInputs()).toBeGreaterThan(0);
    cleanup();
    renderEditor('panel', chair);
    expect(colourInputs()).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Randomise colour/i })).toBeTruthy();
  });
});
