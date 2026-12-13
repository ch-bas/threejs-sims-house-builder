import { doorSoundOf } from '../lib/ambience';
import { DOOR_LEAF_NAME, DOOR_LEAF_PARTS, DOOR_SHUT, doorLeafAngle, doorLeafOpenness, stepDoorSwing, type DoorSwingState } from '../lib/door-swing';
import { FURNITURE_REVISION_KEY } from './drag-handlers';
import { ROOM_OBJECT_TAGS } from './room-builder';
import type { DoorSound } from '../lib/ambience';
import type { NpcHandOff } from '../lib/npc-bodies';
import type * as ThreeNS from 'three';

interface DoorLeaf {
  group: ThreeNS.Object3D;
  pivot: ThreeNS.Object3D;
  state: DoorSwingState;
  /** −1 on a leaf hung on the +X jamb, which turns the other way (#922); a bi-fold's second panel −2 or so (#1034). */
  sign: number;
  /** A sliding pane's full travel along local X, and where it rests shut; null for a turning leaf. */
  slide: { travel: number; shutX: number } | null;
  /** A garage door's full turn about its head, local X (#1034); null for any other leaf. */
  tilt: number | null;
  /** The side a door set to open out always opens to (#917); absent, away from the walker. */
  side?: 1 | -1;
}

/** Turn or slide a leaf to a swing state. */
function poseLeaf(leaf: DoorLeaf): void {
  if (leaf.slide) leaf.pivot.position.x = leaf.slide.shutX + leaf.slide.travel * doorLeafOpenness(leaf.state);
  else if (leaf.tilt !== null) leaf.pivot.rotation.x = leaf.tilt * doorLeafOpenness(leaf.state);
  else leaf.pivot.rotation.y = leaf.state.open > 0 ? leaf.sign * doorLeafAngle(leaf.state) : 0;
}

/** Someone who opens doors (the player or a walker): plan position and the storey its feet are on. */
export interface DoorWalker {
  x: number;
  z: number;
  floorIndex: number;
}

/**
 * Everyone who opens doors now, into `out` (#908): the player while
 * walking, and the walkers shown, from the hand-off their step keeps
 * current. Under reduced motion the walkers stand still where they spawned
 * (`use-npcs`), so they are left out with `walkers` false: only someone
 * moving opens a door. `out` and its entries are reused: no allocation
 * once it has grown to the head count.
 */
export function doorWalkersOf(handOff: NpcHandOff, out: DoorWalker[], walkers = true): readonly DoorWalker[] {
  const { player, bodies } = handOff;
  let count = 0;
  if (player.present) count = putDoorWalker(out, count, player.x, player.z, player.floorIndex);
  // Not the visitor (the delivery, #1207): it knocks on a shut door.
  if (walkers) for (const body of bodies) if (body !== handOff.visitor) count = putDoorWalker(out, count, body.collider.cx, body.collider.cz, body.floorIndex);
  // The pet (#1123), which only walks with motion on.
  const pet = handOff.pet;
  if (walkers && pet) count = putDoorWalker(out, count, pet.collider.cx, pet.collider.cz, pet.floorIndex);
  out.length = count;
  return out;
}

function putDoorWalker(out: DoorWalker[], index: number, x: number, z: number, floorIndex: number): number {
  const entry = out[index];
  if (entry) {
    entry.x = x;
    entry.z = z;
    entry.floorIndex = floorIndex;
  } else out.push({ x, z, floorIndex });
  return index + 1;
}

export interface DoorSwinger {
  /**
   * One frame: swing every door toward what the nearest person on its
   * storey asks (#908), away from that person's side. Touches only the
   * leaves' pose (a turn, a slide or a garage door's tilt; the furniture groups are kept, #404). True when
   * a leaf moved. A leaf in motion gets a new small swing state each frame;
   * the leaves are re-collected only when the furniture is rebuilt.
   */
  step(walkers: readonly DoorWalker[], seconds: number, reducedMotion: boolean): boolean;
  /** Shut every door at once (leaving EXPLORE). True when one was open. */
  shutAll(): boolean;
}

