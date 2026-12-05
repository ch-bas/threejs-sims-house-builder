// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { useFrontGap } from './use-floor-keep-out';
import type { RoomLayout } from '../lib/types';

describe('useFrontGap', () => {
  it('is null without a recessed entrance', () => {
    const { result } = renderHook(() => useFrontGap(makeLayout(), 0));
    expect(result.current).toBeNull();
  });

  it("spans the porch on the ground storey, and keeps its identity through an edit that doesn't move it", () => {
    const layout = makeLayout({ entrance: { width: 1.4, depth: 1.2 } });
    const { result, rerender } = renderHook((props: { layout: RoomLayout }) => useFrontGap(props.layout, 0), { initialProps: { layout } });
    const gap = result.current;
    expect(gap).not.toBeNull();
    rerender({ layout: { ...layout, name: 'Renamed' } });
    expect(result.current).toBe(gap);
  });
});
