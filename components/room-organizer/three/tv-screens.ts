import { ROOM_OBJECT_TAGS } from './room-builder';
import type * as ThreeNS from 'three';

/**
 * TV screens switched on in EXPLORE (#910). The screen glows through its
 * material's emissive colour only: no light is added (the lamp pool's size is
 * fixed, and a light count change recompiles every shader), no texture, so
 * nothing recompiles either. The screens are known by their material, in a
 * WeakSet rather than `userData`, which the GLB export would carry.
 */
const screens = new WeakSet<ThreeNS.Material>();
/** Scenes with a screen lit now: with none lit and none wanted, nothing is walked. */
const scenesLit = new WeakSet<ThreeNS.Object3D>();
/** Per scene, the TVs the player switched on (the store's session set) and those a walker is watching. */
const playerOn = new WeakMap<ThreeNS.Object3D, ReadonlySet<string>>();
const watchedOn = new WeakMap<ThreeNS.Object3D, ReadonlySet<string>>();
/**
 * Per scene, the watched TVs the player switched off in EXPLORE: the
 * player's `E` wins over the walker, who keeps sitting before a dark screen.
 * Session state like the player's switches, cleared when EXPLORE ends.
 */
const playerOff = new WeakMap<ThreeNS.Object3D, Set<string>>();
const NONE: ReadonlySet<string> = new Set();

/** A cool, bright picture: what a lit screen looks like across a dim room. */
export const TV_GLOW_COLOR = 0x9cc6ff;
export const TV_GLOW_INTENSITY = 0.95;

/** Marks `material` as a TV's screen (`buildTV`); it starts dark, as built. */
export function markTvScreen<T extends ThreeNS.Material>(material: T): T {
  screens.add(material);
  return material;
}

/** Whether `material` is a TV's screen, whose emissive colour this module owns (a drag's tint leaves it alone). */
export function isTvScreen(material: object): boolean {
  return screens.has(material as ThreeNS.Material);
}

/**
 * Whether TV `id` is lit now (#910): switched on by the player, or watched
 * by a walker and not switched off by the player. What the EXPLORE prompt
 * reads. `on`, the player's set, defaults to the one last painted; pass the
 * store's own to be current before its effect has run.
 */
export function tvLit(scene: ThreeNS.Object3D, id: string, on: ReadonlySet<string> = playerOn.get(scene) ?? NONE): boolean {
  if (on.has(id)) return true;
  return (watchedOn.get(scene) ?? NONE).has(id) && !(playerOff.get(scene) ?? NONE).has(id);
}

/** Whether a walker is watching TV `id` now. */
export function tvWatched(scene: ThreeNS.Object3D, id: string): boolean {
  return (watchedOn.get(scene) ?? NONE).has(id);
}

/**
 * The player switches a watched TV off (`off` true) or back on (false) in
 * EXPLORE (#910): the override wins over the walkers' set for that TV. True
 * when a screen changed.
 */
export function setTvPlayerOff(scene: ThreeNS.Object3D, id: string, off: boolean): boolean {
  let set = playerOff.get(scene);
  if (off === (set?.has(id) ?? false)) return false;
  if (!set) playerOff.set(scene, (set = new Set()));
  if (off) set.add(id);
  else set.delete(id);
  return repaint(scene);
}

/**
 * The player's `E` on TV `id` in EXPLORE (#910). On a lit TV it is a
 * switch-off that wins: the player's own switch goes (`switchTv`, the
 * store's toggle, when `playerOn` has it), and a walker's watching is
 * overridden, the walker staying put before a dark screen. On a dark one it
 * clears the override and switches it on for the player, so it stays on
 * once the walker leaves. True when a screen changed here (the store's
 * toggle repaints through its own effect).
 */
