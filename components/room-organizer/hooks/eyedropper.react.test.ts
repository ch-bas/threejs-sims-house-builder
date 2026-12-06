// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  armEyedropper,
  disarmEyedropper,
  eyedropperOwner,
  registerEyedropperLayer,
  resetEyedropperForTests,
  setEyedropperBlocked,
  takeEyedropperColour,
  useEyedropperAvailable,
} from './eyedropper';

describe('the eyedropper store (#1116)', () => {
  beforeEach(() => resetEyedropperForTests());
  afterEach(() => {
    cleanup();
    resetEyedropperForTests();
  });

  it('arms nothing until an editor layer listens, and is offered only then', () => {
    const { result } = renderHook(() => useEyedropperAvailable());
    expect(result.current).toBe(false);
    expect(armEyedropper(vi.fn())).toBeNull();
    expect(eyedropperOwner()).toBeNull();
    let stop = (): void => {};
    act(() => {
      stop = registerEyedropperLayer();
    });
    expect(result.current).toBe(true);
    expect(armEyedropper(vi.fn())).not.toBeNull();
    // The layer going away puts the pipette down.
    act(() => stop());
    expect(eyedropperOwner()).toBeNull();
    expect(result.current).toBe(false);
  });

  it('is put down and kept out while blocked (EXPLORE, photo mode, the walk)', () => {
    registerEyedropperLayer();
    armEyedropper(vi.fn());
    setEyedropperBlocked(true);
    expect(eyedropperOwner()).toBeNull();
    expect(armEyedropper(vi.fn())).toBeNull();
    setEyedropperBlocked(false);
    expect(armEyedropper(vi.fn())).not.toBeNull();
  });

  it('hands the colour to its owner once, marks the page while armed, and lets only its owner put it down by token', () => {
    registerEyedropperLayer();
    const take = vi.fn();
    const first = armEyedropper(vi.fn())!;
    const second = armEyedropper(take)!;
    expect(document.documentElement.hasAttribute('data-eyedropper')).toBe(true);
    disarmEyedropper(first);
    expect(eyedropperOwner()).toBe(second);
    takeEyedropperColour('#123456');
    expect(take).toHaveBeenCalledWith('#123456');
    expect(eyedropperOwner()).toBeNull();
    expect(document.documentElement.hasAttribute('data-eyedropper')).toBe(false);
  });
});
