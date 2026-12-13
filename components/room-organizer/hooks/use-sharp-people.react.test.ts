// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { MAX_SHARP_BODIES, SHARP_CHECK_SECONDS } from '../lib/sharp-people';
import { clonePerson, preparePeopleModel } from '../three/people-model';
import { holdSharpCapture, sharpPeopleReady } from './sharp-capture';
import { type UseSharpPeopleOptions, useSharpPeople } from './use-sharp-people';
import type { SharpBody, SharpPeople } from '../three/sharp-people';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The real manager, with sharp bodies parsed from the committed files, landing when the test says.
const made: SharpPeople[] = [];
const waiting: Array<() => void> = [];
const sharps = new Map<string, SharpBody>();
vi.mock('../three/sharp-people', async (importOriginal) => {
  const real = await importOriginal<typeof import('../three/sharp-people')>();
  return {
    ...real,
    createSharpPeople: (options: Parameters<typeof real.createSharpPeople>[0]) => {
      const manager = real.createSharpPeople({
        ...options,
        load: (name) => new Promise((resolve) => waiting.push(() => resolve(sharps.get(name) ?? null))),
      });
      made.push(manager);
      return manager;
    },
  };
});

async function land(): Promise<void> {
  for (const resolve of waiting.splice(0)) resolve();
  await Promise.resolve();
  await Promise.resolve();
}

let scene: THREE.Scene;
let people: THREE.Object3D[];
const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 100);

beforeAll(async () => {
  const { sharpBodyFrom } = await vi.importActual<typeof import('../three/sharp-people')>('../three/sharp-people');
  const parse = (file: Parameters<typeof peopleGlbWithoutImages>[0]) => new GLTFLoader().parseAsync(peopleGlbWithoutImages(file), '');
  const first = await parse('people-rb.glb');
  const more = await parse('people-rb-more.glb');
  const model = preparePeopleModel(THREE, more.scenes, more.animations, cloneSkinned, preparePeopleModel(THREE, first.scenes, first.animations, cloneSkinned));
  for (const body of model.bodies) sharps.set(body.name, sharpBodyFrom(body.name, (await parse(`people-rb-sharp-${body.name}.glb`)).scene));
  scene = new THREE.Scene();
  // Eight people, one of each body, in an arc 3 m in front of the camera.
  people = model.bodies.map((body, i) => {
    const person = clonePerson(body);
    const angle = ((i - 3.5) / 3.5) * 0.4;
    person.position.set(Math.sin(angle) * 3, 0, -Math.cos(angle) * 3);
    scene.add(person);
    return person;
  });
  camera.position.set(0, 0.9, 0);
  camera.lookAt(0, 0.9, -3);
  camera.updateMatrixWorld();
});

afterEach(() => {
  cleanup();
  made.length = 0;
  waiting.length = 0;
});

function mount() {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  const steps = new Set<(delta: number) => boolean>();
  const invalidate = vi.fn();
  const sceneRefs: UseSharpPeopleOptions['scene'] = {
    invalidate,
    addDecorativeStep: (step: (delta: number) => boolean) => {
      steps.add(step);
      return () => steps.delete(step);
    },
    threeModuleRef: { current: THREE as unknown as typeof import('../three/three-runtime') },
    sceneRef: { current: scene },
    cameraRef: { current: camera },
    rendererRef: { current: null },
  } as unknown as UseSharpPeopleOptions['scene'];
  const props: UseSharpPeopleOptions = { ready: true, photo: false, exploring: false, view2D: false, renderQuality: 'high', scene: sceneRefs };
  const hook = renderHook((next: Partial<UseSharpPeopleOptions>) => useSharpPeople({ ...props, ...next }), { initialProps: {} });
  const tick = async () => {
    await act(async () => {
      for (const step of [...steps]) step(SHARP_CHECK_SECONDS);
      await land();
      for (const step of [...steps]) step(SHARP_CHECK_SECONDS);
    });
  };
  const started = () => vi.waitFor(() => expect(made.length).toBeGreaterThan(0));
  return { hook, steps, tick, started, invalidate };
}

const sharpWorn = () => made[0]!.stats().worn;

describe('useSharpPeople over time (#1208 review)', () => {
  it('EXPLORE, then photo mode, then neither: capped throughout, everything freed on leaving', async () => {
    const { hook, steps, tick, started, invalidate } = mount();
    expect(hook.result.current).toBeNull();
    expect(steps.size).toBe(0);
    hook.rerender({ exploring: true });
    expect(hook.result.current).toBe('close');
    await started();
    await vi.waitFor(() => expect(steps.size).toBe(1));
    for (let i = 0; i < 6; i++) {
      await tick();
      const { loaded, pending } = made[0]!.stats();
      expect(loaded.length).toBeLessThanOrEqual(MAX_SHARP_BODIES);
      expect(loaded.length + pending.length).toBeLessThanOrEqual(MAX_SHARP_BODIES + 1);
    }
    expect(sharpWorn()).toBeGreaterThan(0);
    expect(sharpWorn()).toBeLessThanOrEqual(MAX_SHARP_BODIES);
    // Photo mode taken from EXPLORE: the same manager carries on.
    hook.rerender({ exploring: true, photo: true });
    expect(hook.result.current).toBe('photo');
    for (let i = 0; i < 6; i++) await tick();
    expect(made).toHaveLength(1);
    expect(made[0]!.stats().loaded.length).toBeLessThanOrEqual(MAX_SHARP_BODIES);
    expect(made[0]!.stats().worn).toBeLessThanOrEqual(MAX_SHARP_BODIES);
    // Leaving both: the step goes, everyone is light again, nothing held.
    invalidate.mockClear();
    hook.rerender({});
    expect(hook.result.current).toBeNull();
    expect(steps.size).toBe(0);
    expect(made[0]!.stats()).toEqual({ loaded: [], pending: [], worn: 0 });
    expect(invalidate).toHaveBeenCalled();
    const { sharpBodyOf } = await vi.importActual<typeof import('../three/sharp-people')>('../three/sharp-people');
    expect(people.every((person) => sharpBodyOf(person) === null)).toBe(true);
  });

  it('a photo waits for the bodies in frame still loading, not past the limit', async () => {
    const { hook, started } = mount();
    hook.rerender({ photo: true });
    await started();
    const letGo = holdSharpCapture({ kind: 'still' });
    let done = false;
    const ready = sharpPeopleReady(2000).then(() => (done = true));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
    expect(done).toBe(false);
    await act(async () => {
      await land();
      await ready;
    });
    expect(done).toBe(true);
    expect(made[0]!.stats().worn).toBeGreaterThan(0);
    letGo();
    // Nothing loading and nothing landing: the limit ends the wait.
    hook.rerender({});
    hook.rerender({ photo: true });
    await vi.waitFor(() => expect(made).toHaveLength(2));
    const at = performance.now();
    await act(async () => {
      await sharpPeopleReady(100);
    });
    expect(performance.now() - at).toBeLessThan(1000);
  });

  it('never on the Low tier, nor while the plan shows', () => {
    const { hook, steps } = mount();
    hook.rerender({ photo: true, renderQuality: 'low' });
    expect(hook.result.current).toBeNull();
    hook.rerender({ exploring: true, view2D: true });
    expect(hook.result.current).toBeNull();
    expect(steps.size).toBe(0);
  });
});
