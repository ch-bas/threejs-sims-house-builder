import { ALL_BODIES, WORK_BODIES } from '../lib/person-measures';
import { MORE_PEOPLE_TIMEOUT_MS, type PeopleModel, type PersonBody, extendPeopleModel, getPeopleModel, peopleLoaders, peopleModelRoot, pickBody, preparePeopleModel } from './people-model';

type ThreeModule = typeof import('./three-runtime');

/**
 * #1207: the people in work clothes (lib/person-measures WORK_BODIES), in
 * assets/people-rb-work.glb, about 1 MB. Fetched only when one is shown (a
 * career client at the hand-over, the delivery) and once the first people
 * file is in: each plays the clips of the first body on its skeleton, so a
 * house that never shows one never downloads it. Added to the people model
 * as it arrives (`extendPeopleModel`); a failure or `MORE_PEOPLE_TIMEOUT_MS`
 * settles it for good, and whoever asked keeps an everyday body.
 */

let pending: Promise<boolean> | null = null;
let failed = false;
const listeners = new Set<() => void>();

/** Whether the work bodies are in the people model now. */
export function workPeopleReady(): boolean {
  return getPeopleModel()?.bodies.some((body) => body.name === WORK_BODIES[0]!.name) ?? false;
}

/** Calls `listener` once the work bodies settle (in, or failed for good). Returns the unsubscribe. */
export function subscribeWorkPeople(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Fetches people-rb-work.glb once the first people file is in, and adds its
 * bodies to the model. True once they are in; false while the first file
 * isn't (nothing is fetched then), and for good after a failure.
 */
export function loadWorkPeople(THREE: ThreeModule): Promise<boolean> {
  if (workPeopleReady()) return Promise.resolve(true);
  if (failed || !getPeopleModel()) return Promise.resolve(false);
  if (!pending) {
    const root = peopleModelRoot();
    let timer: ReturnType<typeof setTimeout> | undefined;
    pending = (async () => {
      const { GLTFLoader, cloneSkinned } = await peopleLoaders();
      // webpack emits the file with a content hash, as the other people files.
      const url = new URL('../assets/people-rb-work.glb', import.meta.url).href;
      const fetched = new GLTFLoader().loadAsync(url);
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), MORE_PEOPLE_TIMEOUT_MS);
      });
      try {
        const gltf = await Promise.race([fetched, timeout]);
        if (gltf === null) throw new Error(`no answer in ${MORE_PEOPLE_TIMEOUT_MS / 1000} s`);
        // The first file's model swapped meanwhile (tests): drop it.
        if (peopleModelRoot() !== root) return false;
        extendPeopleModel((current) => preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned, current));
        return true;
      } catch (error) {
        fetched.catch(() => {});
        failed = true;
        console.warn('The people in work clothes failed to load; everyday people stand in.', error);
        return false;
      } finally {
        clearTimeout(timer);
        pending = null;
        for (const listener of [...listeners]) listener();
      }
    })();
  }
  return pending;
}

/** Tests only: forget what was loaded. */
export function resetWorkPeopleForTests(): void {
  pending = null;
  failed = false;
}

/**
 * The body a person asked for by name wears (#1207): that one when it is in
 * the model; until it is (the work file not in yet, or failed), the first
 * body on its skeleton; for a name no file has, the seed's pick.
 */
export function bodyNamed(model: PeopleModel, name: string, seed: number): PersonBody {
  const own = model.bodies.find((body) => body.name === name);
  if (own) return own;
  const skeleton = ALL_BODIES.find((spec) => spec.name === name)?.skeleton;
  return (skeleton && model.bodies.find((body) => body.skeleton === skeleton)) || pickBody(model, seed);
}
