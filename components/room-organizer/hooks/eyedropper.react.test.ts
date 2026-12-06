// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { armEyedropper, disarmEyedropper, eyedropperOwner, useEyedropperLayer } from './eyedropper';
import { layoutStore } from './use-layout-store';

const refused = vi.hoisted(() => ({ messages: [] as string[] }));
vi.mock('./use-refusal', () => ({ useRefusal: () => (message: string) => refused.messages.push(message) }));

function press(target: EventTarget, type: string, clientX = 10, clientY = 10): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
  Object.assign(event, { pointerId: 1, pointerType: 'mouse' });
  target.dispatchEvent(event);
  return event;
}

describe('the eyedropper on the plan (#1116)', () => {
  let plan: HTMLCanvasElement;
  let world = { x: 0, z: 0 };
  const canvasRef = { current: null };
  const planRef = { current: null as HTMLCanvasElement | null };
  const none = { current: null };

  beforeEach(() => {
    refused.messages = [];
    plan = document.createElement('canvas');
    document.body.append(plan);
    planRef.current = plan;
    const sofa = makeItem({ id: 'sofa', type: 'sofa', color: '#4A5568', width: 2, depth: 1, position: { x: 1, z: 1 } });
    layoutStore.getState().actions.applyLayout(makeLayout({ width: 8, height: 6, floors: [makeFloor({ floorColor: '#D4C5B9', items: [sofa] })] }));
    renderHook(() =>
      useEyedropperLayer({ canvasRef, canvas2DRef: planRef, threeModuleRef: none, sceneRef: none, cameraRef: none, clientToWorld2D: () => world })
    );
  });
  afterEach(() => {
    disarmEyedropper();
    cleanup();
    plan.remove();
  });

  it('takes a piece\'s colour, then the floor\'s, and keeps the press from the plan', () => {
    const take = vi.fn();
    const planDown = vi.fn();
    plan.addEventListener('pointerdown', planDown);
    plan.addEventListener('pointerup', planDown);
    act(() => void armEyedropper(take));
    expect(document.documentElement.hasAttribute('data-eyedropper')).toBe(true);
    world = { x: 1, z: 1 };
    act(() => void press(plan, 'pointerdown'));
    press(plan, 'pointerup');
    expect(take).toHaveBeenCalledWith('#4a5568');
    expect(planDown).not.toHaveBeenCalled();
    expect(eyedropperOwner()).toBeNull();
    expect(document.documentElement.hasAttribute('data-eyedropper')).toBe(false);

    act(() => void armEyedropper(take));
    world = { x: -2, z: -2 };
    act(() => void press(plan, 'pointerdown'));
    expect(take).toHaveBeenLastCalledWith('#d4c5b9');
  });

  it('keeps the pipette after a miss outdoors, and says why', () => {
    const take = vi.fn();
    act(() => void armEyedropper(take));
    world = { x: 0, z: -10 };
    act(() => void press(plan, 'pointerdown'));
    expect(take).not.toHaveBeenCalled();
    expect(refused.messages).toHaveLength(1);
    expect(eyedropperOwner()).not.toBeNull();
  });

  it('puts the pipette down on Escape, or on a press anywhere else', () => {
    act(() => void armEyedropper(vi.fn()));
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(eyedropperOwner()).toBeNull();
    act(() => void armEyedropper(vi.fn()));
    const button = document.createElement('button');
    document.body.append(button);
    act(() => void press(button, 'pointerdown'));
    expect(eyedropperOwner()).toBeNull();
    button.remove();
  });

  it('lets only its owner put it down by token', () => {
    const first = armEyedropper(vi.fn());
    const second = armEyedropper(vi.fn());
    disarmEyedropper(first);
    expect(eyedropperOwner()).toBe(second);
    disarmEyedropper(second);
    expect(eyedropperOwner()).toBeNull();
  });
});
