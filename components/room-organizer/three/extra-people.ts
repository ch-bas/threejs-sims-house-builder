import { ALL_BODIES, CHILD_BODIES, WORK_BODIES } from '../lib/person-measures';
import { MORE_PEOPLE_TIMEOUT_MS, type PeopleModel, type PersonBody, extendPeopleModel, getPeopleModel, peopleLoaders, peopleModelRoot, pickBody, preparePeopleModel } from './people-model';

type ThreeModule = typeof import('./three-runtime');

/**
 * The people files fetched only when one of their bodies is shown, once
 * the first people file is in (each plays the clips of the first body on
 * its skeleton), so a house that never shows one never downloads it:
 * - `work` (#1207): the people in work clothes (lib/person-measures
 *   WORK_BODIES), assets/people-rb-work.glb, about 1 MB: a career client
 *   at the hand-over, the delivery;
 * - `children` (#1197): the children (CHILD_BODIES),
 *   assets/people-rb-children.glb, about 330 KB: the children of a career
 *   household at the hand-over.
 * Each is added to the people model as it arrives (`extendPeopleModel`). A
 * failure or `MORE_PEOPLE_TIMEOUT_MS` settles that request (whoever asked
 * keeps an everyday body, the last resort) and holds off a new try for a
 * back-off (`RETRY_AFTER_MS`, doubled on each failure up to
 * `RETRY_MAX_MS`): a later hand-over asks again.
 */
export type ExtraPeopleFile = 'work' | 'children';

const FIRST_BODY: Readonly<Record<ExtraPeopleFile, string>> = { work: WORK_BODIES[0]!.name, children: CHILD_BODIES[0]!.name };
const WHAT: Readonly<Record<ExtraPeopleFile, string>> = { work: 'The people in work clothes', children: 'The children' };

/** The file's URL: webpack emits it with a content hash, as the other people files (a literal per file). */
function fileUrl(file: ExtraPeopleFile): string {
  return file === 'work' ? new URL('../assets/people-rb-work.glb', import.meta.url).href : new URL('../assets/people-rb-children.glb', import.meta.url).href;
}

/** The first back-off after a failure (ms), doubled on each one after, up to `RETRY_MAX_MS`. */
export const RETRY_AFTER_MS = 30_000;
export const RETRY_MAX_MS = 5 * 60_000;

const pending = new Map<ExtraPeopleFile, Promise<boolean>>();
/** Per file that failed: when, and how many times in a row. */
const failures = new Map<ExtraPeopleFile, { at: number; count: number }>();

/** Whether a file's last try failed and its back-off hasn't run out: asking now fetches nothing. */
export function extraPeopleFailed(file: ExtraPeopleFile, now = Date.now()): boolean {
  const failure = failures.get(file);
  return failure !== undefined && now - failure.at < Math.min(RETRY_MAX_MS, RETRY_AFTER_MS * 2 ** (failure.count - 1));
}
const listeners = new Set<() => void>();

/** Whether a file's bodies are in the people model now. */
export function extraPeopleReady(file: ExtraPeopleFile): boolean {
  return getPeopleModel()?.bodies.some((body) => body.name === FIRST_BODY[file]) ?? false;
}

/** Whether the work bodies are in the people model now. */
export function workPeopleReady(): boolean {
  return extraPeopleReady('work');
}

/** Calls `listener` whenever a file settles (in, or failed). Returns the unsubscribe. */
export function subscribeExtraPeople(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Fetches the file once the first people file is in, and adds its bodies
 * to the model. True once they are in; false while the first file isn't
 * (nothing is fetched then), and after a failure until its back-off ends.
 */
export function loadExtraPeople(THREE: ThreeModule, file: ExtraPeopleFile): Promise<boolean> {
  if (extraPeopleReady(file)) return Promise.resolve(true);
  if (extraPeopleFailed(file) || !getPeopleModel()) return Promise.resolve(false);
  let loading = pending.get(file);
  if (!loading) {
    const root = peopleModelRoot();
    let timer: ReturnType<typeof setTimeout> | undefined;
    loading = (async () => {
      const { GLTFLoader, cloneSkinned } = await peopleLoaders();
      const fetched = new GLTFLoader().loadAsync(fileUrl(file));
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), MORE_PEOPLE_TIMEOUT_MS);
      });
      try {
        const gltf = await Promise.race([fetched, timeout]);
        if (gltf === null) throw new Error(`no answer in ${MORE_PEOPLE_TIMEOUT_MS / 1000} s`);
        // The first file's model swapped meanwhile (tests): drop it.
        if (peopleModelRoot() !== root) return false;
        extendPeopleModel((current) => preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned, current));
        failures.delete(file);
        return true;
      } catch (error) {
        fetched.catch(() => {});
        failures.set(file, { at: Date.now(), count: (failures.get(file)?.count ?? 0) + 1 });
        console.warn(`${WHAT[file]} failed to load; everyday people stand in.`, error);
        return false;
      } finally {
        clearTimeout(timer);
        pending.delete(file);
        for (const listener of [...listeners]) listener();
      }
    })();
    pending.set(file, loading);
  }
  return loading;
}

/** The work bodies (`loadExtraPeople(THREE, 'work')`). */
export function loadWorkPeople(THREE: ThreeModule): Promise<boolean> {
  return loadExtraPeople(THREE, 'work');
}

/** Tests only: forget what was loaded. */
export function resetExtraPeopleForTests(): void {
  pending.clear();
  failures.clear();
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