export function togglePlayerTv(scene: ThreeNS.Object3D, id: string, playerOnNow: ReadonlySet<string>, switchTv: (id: string) => void): boolean {
  if (tvLit(scene, id, playerOnNow)) {
    if (playerOnNow.has(id)) switchTv(id);
    return tvWatched(scene, id) && setTvPlayerOff(scene, id, true);
  }
  const changed = setTvPlayerOff(scene, id, false);
  if (!playerOnNow.has(id)) switchTv(id);
  return changed;
}

/**
 * Ends the player's overrides (#910): all of them when EXPLORE ends or a
 * house loads, or those for items `keep` turns down (deleted ones). True when a
 * screen changed.
 */
export function clearTvPlayerOff(scene: ThreeNS.Object3D, keep?: (id: string) => boolean): boolean {
  const set = playerOff.get(scene);
  if (!set || set.size === 0) return false;
  for (const id of [...set]) if (!keep?.(id)) set.delete(id);
  return repaint(scene);
}

function repaint(scene: ThreeNS.Object3D): boolean {
  return paintScreens(scene, playerOn.get(scene) ?? NONE, watchedOn.get(scene) ?? NONE);
}

/**
 * Lights the screens of the TVs in `on`, the player's switches, and of those
 * a walker is watching (`setWatchedTvs`) unless the player switched it off
 * (`setTvPlayerOff`), and darkens every other one. Each
 * value is written absolutely, so a furniture group kept across edits (#404)
 * or newly built lands on the same picture, and an empty set puts every
 * screen back as the builder made it. True when a screen changed. With no TV
 * on and none lit, it returns at once: an edit in a house nobody switched a
 * TV in walks nothing. (A rebuilt screen starts dark, so none can be lit
 * unseen.)
 */
export function applyTvScreens(scene: ThreeNS.Object3D, on: ReadonlySet<string>): boolean {
  playerOn.set(scene, on);
  return paintScreens(scene, on, watchedOn.get(scene) ?? NONE);
}

/**
 * The TVs a walker is watching now (#910): a walker that sits down (or
 * stands) to watch one switches it on, and off again when it gets up,
 * unless the player switched it on too. Kept apart from the player's set,
 * so a walker never turns off what the player turned on, and the walkers'
 * TVs light in DESIGN as well. The set is copied; an equal one changes
 * nothing. True when a screen changed.
 */
export function setWatchedTvs(scene: ThreeNS.Object3D, watched: ReadonlySet<string>): boolean {
  const last = watchedOn.get(scene) ?? NONE;
  if (sameIds(last, watched)) return false;
  watchedOn.set(scene, new Set(watched));
  return paintScreens(scene, playerOn.get(scene) ?? NONE, watched);
}

function sameIds(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

function paintScreens(scene: ThreeNS.Object3D, on: ReadonlySet<string>, watched: ReadonlySet<string>): boolean {
  if (on.size === 0 && watched.size === 0 && !scenesLit.has(scene)) return false;
  let changed = false;
  let anyLit = false;
  for (const group of scene.children) {
    if (group.userData.type !== ROOM_OBJECT_TAGS.Furniture) continue;
    const id = group.userData.id as string;
    const lit = on.has(id) || (watched.has(id) && !(playerOff.get(scene)?.has(id) ?? false));
    if (lit) anyLit = true;
    group.traverse((node) => {
      const material = (node as ThreeNS.Mesh).material as ThreeNS.Material | ThreeNS.Material[] | undefined;
      if (!material || Array.isArray(material) || !screens.has(material)) return;
      const screen = material as ThreeNS.MeshStandardMaterial;
      const color = lit ? TV_GLOW_COLOR : 0x000000;
      const intensity = lit ? TV_GLOW_INTENSITY : 1;
      if (screen.emissive.getHex() === color && screen.emissiveIntensity === intensity) return;
      screen.emissive.setHex(color);
      screen.emissiveIntensity = intensity;
      changed = true;
    });
  }
  if (anyLit) scenesLit.add(scene);
  else scenesLit.delete(scene);
  return changed;
}
