// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../lib/i18n';
import { RoomShapesPanel } from './room-shapes-panel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ENGLISH = ['Rectangle', 'L-Shape', 'U-Shape', 'T-Shape', 'Plus', 'Hexagon', 'Octagon'];
const GERMAN = ['Rechteck', 'L-Form', 'U-Form', 'T-Form', 'Kreuz', 'Sechseck', 'Achteck'];

function shapeButtons(): HTMLButtonElement[] {
  const { container } = render(
    <RoomShapesPanel maxWidth={10} maxDepth={10} armed={false} onStamp={vi.fn()} onCancelStamp={vi.fn()} />
  );
  return [...container.querySelectorAll<HTMLButtonElement>('.pc-stamp-shapes button')];
}

/**
 * A shape tile is a drawing and nothing else: its name must not hang on the
 * tooltip alone, which not every screen reader reads.
 */
describe('room shape tiles', () => {
  afterEach(async () => {
    cleanup();
    await act(() => setLanguage('en'));
  });

  it('carry their name as an aria-label, beside the tooltip', () => {
    const buttons = shapeButtons();
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(ENGLISH);
    expect(buttons.map((button) => button.title)).toEqual(ENGLISH);
  });

  it('are named in the language shown', async () => {
    await act(() => setLanguage('de'));
    const buttons = shapeButtons();
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(GERMAN);
    expect(buttons.map((button) => button.title)).toEqual(GERMAN);
  });

  it('keep the drawing out of the name', () => {
    for (const button of shapeButtons()) {
      expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(button.textContent).toBe('');
    }
  });
});
