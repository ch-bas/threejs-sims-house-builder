/**
 * The pet that lives in the house (#1123): what it does, as plain data. In
 * EXPLORE the placed `pet` item walks (one per house in v1): it follows the
 * people about, eats from its bowl, naps in its bed, in a patch of sun under
 * a window or up on the cat tree, and with a pet flap in an outside wall of
 * the ground storey it goes out into the garden in garden hours. The scene
 * side lives in `hooks/pet-runtime.ts`, loaded only when a pet is about.
 *
 * Pure: no React, no three.js. Built when the floor changes, never per frame,
 * except the plan picker, which allocates nothing.
 */

import { isInsideBuilding, shellWalls, type FootprintBuilding } from './footprint';
import { t } from './i18n';
import { isSleepHour } from './npc-schedule';
import { openingOutsideSide } from './opening-walls';
import { windowSillHeight } from './street';
import { letsSunIn } from './sun-hours';
import type { FloorLayout, FurnitureItem } from './types';

export const PET_TYPE = 'pet';
export const PET_BED_TYPE = 'pet-bed';
export const PET_BOWL_TYPE = 'pet-bowl';
export const CAT_TREE_TYPE = 'cat-tree';
export const PET_FLAP_TYPE = 'pet-flap';

/** The top of a pet bed's cushion, as a share of the bed's height (the builder reads it too). */
export const PET_BED_CUSHION = 0.55;
/** The top of a cat tree's highest platform, as a share of its height (the builder reads it too). */
export const CAT_TREE_PERCH = 0.86;

/** How far in front of a bed, bowl or cat tree the pet stops before it steps in, jumps up or eats (m). */
const APPROACH_GAP = 0.32;
/** Where the pet stands to eat: this far in front of the bowl's front edge (m). */
const BOWL_STAND_GAP = 0.18;

/** The one pet that walks: its storey and its item. */
export interface LivingPet {
  floorIndex: number;
  item: FurnitureItem;
}

/**
 * The pet that lives (#1123): the first placed pet, lowest storey first. One
 * per house in v1; any others stay as placed.
 */
export function livingPetOf(floors: readonly Pick<FloorLayout, 'items'>[]): LivingPet | null {
  for (let floorIndex = 0; floorIndex < floors.length; floorIndex++) {
    const item = floors[floorIndex]?.items.find((entry) => entry.type === PET_TYPE && entry.position !== undefined);
    if (item) return { floorIndex, item };
  }
  return null;
}

/**
 * The floors without item `id` (null: the same array): while the pet walks,
 * the walkers and the player don't bump into the spot it was placed on.
 */
export function floorsWithout<F extends Pick<FloorLayout, 'items'>>(floors: readonly F[], id: string | null): readonly F[] {
  if (id === null) return floors;
  let changed = false;
  const next = floors.map((floor) => {
    if (!floor.items.some((item) => item.id === id)) return floor;
    changed = true;
    return { ...floor, items: floor.items.filter((item) => item.id !== id) };
  });
  return changed ? next : floors;
}

/** What a pet uses: its bed, its bowl, a cat tree, or a patch of sun. */
export type PetSpotKind = 'bed' | 'bowl' | 'tree' | 'sun';

export interface PetSpot {
  kind: PetSpotKind;
  /** The item it belongs to; the window for a patch of sun. */
  itemId: string;
  /** Where the pet settles: on the bed, at the bowl, on the perch, in the sun. */
  x: number;
  z: number;
  /** Where it walks to first, on free floor: then it steps (or jumps) the rest. */
  approachX: number;
  approachZ: number;
  /** The heading it settles to (the way its nose points). */
  heading: number;
  /** How high it settles above the floor: the cushion, the perch. */
  lift: number;
}

/** A point in an item's frame (front +z) in world terms. */
function local(item: FurnitureItem, lx: number, lz: number): { x: number; z: number } {
  const r = item.rotation ?? 0;
  const { x, z } = item.position!;
  return { x: x + lx * Math.cos(r) + lz * Math.sin(r), z: z - lx * Math.sin(r) + lz * Math.cos(r) };
}

/** The heading from (ax, az) towards (bx, bz): a group's rotation.y that points its +z there. */
export function headingTo(ax: number, az: number, bx: number, bz: number): number {
  return Math.atan2(bx - ax, bz - az);
}

/**
 * The pet's beds, bowls and cat trees on a storey (#1123): each with where
 * the pet settles and the free floor in front of it where it arrives first.
 */
