// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem } from '../lib/__testfixtures__/fixtures';
import { useStoreyCollisions } from './use-storey-collisions';
import type { KeepOutRect } from '../lib/geometry';
import type { FloorLayout } from '../lib/types';

const LOT = { width: 8, height: 8 };
const NO_KEEP_OUT: readonly KeepOutRect[] = [];

describe('useStoreyCollisions', () => {
  it('flags the overlapping items of the active storey, tagged with its index', () => {
    const floor = makeFloor({
      items: [makeItem({ id: 'a', position: { x: 0, z: 0 } }), makeItem({ id: 'b', position: { x: 0.5, z: 0 } }), makeItem({ id: 'c', position: { x: 3, z: 3 } })],
    });
    const { result } = renderHook(() => useStoreyCollisions(LOT, floor, 1, 3, NO_KEEP_OUT));
    expect([...result.current.collidingIds].sort()).toEqual(['a', 'b']);
    expect(result.current.knownCollisions).toEqual({ floorIndex: 1, ids: result.current.collidingIds });
  });

  it('keeps both results while nothing they read changes, and redoes them on an edit', () => {
    const floor = makeFloor({ items: [makeItem({ id: 'a' })] });
    const { result, rerender } = renderHook((props: { floor: FloorLayout }) => useStoreyCollisions(LOT, props.floor, 0, 3, NO_KEEP_OUT), {
      initialProps: { floor },
    });
    const first = result.current;
    rerender({ floor: { ...floor } });
    expect(result.current.collidingIds).toBe(first.collidingIds);
    expect(result.current.knownCollisions).toBe(first.knownCollisions);
    rerender({ floor: { ...floor, items: [...floor.items, makeItem({ id: 'b' })] } });
    expect(result.current.collidingIds).not.toBe(first.collidingIds);
    expect(result.current.collidingIds.has('b')).toBe(true);
  });
});
