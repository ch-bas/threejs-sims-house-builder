// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { layoutStore } from '../hooks/use-layout-store';
import { makeFloor, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { FloorSwitcher } from './floor-switcher';

let coarse = false;

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: query === COARSE_POINTER_QUERY && coarse,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  layoutStore.setState({ layout: makeLayout({ floors: [makeFloor()] }), activeFloorIndex: 0 });
});

afterEach(cleanup);

function setup(): void {
  render(
    <EditorViewProvider store={createEditorViewStore(makeViewSettings({}))}>
      <FloorSwitcher />
    </EditorViewProvider>
  );
}

describe('FloorSwitcher rename hint (#680)', () => {
  it('speaks of double-clicking to a mouse', () => {
    coarse = false;
    setup();
    expect(screen.getByText(/Double-click a name to rename/)).toBeTruthy();
  });

  it('points at the pencil on a touch screen', () => {
    coarse = true;
    setup();
    expect(screen.getByText(/Tap ✎ to rename/)).toBeTruthy();
    expect(screen.queryByText(/Double-click/)).toBeNull();
  });
});

describe('FloorSwitcher rename focus (#1307)', () => {
  function setupTwoFloors(): void {
    layoutStore.setState({
      layout: makeLayout({ floors: [makeFloor(), makeFloor({ id: 'loft', name: 'Loft' })] }),
      activeFloorIndex: 0,
    });
    setup();
  }

  it('returns focus to the row’s rename button after Enter', () => {
    setupTwoFloors();
    fireEvent.click(screen.getByRole('button', { name: 'Rename Loft' }));
    const field = screen.getByRole('textbox', { name: 'Floor name' });
    fireEvent.change(field, { target: { value: 'Attic' } });
    // Prevented: in a browser the same key press would otherwise click the
    // button that takes focus and open the field again.
    expect(fireEvent.keyDown(field, { key: 'Enter' })).toBe(false);
    expect(layoutStore.getState().layout.floors[1]?.name).toBe('Attic');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename Attic' }));
  });

  it('returns focus to the row’s rename button after Escape, without keeping the draft', () => {
    setupTwoFloors();
    fireEvent.click(screen.getByRole('button', { name: 'Rename Loft' }));
    const field = screen.getByRole('textbox', { name: 'Floor name' });
    fireEvent.change(field, { target: { value: 'Attic' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(layoutStore.getState().layout.floors[1]?.name).toBe('Loft');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename Loft' }));
  });

  it('commits on blur without pulling focus back to the row', () => {
    setupTwoFloors();
    fireEvent.click(screen.getByRole('button', { name: 'Rename Loft' }));
    const field = screen.getByRole('textbox', { name: 'Floor name' });
    fireEvent.change(field, { target: { value: 'Attic' } });
    act(() => {
      field.blur();
    });
    expect(layoutStore.getState().layout.floors[1]?.name).toBe('Attic');
    expect(document.activeElement).toBe(document.body);
  });
});

describe('FloorSwitcher held keys (#1336)', () => {
  // The browser clicks a focused button again on every key repeat, so a held
  // Enter would add a storey per repeat: the repeat's keydown must be cancelled.
  it.each([
    ['Clone', (): HTMLElement => screen.getByRole('button', { name: 'Clone' })],
    ['Add', (): HTMLElement => screen.getByTitle('Add a new empty floor')],
  ])('ignores a held Enter or Space on %s but not the first press', (_label, button) => {
    setup();
    for (const key of ['Enter', ' ']) {
      expect(fireEvent.keyDown(button(), { key, repeat: true })).toBe(false);
      expect(fireEvent.keyDown(button(), { key })).toBe(true);
    }
    expect(fireEvent.keyDown(button(), { key: 'Tab', repeat: true })).toBe(true);
  });
});