export function findPetSpots(items: readonly FurnitureItem[]): PetSpot[] {
  const spots: PetSpot[] = [];
  for (const item of items) {
    if (!item.position) continue;
    const r = item.rotation ?? 0;
    const front = item.depth / 2;
    if (item.type === PET_BED_TYPE) {
      const approach = local(item, 0, front + APPROACH_GAP);
      // Curled up in the middle, nose to the open front.
      spots.push({ kind: 'bed', itemId: item.id, ...item.position, approachX: approach.x, approachZ: approach.z, heading: r, lift: item.height * PET_BED_CUSHION });
    } else if (item.type === PET_BOWL_TYPE) {
      const stand = local(item, 0, front + BOWL_STAND_GAP);
      const approach = local(item, 0, front + APPROACH_GAP);
      // Facing the bowl: its back to the room.
      spots.push({ kind: 'bowl', itemId: item.id, x: stand.x, z: stand.z, approachX: approach.x, approachZ: approach.z, heading: r + Math.PI, lift: 0 });
    } else if (item.type === CAT_TREE_TYPE) {
      const approach = local(item, 0, front + APPROACH_GAP);
      spots.push({ kind: 'tree', itemId: item.id, ...item.position, approachX: approach.x, approachZ: approach.z, heading: r, lift: item.height * CAT_TREE_PERCH });
    }
  }
  return spots;
}

/** A sun at least this strong (1 = a clear noon) leaves a patch warm enough to nap in. */
export const SUNNY_STRENGTH = 0.35;
/** The sun must stand at least this high (the y of its unit direction) to reach the floor. */
const SUN_MIN_RISE = 0.1;
/** The light must come in at least this square to the window (cos of the angle to its normal). */
const SUN_MIN_FACING = 0.25;
/** A patch of sun lies between these distances from its window (m). */
const SUN_PATCH_NEAR = 0.45;
const SUN_PATCH_FAR = 2.6;

/** The sun as the scene has it: a direction toward it, and its strength (1 = a clear noon). */
export interface PetSun {
  x: number;
  y: number;
  z: number;
  strength: number;
}

/**
 * Where the sun lies on the floor (#1123): for each window (or glazed door)
 * in an outside wall the sun shines through, the middle of the patch it
 * throws, from the middle of the glass along the light. A thin or low sun,
 * or one that shines along the wall, throws none.
 */
export function sunnySpots(items: readonly FurnitureItem[], building: FootprintBuilding, sun: PetSun): PetSpot[] {
  if (!(sun.strength >= SUNNY_STRENGTH)) return [];
  const across = Math.hypot(sun.x, sun.z);
  if (!(sun.y > SUN_MIN_RISE) || across < 1e-6) return [];
  // The light travels away from the sun.
  const lx = -sun.x / across;
  const lz = -sun.z / across;
  const spots: PetSpot[] = [];
  for (const item of items) {
    if (!item.position || !letsSunIn(item)) continue;
    const side = openingOutsideSide(item, building);
    if (side === 0) continue;
    const r = item.rotation ?? 0;
    // Inward: against the outward normal.
    const ix = -Math.sin(r) * side;
    const iz = -Math.cos(r) * side;
    if (lx * ix + lz * iz < SUN_MIN_FACING) continue;
    const sill = item.type === 'window' ? windowSillHeight(item) : 0;
    const middle = sill + item.height / 2;
    const reach = Math.max(SUN_PATCH_NEAR, Math.min(SUN_PATCH_FAR, (middle * across) / sun.y));
    const x = item.position.x + lx * reach;
    const z = item.position.z + lz * reach;
    if (!isInsideBuilding(building, x, z)) continue;
    // It walks up along the light and lies down facing the window.
    const approachX = x - lx * APPROACH_GAP;
    const approachZ = z - lz * APPROACH_GAP;
    spots.push({ kind: 'sun', itemId: item.id, x, z, approachX, approachZ, heading: Math.atan2(-lx, -lz), lift: 0 });
  }
  return spots;
}

/** The pet's needs, 1 = met, running down toward 0. */
export interface PetNeeds {
  hunger: number;
  energy: number;
  company: number;
}

/** Seconds each need takes to run down from met to empty. */
const NEED_SECONDS: Readonly<PetNeeds> = { hunger: 240, energy: 300, company: 150 };
/** Under this a need is what the pet goes for next. */
export const PET_NEED_URGENT = 0.4;

