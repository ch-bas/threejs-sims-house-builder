// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useMemo, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { SelectionProvider, type SelectionContextValue } from '../contexts/selection-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeItem, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { subscribeNotices, type Notice } from '../lib/editor-notices';
import { ItemResizePanel } from './item-resize-panel';
import type { FurnitureItem } from '../lib/types';

afterEach(cleanup);

let setFromOutside: (rotation: number) => void = () => {};
const written: number[] = [];

/** The panel over a real, changing item, as the store gives it one. */
function Harness({ start }: { start: FurnitureItem }): JSX.Element {
  const [item, setItem] = useState(start);
  setFromOutside = (rotation) => setItem((current) => ({ ...current, rotation }));
  const editor = useMemo(
    () =>
      ({
        actions: {
          setRotation: (_id: string, rotation: number) => {
            written.push(Math.round((rotation * 180) / Math.PI));
            setItem((current) => ({ ...current, rotation }));
          },
        },
        recentColors: [],
        pushColor: vi.fn(),
      }) as unknown as RoomEditorContextValue,
    []
  );
  const selection = { selectedItem: item, allSelectedIds: new Set([item.id]) } as unknown as SelectionContextValue;
  // The panel's length fields refuse through the view settings (#725).
  const [viewStore] = useState(() => createEditorViewStore(makeViewSettings()));
  return (
    <EditorViewProvider store={viewStore}>
      <RoomEditorProvider value={editor}>
        <SelectionProvider value={selection}>
          <ItemResizePanel collision={null} onDuplicate={vi.fn()} />
        </SelectionProvider>
      </RoomEditorProvider>
    </EditorViewProvider>
  );
}

function field(): HTMLInputElement {
  return screen.getByLabelText('Rotation (°)') as HTMLInputElement;
}

function type(text: string): void {
  fireEvent.change(field(), { target: { value: text } });
}

function setup(degrees: number): void {
  written.length = 0;
  render(<Harness start={makeItem({ id: 'a', rotation: (degrees * Math.PI) / 180 })} />);
}

describe('the rotation field keeps what is typed (#548)', () => {
  it('lets -90 be typed, then shows 270 on blur', () => {
    setup(90);
    fireEvent.focus(field());
    type('-9');
    expect(field().value).toBe('-9');
    type('-90');
    expect(field().value).toBe('-90');
    expect(written.at(-1)).toBe(270);
    fireEvent.blur(field());
    expect(field().value).toBe('270');
  });

  it('shows the normalised value on Enter, as well', () => {
    setup(0);
    fireEvent.focus(field());
    type('400');
    expect(field().value).toBe('400');
    expect(written.at(-1)).toBe(40);
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(field().value).toBe('40');
  });

  it('keeps a half-typed entry that writes nothing', () => {
    setup(90);
    fireEvent.focus(field());
    type('');
    expect(field().value).toBe('');
    expect(written).toEqual([]);
    fireEvent.blur(field());
    expect(field().value).toBe('90');
  });

  it('keeps a decimal while it rounds in the store', () => {
    setup(0);
    fireEvent.focus(field());
    type('45.5');
    expect(field().value).toBe('45.5');
  });

  // 360 renders in one test: a busy machine only slows it, so it gets more
  // than the 5 s default (#733).
  it('keeps every half degree, whichever way it rounds in the store', () => {
    setup(0);
    fireEvent.focus(field());
    for (let degrees = 0.5; degrees < 360; degrees += 1) {
      type(String(degrees));
      expect(field().value).toBe(String(degrees));
    }
  }, 30_000);

  it('gives way to a rotation that came from elsewhere', () => {
    setup(0);
    fireEvent.focus(field());
    type('30');
    act(() => setFromOutside(Math.PI));
    expect(field().value).toBe('180');
  });
});

describe('a door\'s rotation field turns it round only (#740)', () => {
  const seen: Notice[] = [];
  let stop = (): void => {};
  afterEach(() => {
    stop();
    seen.length = 0;
  });
  function setupDoor(rotation: number): void {
    written.length = 0;
    stop = subscribeNotices((notice) => seen.push(notice));
    render(<Harness start={makeItem({ id: 'd', type: 'door', name: 'Door', rotation })} />);
  }

  it('sends 180 on the way, holds back 1 and 18, and refuses nothing', () => {
    setupDoor(0);
    fireEvent.focus(field());
    type('1');
    type('18');
    expect(written).toEqual([]);
    type('180');
    expect(written).toEqual([180]);
    fireEvent.blur(field());
    expect(seen.filter((notice) => notice.tone === 'error')).toEqual([]);
  });

  it('refuses an angle across its wall with a reason when the field is left', () => {
    setupDoor(0);
    fireEvent.focus(field());
    type('45');
    expect(written).toEqual([]);
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(seen.map((notice) => notice.message)).toEqual(['Door stays lined up with its wall: it can only be turned round.']);
    expect(field().value).toBe('0');
  });

  it("takes the whole degree nearest a diagonal wall's turn round as that turn", () => {
    // 180° from −38.66° is 141.34°: the field's 141 means that turn.
    setupDoor(-0.6747409422235527);
    fireEvent.focus(field());
    type('141');
    expect(written).toEqual([141]);
    fireEvent.blur(field());
    expect(seen).toEqual([]);
  });
});
