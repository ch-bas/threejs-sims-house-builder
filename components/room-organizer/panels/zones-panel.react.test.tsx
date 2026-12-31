// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeFloor, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { ZonesPanel } from './zones-panel';

afterEach(cleanup);

function setup(): { updateZone: ReturnType<typeof vi.fn> } {
  const floor = makeFloor({
    zones: [{ id: 'z1', name: 'Living', color: '#e11d48', x: -2, z: -2, w: 4, d: 4 }],
  });
  const layout = makeLayout({ floors: [floor] });
  const updateZone = vi.fn();
  const actions = { updateZone, addZone: vi.fn(), removeZone: vi.fn() } as unknown as RoomEditorContextValue['actions'];
  const editor = {
    layout,
    activeFloor: floor,
    activeFloorIndex: 0,
    actions,
    collidingIds: new Set<string>(),
    recentColors: [],
    pushColor: () => {},
    playCue: () => {},
    history: { commitNow: () => {}, undo: () => {} },
    isReady: true,
    error: null,
  } as unknown as RoomEditorContextValue;
  render(
    <EditorViewProvider store={createEditorViewStore(makeViewSettings())}>
      <RoomEditorProvider value={editor}>
        <ZonesPanel />
      </RoomEditorProvider>
    </EditorViewProvider>
  );
  return { updateZone };
}

/** One key repeat on the focused control; an uncancelled one clicks a button, as in a browser. */
function repeatEnter(): void {
  const target = document.activeElement as HTMLElement;
  if (fireEvent.keyDown(target, { key: 'Enter', repeat: true }) && target instanceof HTMLButtonElement) fireEvent.click(target);
}

describe('ZonesPanel rename focus (#1307)', () => {
  it('returns focus to the zone’s rename button after Enter', () => {
    const { updateZone } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Living' }));
    const field = screen.getByRole('textbox', { name: 'Rename Living' });
    fireEvent.change(field, { target: { value: 'Kitchen' } });
    // Prevented: in a browser the same key press would otherwise click the
    // button that takes focus and open the field again.
    expect(fireEvent.keyDown(field, { key: 'Enter' })).toBe(false);
    expect(updateZone).toHaveBeenCalledWith('z1', { name: 'Kitchen' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Living' }));
  });

  it('returns focus to the zone’s rename button after Escape, without committing', () => {
    const { updateZone } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Living' }));
    const field = screen.getByRole('textbox', { name: 'Rename Living' });
    fireEvent.change(field, { target: { value: 'Kitchen' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(updateZone).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Living' }));
  });

  it('saves once and keeps the field closed while Enter is held after a rename (#1345)', () => {
    const { updateZone } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Living' }));
    const field = screen.getByRole('textbox', { name: 'Rename Living' });
    fireEvent.change(field, { target: { value: 'Kitchen' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    for (let i = 0; i < 3; i++) {
      repeatEnter();
      expect(screen.queryByRole('textbox', { name: 'Rename Living' })).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Living' }));
    }
    expect(updateZone).toHaveBeenCalledTimes(1);
  });

  it('keeps the field open when the Enter that opened it is still held (#1345)', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Living' }));
    repeatEnter();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Rename Living' }));
  });

  it('commits on blur without pulling focus back to the row', () => {
    const { updateZone } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Living' }));
    const field = screen.getByRole('textbox', { name: 'Rename Living' });
    fireEvent.change(field, { target: { value: 'Kitchen' } });
    act(() => {
      field.blur();
    });
    expect(updateZone).toHaveBeenCalledWith('z1', { name: 'Kitchen' });
    expect(document.activeElement).toBe(document.body);
  });
});