export function freshPetNeeds(random: () => number): PetNeeds {
  return { hunger: 0.5 + random() * 0.5, energy: 0.5 + random() * 0.5, company: 0.3 + random() * 0.5 };
}

export function decayPetNeeds(needs: PetNeeds, seconds: number): void {
  needs.hunger = Math.max(0, needs.hunger - seconds / NEED_SECONDS.hunger);
  needs.energy = Math.max(0, needs.energy - seconds / NEED_SECONDS.energy);
  needs.company = Math.max(0, needs.company - seconds / NEED_SECONDS.company);
}

/** What the pet sets off to do next. */
export type PetPlanKind = 'eat' | 'nap' | 'perch' | 'follow' | 'wander';

export interface PetPlan {
  kind: PetPlanKind;
  /** The spot for eat, nap and perch; null otherwise. */
  spot: PetSpot | null;
  /** The person followed (an index into `people`), -1 otherwise. */
  person: number;
}

/** Someone the pet can follow on its storey. */
export interface PetPerson {
  x: number;
  z: number;
}

/** A chance, at a stop with nothing pressing, of going after someone, and of climbing the cat tree. */
const FOLLOW_CHANCE = 0.45;
const PERCH_CHANCE = 0.2;
/** A doze in the sun or the bed when nothing is pressing. */
const DOZE_CHANCE = 0.15;

function nearest(spots: readonly PetSpot[], kinds: readonly PetSpotKind[], x: number, z: number, usable: (spot: PetSpot) => boolean): PetSpot | null {
  let best: PetSpot | null = null;
  let bestGap = Number.POSITIVE_INFINITY;
  for (const spot of spots) {
    if (!kinds.includes(spot.kind) || !usable(spot)) continue;
    const gap = Math.hypot(spot.approachX - x, spot.approachZ - z);
    if (gap < bestGap) {
      best = spot;
      bestGap = gap;
    }
  }
  return best;
}

const NAP_SPOTS: readonly PetSpotKind[] = ['bed', 'sun', 'tree'];
const BED: readonly PetSpotKind[] = ['bed'];
const BOWL: readonly PetSpotKind[] = ['bowl'];
const TREE: readonly PetSpotKind[] = ['tree'];

/**
 * What the pet does next (#1123), from where it stands: at night it sleeps
 * (bed, then the cat tree, else it wanders), a hungry pet eats, a tired one
 * naps in its bed or a patch of sun, a lonely one goes after the nearest
 * person; otherwise now and then it follows someone, climbs the cat tree or
 * dozes, and else it wanders. `usable` turns down spots it can't reach.
 */
export function choosePetPlan(
  needs: PetNeeds,
  spots: readonly PetSpot[],
  people: readonly PetPerson[],
  x: number,
  z: number,
  hour: number,
  random: () => number,
  usable: (spot: PetSpot) => boolean = () => true
): PetPlan {
  const plan = (kind: PetPlanKind, spot: PetSpot | null = null, person = -1): PetPlan => ({ kind, spot, person });
  if (isSleepHour(hour)) {
    const bed = nearest(spots, BED, x, z, usable) ?? nearest(spots, TREE, x, z, usable);
    if (bed) return plan('nap', bed);
  }
  if (needs.hunger < PET_NEED_URGENT) {
    const bowl = nearest(spots, BOWL, x, z, usable);
    if (bowl) return plan('eat', bowl);
  }
  if (needs.energy < PET_NEED_URGENT) {
    const bed = nearest(spots, NAP_SPOTS, x, z, usable);
    if (bed) return plan('nap', bed);
  }
  const person = nearestPerson(people, x, z);
  if (person >= 0 && (needs.company < PET_NEED_URGENT || random() < FOLLOW_CHANCE)) return plan('follow', null, person);
  const roll = random();
  if (roll < PERCH_CHANCE) {
    const tree = nearest(spots, TREE, x, z, usable);
    if (tree) return plan('perch', tree);
  } else if (roll < PERCH_CHANCE + DOZE_CHANCE) {
    const bed = nearest(spots, NAP_SPOTS, x, z, usable);
    if (bed) return plan('nap', bed);
  }
  return plan('wander');
}

export function nearestPerson(people: readonly PetPerson[], x: number, z: number): number {
  let best = -1;
  let bestGap = Number.POSITIVE_INFINITY;
  people.forEach((person, index) => {
    const gap = Math.hypot(person.x - x, person.z - z);
    if (gap < bestGap) {
      best = index;
      bestGap = gap;
    }
  });
  return best;
}