/**
 * Drives the door leaves in the scene for the people in it: the
 * first-person walker (#605) and the walkers (#908).
 * The furniture groups are found again whenever the furniture effect bumps
 * its revision, so a door rebuilt mid-walk is picked up, shut.
 * `onSettled` runs once the leaves stop, not per frame: the static shadow
 * map is redrawn then (a moving leaf keeps its old shadow meanwhile).
 * `onSound` hears a door start to open or come shut (#911), once per door
 * however many leaves it has, with its plan position and storey.
 */
export function createDoorSwinger(
  scene: ThreeNS.Object3D,
  onSettled?: () => void,
  onSound?: (sound: DoorSound, x: number, z: number, floorIndex: number) => void
): DoorSwinger {
  let revision: unknown = Symbol('unread');
  let leaves: DoorLeaf[] = [];
  let swinging = false;
  // The doors heard this frame: a double door's two leaves are one sound.
  const heard = new Set<ThreeNS.Object3D>();

  const collect = (): DoorLeaf[] => {
    const current = scene.userData[FURNITURE_REVISION_KEY];
    if (current === revision) return leaves;
    revision = current;
    const previous = new Map(leaves.map((leaf) => [leaf.pivot, leaf.state]));
    leaves = [];
    for (const group of scene.children) {
      if (group.userData.type !== ROOM_OBJECT_TAGS.Furniture) continue;
      // A double door has two leaves (#922): every part by that name.
      group.traverse((pivot) => {
        if (pivot.name !== DOOR_LEAF_NAME) return;
        const part = DOOR_LEAF_PARTS.get(pivot);
        const sign = part?.sign ?? 1;
        const travel = part?.slide;
        // A rebuilt pane is new and shut; a kept one stays where its state put it, so read the rest from that.
        const state = previous.get(pivot) ?? DOOR_SHUT;
        const slide = travel !== undefined ? { travel, shutX: pivot.position.x - travel * doorLeafOpenness(state) } : null;
        leaves.push({ group, pivot, state, sign, slide, tilt: part?.tilt ?? null, ...(part?.side ? { side: part.side } : {}) });
      });
    }
    return leaves;
  };

  return {
    step(walkers, seconds, reducedMotion) {
      let moved = false;
      heard.clear();
      for (const leaf of collect()) {
        const { group } = leaf;
        // The nearest person on the door's storey decides how open it is
        // and, as it starts to open, which way it swings.
        let distance = Infinity;
        let dx = 0;
        let dz = 0;
        if (group.visible) {
          for (const walker of walkers) {
            if (group.userData.floorIndex !== walker.floorIndex) continue;
            const wx = walker.x - group.position.x;
            const wz = walker.z - group.position.z;
            const gap = Math.hypot(wx, wz);
            if (gap >= distance) continue;
            distance = gap;
            dx = wx;
            dz = wz;
          }
        }
        // Across the wall: the door's local +Z is (sin r, cos r) in plan.
        const localZ = dx * Math.sin(group.rotation.y) + dz * Math.cos(group.rotation.y);
        const next = stepDoorSwing(leaf.state, distance, localZ, seconds, reducedMotion, leaf.side);
        if (next === leaf.state) continue;
        // #911: a creak as a hinged leaf starts to open, a knock as any shuts.
        const sound = onSound && !heard.has(group) ? doorSoundOf(leaf.state.open, next.open) : null;
        if (sound && !(sound === 'open' && (leaf.slide || leaf.tilt !== null))) {
          heard.add(group);
          onSound?.(sound, group.position.x, group.position.z, group.userData.floorIndex as number);
        }
        leaf.state = next;
        poseLeaf(leaf);
        moved = true;
      }
      if (moved) swinging = true;
      else if (swinging) {
        swinging = false;
        onSettled?.();
      }
      return moved;
    },
    shutAll() {
      let moved = false;
      for (const leaf of leaves) {
        if (leaf.state.open === 0) continue;
        leaf.state = DOOR_SHUT;
        poseLeaf(leaf);
        moved = true;
      }
      if (moved || swinging) onSettled?.();
      swinging = false;
      return moved;
    },
  };
}
