import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MORE_PEOPLE_TIMEOUT_MS, type PeopleModel, loadMorePeople, peopleModelStage, setPeopleModelForTests } from './people-model';

// A second file that never arrives (no error, no end): the load gives up
// after MORE_PEOPLE_TIMEOUT_MS as if it had failed, so the walkers get
// dressed and an export goes ahead with the first two bodies.
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync(): Promise<never> {
      return new Promise<never>(() => {});
    }
  },
}));

afterEach(() => {
  vi.useRealTimers();
  setPeopleModelForTests(null);
});

describe('people-rb-more.glb that stalls', () => {
  it('settles at stage 2 after the timeout, the first model standing in', async () => {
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
    expect(peopleModelStage()).toBe(2);
  });
});