/** What using a spot meets: food at the bowl, rest elsewhere. */
export function refillPetNeed(needs: PetNeeds, kind: PetPlanKind): void {
  if (kind === 'eat') needs.hunger = 1;
  else if (kind === 'nap' || kind === 'perch') needs.energy = Math.min(1, needs.energy + (kind === 'nap' ? 1 : 0.35));
  else if (kind === 'follow') needs.company = 1;
}

/** How long a use lasts, in real seconds: [min, max]. */
export const PET_USE_SECONDS: Readonly<Record<'eat' | 'nap' | 'perch', readonly [number, number]>> = {
  eat: [5, 8],
  nap: [25, 45],
  perch: [10, 18],
};
/** A night's sleep is longer: up at morning, or after this. */
export const PET_SLEEP_SECONDS: readonly [number, number] = [60, 90];

/** Room the flap is given in the pet's own nav: as wide as a door, so its body fits (m). */
export const PET_FLAP_GAP = 0.9;
/** A flap is in an outside wall when its middle is this close to the wall's line (m). */
const FLAP_WALL_REACH = 0.3;

/**
 * The pet flaps of the ground storey's items as doors in the shell (#1123),
 * for the pet's nav only: a gap the size of a door centred on each flap
 * standing against an outside wall, on that wall's line. A flap anywhere
 * else is no way out.
 */
export function petFlapDoors(items: readonly FurnitureItem[], building: FootprintBuilding): FurnitureItem[] {
  const doors: FurnitureItem[] = [];
  const walls = shellWalls(building);
  for (const item of items) {
    if (item.type !== PET_FLAP_TYPE || !item.position) continue;
    const { x, z } = item.position;
    for (const wall of walls) {
      const alongX = wall.z1 === wall.z2;
      const low = alongX ? Math.min(wall.x1, wall.x2) : Math.min(wall.z1, wall.z2);
      const high = alongX ? Math.max(wall.x1, wall.x2) : Math.max(wall.z1, wall.z2);
      const along = alongX ? x : z;
      const gap = alongX ? Math.abs(z - wall.z1) : Math.abs(x - wall.x1);
      if (gap > FLAP_WALL_REACH || along < low || along > high) continue;
      // The gap stays within the wall: a flap by a corner opens along the wall, not round it.
      const width = Math.min(PET_FLAP_GAP, high - low);
      const middle = Math.max(low + width / 2, Math.min(high - width / 2, along));
      doors.push({
        id: `${item.id}:way-out`,
        type: 'door',
        name: 'Pet flap',
        width,
        depth: 0.12,
        height: 2,
        color: item.color,
        icon: item.icon,
        position: alongX ? { x: middle, z: wall.z1 } : { x: wall.x1, z: middle },
        rotation: alongX ? 0 : Math.PI / 2,
      });
      break;
    }
  }
  return doors;
}

/**
 * A storey's items as the pet's nav reads them: without the pets and the
 * flaps (it walks where it was placed, and through its flap), and on the
 * ground storey with each flap in an outside wall as a door (`petFlapDoors`).
 */
export function petNavItems(items: readonly FurnitureItem[], floorIndex: number, building: FootprintBuilding): FurnitureItem[] {
  const kept = items.filter((item) => item.type !== PET_TYPE && item.type !== PET_FLAP_TYPE);
  return floorIndex === 0 ? [...kept, ...petFlapDoors(items, building)] : kept;
}

/**
 * The selected pet flap's note for the popover (#1123), or null when it
 * leads out: it must stand against an outside wall of the ground storey,
 * with something in the garden to go out for (`gardenThere`, `hasGarden`).
 */
export function petFlapNote(item: FurnitureItem, building: FootprintBuilding, floorIndex: number, gardenThere: boolean): string | null {
  if (item.type !== PET_FLAP_TYPE || !item.position) return null;
  if (floorIndex !== 0) return t('aItem.petFlapUpstairs');
  if (petFlapDoors([item], building).length === 0) return t('aItem.petFlapNoWall');
  return gardenThere ? null : t('aItem.petFlapNoGarden');
}

/** Whether the ground storey's items include a flap the pet can go out by. */
export function hasPetFlapOut(items: readonly FurnitureItem[], building: FootprintBuilding): boolean {
  return petFlapDoors(items, building).length > 0;
}
