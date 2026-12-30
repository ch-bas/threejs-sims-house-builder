// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { RoofPanel } from './roof-panel';

vi.mock('../contexts', () => ({
  useRoomEditor: () => ({
    layout: makeLayout({ roof: { style: 'gable', color: '#5d3a23' } }),
    actions: { addDormer: vi.fn() },
    history: { commitNow: vi.fn(), undo: vi.fn() },
  }),
  useViewSettings: () => ({ view2D: false }),
  useLengthUnit: () => 'm',
}));

afterEach(cleanup);

describe('RoofPanel held keys (#1336)', () => {
  it('ignores a held Enter or Space on Add dormer but not the first press', () => {
    render(<RoofPanel />);
    const button = screen.getByRole('button', { name: 'Add dormer' });
    for (const key of ['Enter', ' ']) {
      expect(fireEvent.keyDown(button, { key, repeat: true })).toBe(false);
      expect(fireEvent.keyDown(button, { key })).toBe(true);
    }
  });
});
