// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { usePlanZones, type UsePlanZonesOptions } from './use-plan-zones';

function setup(overrides: Partial<UsePlanZonesOptions> = {}) {
  const options: UsePlanZonesOptions = {
    layout: makeLayout(),
    activeFloorIndex: 0,
    drawZoneMode: true,
    view2D: true,
    exploring: false,
    collidingIds: new Set(),
    ...overrides,
  };
  const hook = renderHook((props: UsePlanZonesOptions) => usePlanZones(props), { initialProps: options });
  return { ...hook, options };
}

describe('usePlanZones', () => {
  it('shows the picked zone with handles, none in EXPLORE', () => {
    const { result, rerender, options } = setup();
    act(() => result.current.setSelectedZoneId('z1'));
    expect(result.current.planZoneId).toBe('z1');
    rerender({ ...options, exploring: true });
    expect(result.current.planZoneId).toBeNull();
    expect(result.current.selectedZoneId).toBe('z1');
  });

  it('lets the picked zone go when zone mode ends', () => {
    const { result, rerender, options } = setup();
    act(() => result.current.setSelectedZoneId('z1'));
    rerender({ ...options, drawZoneMode: false });
    expect(result.current.selectedZoneId).toBeNull();
  });

  it('offers rooms to name only in zone mode outside EXPLORE, with one stable empty list', () => {
    const { result, rerender, options } = setup({ drawZoneMode: false });
    const none = result.current.planRoomsToName;
    expect(none).toEqual([]);
    rerender({ ...options, drawZoneMode: true, exploring: true });
    expect(result.current.planRoomsToName).toBe(none);
  });

  it('scores rooms only while the plan shows', () => {
    const { result, rerender, options } = setup();
    expect(result.current.planRoomScores).toBeInstanceOf(Map);
    rerender({ ...options, view2D: false });
    expect(result.current.planRoomScores).toBeUndefined();
  });
});
