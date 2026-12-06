// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { createEditorViewStore } from './editor-view-store';
import { armEyedropper, eyedropperAvailable, eyedropperOwner, resetEyedropperForTests } from './eyedropper';
import { useEyedropperLayer } from './use-eyedropper-layer';
import { layoutStore } from './use-layout-store';
import type { ReactNode } from 'react';

const refused = vi.hoisted(() => ({ messages: [] as string[] }));
vi.mock('./use-refusal', () => ({ useRefusal: () => (message: string) => refused.messages.push(message) }));

function press(target: EventTarget, type: string, pointerId = 1, pointerType = 'mouse'): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 10, clientY: 10, button: 0 });
  Object.assign(event, { pointerId, pointerType });
  target.dispatchEvent(event);
  return event;
}

describe('the eyedropper layer on the plan (#1116)', () => {
  let plan: HTMLCanvasElement;
  let world = { x: 0, z: 0 };
  let store = createEditorViewStore(makeViewSettings());
  let collapsed = true;
  const canvasRef = { current: null };
  const planRef = { current: null as HTMLCanvasElement | null };
  const none = { current: null };
  let rerender: () => void = () => {};

  beforeEach(() => {
    resetEyedropperForTests();
    refused.messages = [];
    plan = document.createElement('canvas');
    document.body.append(plan);
    planRef.current = plan;
    store = createEditorViewStore(makeViewSettings());
    collapsed = true;
    const sofa = makeItem({ id: 'sofa', type: 'sofa', color: '#4A5568', width: 2, depth: 1, position: { x: 1, z: 1 } });
    layoutStore.getState().actions.applyLayout(
      makeLayout({
        width: 8,
        height: 6,
        floors: [makeFloor({ floorColor: '#D4C5B9', items: [sofa], zones: [{ id: 'k', name: 'Kitchen', color: '#ff0000', x: -3, z: 1, w: 2, d: 1.5, floorColor: '#AA5500' }] })],
      })
    );
    const wrapper = ({ children }: { children: ReactNode }) => <EditorViewProvider store={store}>{children}</EditorViewProvider>;
    const hook = renderHook(
      () =>
        useEyedropperLayer({
          canvasRef,
          canvas2DRef: planRef,
          threeModuleRef: none,
          sceneRef: none,
          cameraRef: none,
          clientToWorld2D: () => world,
          sidebarCollapsed: collapsed,
        }),
      { wrapper }
    );
    rerender = () => hook.rerender();
  });
  afterEach(() => {
    cleanup();
    plan.remove();
    resetEyedropperForTests();
  });

  it("takes a piece's colour on release, and the plan never sees the press", () => {
    const take = vi.fn();
    const seen = vi.fn();
    for (const type of ['pointerdown', 'pointerup', 'click']) plan.addEventListener(type, seen);
    act(() => void armEyedropper(take));
    world = { x: 1, z: 1 };
    act(() => void press(plan, 'pointerdown'));
    expect(take).not.toHaveBeenCalled();
    act(() => void press(plan, 'pointerup'));
    press(plan, 'click');
    expect(take).toHaveBeenCalledWith('#4a5568');
    expect(seen).not.toHaveBeenCalled();
    expect(eyedropperOwner()).toBeNull();
  });

  it("takes a zone's own floor colour inside it, the storey's outside", () => {
    const take = vi.fn();
    act(() => void armEyedropper(take));
    world = { x: -2, z: 1.5 };
    act(() => void press(plan, 'pointerdown'));
    act(() => void press(plan, 'pointerup'));
    expect(take).toHaveBeenLastCalledWith('#aa5500');
    act(() => void armEyedropper(take));
    world = { x: -2, z: -2 };
    act(() => void press(plan, 'pointerdown'));
    act(() => void press(plan, 'pointerup'));
    expect(take).toHaveBeenLastCalledWith('#d4c5b9');
  });

  it('keeps the pipette after a miss outdoors, and says why', () => {
    const take = vi.fn();
    act(() => void armEyedropper(take));
    world = { x: 0, z: -10 };
    act(() => void press(plan, 'pointerdown'));
    act(() => void press(plan, 'pointerup'));
    expect(take).not.toHaveBeenCalled();
    expect(refused.messages).toHaveLength(1);
    expect(eyedropperOwner()).not.toBeNull();
  });

  it('gives a two-finger gesture to the plan: no sample, the first finger handed on', () => {
    const take = vi.fn();
    const downs: number[] = [];
    plan.addEventListener('pointerdown', (event) => downs.push((event as PointerEvent).pointerId));
    act(() => void armEyedropper(take));
    world = { x: 1, z: 1 };
    act(() => void press(plan, 'pointerdown', 1, 'touch'));
    act(() => void press(plan, 'pointerdown', 2, 'touch'));
    act(() => void press(plan, 'pointerup', 1, 'touch'));
    expect(take).not.toHaveBeenCalled();
    expect(eyedropperOwner()).toBeNull();
    expect(downs).toEqual([1, 2]);
  });

  it('puts the pipette down on Escape, but not while typing', () => {
    act(() => void armEyedropper(vi.fn()));
    const input = document.createElement('input');
    document.body.append(input);
    act(() => void input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(eyedropperOwner()).not.toBeNull();
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(eyedropperOwner()).toBeNull();
    input.remove();
  });

  it('puts the pipette down on a press elsewhere, a tool starting or the drawer', () => {
    act(() => void armEyedropper(vi.fn()));
    const button = document.createElement('button');
    document.body.append(button);
    act(() => void press(button, 'pointerdown'));
    expect(eyedropperOwner()).toBeNull();
    button.remove();

    act(() => void armEyedropper(vi.fn()));
    act(() => store.getState().actions.setView((view) => ({ ...view, measurementMode: true })));
    expect(eyedropperOwner()).toBeNull();

    act(() => void armEyedropper(vi.fn()));
    collapsed = false;
    act(() => rerender());
    expect(eyedropperOwner()).toBeNull();
  });

  it('offers no pipette in EXPLORE or on a walk', () => {
    expect(eyedropperAvailable()).toBe(true);
    act(() => void armEyedropper(vi.fn()));
    act(() => store.getState().actions.setGameMode('live'));
    expect(eyedropperOwner()).toBeNull();
    expect(eyedropperAvailable()).toBe(false);
    act(() => store.getState().actions.setGameMode('build'));
    act(() => store.getState().actions.setView((view) => ({ ...view, walkthroughMode: true })));
    expect(eyedropperAvailable()).toBe(false);
    act(() => store.getState().actions.setView((view) => ({ ...view, walkthroughMode: false })));
    expect(eyedropperAvailable()).toBe(true);
  });
});
