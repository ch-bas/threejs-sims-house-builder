// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { setLanguage } from '../lib/i18n';
import { WalkHud, type WalkHudProps } from './walk-hud';

const setPlatform = (platform: string) => Object.defineProperty(navigator, 'platform', { value: platform, configurable: true });

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: query === '(pointer: coarse)',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

afterEach(async () => {
  cleanup();
  setPlatform('');
  await act(() => setLanguage('en'));
});

function setup(extra: Partial<WalkHudProps> = {}) {
  const props: WalkHudProps = {
    locked: false,
    lockRefused: false,
    seatName: null,
    seated: false,
    floorName: 'Ground Floor',
    multiFloor: true,
    canFloorUp: true,
    canFloorDown: false,
    onStick: vi.fn(),
    onToggleSit: vi.fn(),
    onExit: vi.fn(),
    onChangeFloor: vi.fn(),
    onAdvanceTime: vi.fn(),
    ...extra,
  };
  render(
    <EditorViewProvider store={createEditorViewStore(makeViewSettings({ timeOfDay: 12 }))}>
      <WalkHud {...props} />
    </EditorViewProvider>
  );
  return props;
}

describe('the touch walk HUD extras (#688)', () => {
  it('changes floor with the buttons beside the stick, each only where there is one', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Floor up' }));
    expect(props.onChangeFloor).toHaveBeenCalledWith(1);
    expect(screen.getByRole('button', { name: 'Floor down' })).toHaveProperty('disabled', true);
  });

  it('has no floor buttons in a one-storey house', () => {
    setup({ multiFloor: false, canFloorUp: false });
    expect(screen.queryByRole('group', { name: 'Floor' })).toBeNull();
  });

  it('moves the clock on an hour a tap', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'One hour later, now 12:00' }));
    expect(props.onAdvanceTime).toHaveBeenCalledWith(1);
  });

  it('sprints with the stick pushed to the rim, and stops only once eased back', () => {
    const props = setup();
    const stick = screen.getByRole('group', { name: /^Walk/ });
    stick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 116, height: 116, right: 116, bottom: 116, x: 0, y: 0, toJSON: () => ({}) });
    // Reach is 34 px; the centre is (58, 58).
    fireEvent.pointerDown(stick, { pointerId: 1, clientX: 58, clientY: 58 - 17 });
    expect(props.onStick).toHaveBeenLastCalledWith(0, expect.closeTo(0.5 / 0.8, 5), false);
    fireEvent.pointerMove(stick, { pointerId: 1, clientX: 58, clientY: 0 });
    expect(props.onStick).toHaveBeenLastCalledWith(0, 1, true);
    expect(stick.hasAttribute('data-sprint')).toBe(true);
    // 0.91 of the throw: still sprinting, then under 0.88 it walks.
    fireEvent.pointerMove(stick, { pointerId: 1, clientX: 58, clientY: 58 - 31 });
    expect(props.onStick).toHaveBeenLastCalledWith(0, expect.closeTo(1, 9), true);
    fireEvent.pointerMove(stick, { pointerId: 1, clientX: 58, clientY: 58 - 29 });
    expect(props.onStick).toHaveBeenLastCalledWith(0, expect.closeTo(1, 9), false);
    fireEvent.pointerUp(stick, { pointerId: 1 });
    expect(props.onStick).toHaveBeenLastCalledWith(0, 0, false);
  });
});

describe('the walking hints in the chosen language (#1339)', () => {
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      media: query,
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
  });

  it('keeps the English names and follows German and French', async () => {
    setup({ locked: true });
    expect(screen.getByText('Shift')).toBeTruthy();
    expect(screen.getByText('PgUp/PgDn')).toBeTruthy();

    cleanup();
    await act(() => setLanguage('de'));
    setup({ locked: true });
    expect(screen.getByText('Umschalt')).toBeTruthy();
    expect(screen.getByText('Bild↑/Bild↓')).toBeTruthy();

    cleanup();
    await act(() => setLanguage('fr'));
    setup({ locked: true });
    expect(screen.getByText('Maj')).toBeTruthy();
    expect(screen.getByText('Pg préc/Pg suiv')).toBeTruthy();
  });

  it('writes Shift as ⇧ on a Mac', () => {
    setPlatform('MacIntel');
    setup({ locked: true });
    expect(screen.getByText('⇧')).toBeTruthy();
  });
});

describe('switching a lamp from the walk HUD (#910)', () => {
  it('offers the lamp in reach on touch, and says which way it switches', () => {
    const props = setup({ lamp: { name: 'Floor Lamp', on: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Switch off the lamp' }));
    expect(props.onToggleSit).toHaveBeenCalledTimes(1);
    cleanup();
    setup({ lamp: { name: 'Floor Lamp', on: false } });
    expect(screen.getByRole('button', { name: 'Switch on the lamp' }).textContent).toContain('Switch on');
    // Any lamp, whatever its catalogue name.
    cleanup();
    setup({ lamp: { name: 'Desk Lamp', on: false, kind: 'lamp' } });
    expect(screen.getByRole('button', { name: 'Switch on the lamp' })).toBeTruthy();
  });

  it('prompts `E` on a desktop under the lock', () => {
    window.matchMedia = ((query: string) => ({ media: query, matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    setup({ locked: true, lamp: { name: 'Floor Lamp', on: true } });
    expect(screen.getByText('Switch off the lamp')).toBeTruthy();
  });

  it('calls a TV the TV, whatever its catalogue name', () => {
    setup({ lamp: { name: 'TV Stand', on: false, kind: 'tv' } });
    expect(screen.getByRole('button', { name: 'Switch on the TV' })).toBeTruthy();
    cleanup();
    setup({ lamp: { name: 'TV Stand', on: true, kind: 'tv' } });
    expect(screen.getByRole('button', { name: 'Switch off the TV' })).toBeTruthy();
  });
});
