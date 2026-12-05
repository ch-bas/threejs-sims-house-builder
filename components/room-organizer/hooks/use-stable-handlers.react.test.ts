// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStableHandlers } from './use-stable-handlers';

describe('useStableHandlers', () => {
  it('keeps every handler identity and runs the latest render\'s handler', () => {
    const first = vi.fn((n: number) => n + 1);
    const second = vi.fn((n: number) => n + 2);
    const { result, rerender } = renderHook((props: { add: (n: number) => number }) => useStableHandlers({ add: props.add, other: () => 'x' }), {
      initialProps: { add: first },
    });
    const stable = result.current;
    expect(stable.add(1)).toBe(2);
    rerender({ add: second });
    expect(result.current).toBe(stable);
    expect(result.current.add).toBe(stable.add);
    expect(stable.add(1)).toBe(3);
    expect(second).toHaveBeenCalledWith(1);
    expect(stable.other()).toBe('x');
  });
});
