import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MORE_PEOPLE_TIMEOUT_MS, type PeopleModel, loadMorePeople, morePeopleBodies, peopleModelStage, setPeopleModelForTests } from './people-model';

// A file that never arrives (no error, no end): the load gives up after
// MORE_PEOPLE_TIMEOUT_MS as if it had failed, so the walkers get dressed and
// an export goes ahead with the first two bodies. Which files answer is set
// per test: `answering` names the ones that load (empty) at once.
const answering = new Set<string>();
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync(url: string): Promise<unknown> {
      for (const name of answering) if (url.includes(name)) return Promise.resolve({ scenes: [], animations: [] });
      return new Promise<never>(() => {});
    }
  },
}));

afterEach(() => {
  vi.useRealTimers();
  answering.clear();
  setPeopleModelForTests(null);
});

describe('people-rb-more.glb and people-rb-clips.glb that stall', () => {
  it('settle after the timeout, the first model standing in', async () => {
    vi.useFakeTimers();
    const first = { bodies: [] } as unknown as PeopleModel;
    setPeopleModelForTests(first, false);
    expect(peopleModelStage()).toBe(1);
    let result: PeopleModel | null | undefined;
    void loadMorePeople(THREE).then((model) => (result = model));
    await vi.advanceTimersByTimeAsync(MORE_PEOPLE_TIMEOUT_MS - 1000);
    expect(result).toBeUndefined();
    expect(peopleModelStage()).toBe(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(result).toBe(first);
    expect(peopleModelStage()).toBe(3);
  });

  it('a stalled clips file doesn’t keep the bodies back: they are published as they arrive (review of #1194)', async () => {
    vi.useFakeTimers();
    answering.add('people-rb-more');
    const first = { bodies: [] } as unknown as PeopleModel;
    setPeopleModelForTests(first, false);
    let bodies = false;
    void morePeopleBodies(THREE).then(() => (bodies = true));
    await vi.advanceTimersByTimeAsync(100);
    // The walkers are dressed now, long before the clips' 20 s are up.
    expect(bodies).toBe(true);
    expect(peopleModelStage()).toBe(2);
    await vi.advanceTimersByTimeAsync(MORE_PEOPLE_TIMEOUT_MS);
    expect(peopleModelStage()).toBe(3);
  });
});
