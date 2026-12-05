// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { useEditorMeasure, type UseEditorMeasureOptions } from './use-editor-measure';
import type { FloorLayout } from '../lib/types';

function setup(overrides: Partial<UseEditorMeasureOptions> = {}, floor: FloorLayout = makeFloor()) {
  const options: UseEditorMeasureOptions = {
    layout: makeLayout({ floors: [floor] }),
    activeFloor: floor,
    activeFloorIndex: 0,
    measurementMode: true,
    actions: { addDimension: vi.fn(), removeDimension: vi.fn() },
    playCue: vi.fn(),
    view2D: true,
    exploring: false,
    lengthUnit: 'metric',
    undoRef: { current: vi.fn() },
    handleWallClick: vi.fn(() => false),
    ...overrides,
  };
  const hook = renderHook((props: UseEditorMeasureOptions) => useEditorMeasure(props), { initialProps: options });
  return { ...hook, options };
}

describe('useEditorMeasure', () => {
  it('an empty-floor click goes to the wall tool first, then places a distance point', () => {
    const taken = setup({ handleWallClick: vi.fn(() => true) });
    act(() => taken.result.current.handleEmptyClick(1, 1));
    expect(taken.result.current.measure.points).toHaveLength(0);
    const { result } = setup();
    act(() => result.current.handleEmptyClick(1, 1));
    expect(result.current.measure.points).toHaveLength(1);
  });

  it('places no point with the distance tool off', () => {
    const { result } = setup({ measurementMode: false });
    act(() => result.current.handleEmptyClick(1, 1));
    expect(result.current.measure.points).toHaveLength(0);
  });

  it('shows a picked pin with its length, and Unpin only outside EXPLORE', () => {
    const floor = makeFloor({ dimensions: [{ id: 'd1', a: { x: 0, z: 0 }, b: { x: 2, z: 0 } }] });
    const { result, rerender, options } = setup({}, floor);
    expect(result.current.measurePick).toBeNull();
    act(() => result.current.measure.selectPin('d1'));
    expect(result.current.measurePick?.label).toMatch(/2/);
    expect(result.current.measurePick?.onUnpin).toBeTypeOf('function');
    rerender({ ...options, exploring: true });
    expect(result.current.measurePick?.onUnpin).toBeUndefined();
  });
});
