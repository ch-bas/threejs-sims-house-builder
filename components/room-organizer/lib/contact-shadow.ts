import { floorKeepOut, type KeepOutBuilding } from './floor-keep-out';
import { shellWalls } from './footprint';
import { restingParent } from './stacking';
import { floorElevation } from './storeys';
import type { Vec3 } from './sun-shadow';
import type { FurnitureItem } from './types';

/**
 * What the baked floor contact map of one storey shows (#754): where furniture
 * meets the floor and walls meet it, as data. Occlusion is static between
 * edits, so it is painted once instead of running screen-space AO, which cost
 * 40 to 70 ms a frame. three/contact-shadow.ts paints this plan.
 */

/** A soft dark footprint, in world metres; `rotation` is the item's own. */
export interface ContactBlob {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  raised: boolean;
  /** A person or a pet (#670): only the feet touch, so a small, soft patch. */
  figure?: true;
}

export interface ContactLine {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/** A rectangle wiped clean of shadow, such as a doorway or a stairwell. */
export interface ContactClearing {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
}

export interface ContactPlan {
  storey: number;
  floorY: number;
  width: number;
  depth: number;
  walls: ContactLine[];
  doors: ContactClearing[];
  blobs: ContactBlob[];
  holes: ContactClearing[];
}

/**
 * Standing on the floor across their whole footprint. A lamp, plant or pot is
 * narrower than its box, but its box is small, so the patch reads as its foot.
 * Stairs, straight or winder, fill their whole rectangle down to the floor.
 */
const SOLID_TYPES: ReadonlySet<string> = new Set([
  'armchair', 'sofa', 'bed', 'nightstand', 'wardrobe', 'dresser', 'bookshelf', 'cabinet', 'fridge', 'stove',
  'dishwasher', 'kitchen-sink', 'counter', 'toilet', 'bathtub', 'shower', 'bathroom-sink', 'tv', 'plant',
  'flowerpot', 'lamp', 'floor-lamp', 'stairs', 'microwave', 'washer',
  // Catalogue II (#1031)
  'recliner', 'loveseat', 'chaise-longue', 'ottoman', 'bean-bag',
  // Catalogue II (#1032)
  'single-bed', 'bunk-bed', 'day-bed', 'chest-of-drawers', 'blanket-box', 'coat-stand', 'shoe-cabinet',
  'display-cabinet', 'filing-cabinet', 'cube-shelving', 'wine-rack', 'toy-box',
  // Catalogue II (#1033)
  'kitchen-island', 'oven-tower', 'american-fridge', 'corner-counter', 'double-vanity', 'corner-shower',
  'tumble-dryer', 'laundry-basket',
  // Catalogue II (#1035)
  'upright-piano', 'aquarium', 'hifi-speakers', 'cactus', 'indoor-palm',
  // Catalogue II (#1034)
  'fireplace', 'column', 'room-divider',
  // #621: the treadmill's deck lies on the floor.
  'treadmill',
  // #1114: the wall bed's cabinet stands on the floor.
  'wall-bed',
]);

/** Carried on legs: a weaker, wider patch than something sitting on the floor. */
const RAISED_TYPES: ReadonlySet<string> = new Set([
  'table', 'dining-table', 'coffee-table', 'side-table', 'desk', 'chair', 'dining-chair', 'bench', 'bar-stool',
  // Catalogue II (#1031). The corner sofa is here, the weaker patch: its box is
  // bigger than the L standing in it.
  'office-chair', 'rocking-chair', 'high-chair', 'dining-bench', 'corner-sofa', 'round-dining-table', 'bistro-table',
  'console-table', 'farmhouse-table', 'glass-coffee-table', 'bar-table',
  // Catalogue II (#1032)
  'cot', 'vanity-table', 'sideboard', 'ladder-shelf',
  // Catalogue II (#1033): the bath stands on feet, the ironing board on its legs.
  'freestanding-bath', 'ironing-board',
  // Catalogue II (#1034): the stove stands on short legs.
  'wood-stove',
  // #621: the exercise bike stands on its two stabilisers.
  'exercise-bike',
  // #1114: the stair lift's rail stands on posts.
  'stair-lift',
]);

/**
 * Placed people and pets (#670). Their box is the space they take, wider
 * than where their feet meet the floor: the patch is this share of it.
 */
const FIGURE_TYPES: ReadonlySet<string> = new Set(['person', 'pet']);
const FIGURE_FOOT_SHARE = { width: 0.6, depth: 0.7 } as const;

/** How far a doorway's clearing reaches either side of its wall. */
const DOOR_REACH = 0.3;

export function contactBlob(item: FurnitureItem): ContactBlob | null {
  if (!item.position) return null;
  if (FIGURE_TYPES.has(item.type)) {
    return {
      id: item.id,
      x: item.position.x,
      z: item.position.z,
      width: item.width * FIGURE_FOOT_SHARE.width,
      depth: item.depth * FIGURE_FOOT_SHARE.depth,
      rotation: item.rotation ?? 0,
      raised: false,
      figure: true,
    };
  }
  const raised = RAISED_TYPES.has(item.type);
  if (!raised && !SOLID_TYPES.has(item.type)) return null;
  return {
    id: item.id,
    x: item.position.x,
    z: item.position.z,
    width: item.width,
    depth: item.depth,
    rotation: item.rotation ?? 0,
    raised,
  };
}

/** The storey's contact plan. Everything it reads is in it, so its JSON is the rebuild key. */
export function planContactShadow(building: KeepOutBuilding, storey: number): ContactPlan | null {
  const floor = building.floors[storey];
  if (!floor) return null;
  // A shell wall the user took down casts nothing.
  const shell: ContactLine[] = shellWalls(building)
    .filter((wall) => !floor.hiddenWalls?.includes(wall.side))
    .map(({ x1, z1, x2, z2 }) => ({ x1, z1, x2, z2 }));
  const partitions: ContactLine[] = (floor.interiorWalls ?? []).map(({ x1, z1, x2, z2 }) => ({ x1, z1, x2, z2 }));
  const holes = floorKeepOut(building, storey).map((rect): ContactClearing => ({
    x: (rect.x0 + rect.x1) / 2,
    z: (rect.z0 + rect.z1) / 2,
    width: rect.x1 - rect.x0,
    depth: rect.z1 - rect.z0,
    rotation: rect.rotation ?? 0,
  }));
  const doors = floor.items.flatMap((item): ContactClearing[] =>
    item.type === 'door' && item.position
      ? [{ x: item.position.x, z: item.position.z, width: item.width, depth: item.depth + DOOR_REACH * 2, rotation: item.rotation ?? 0 }]
      : []
  );
  return {
    storey,
    floorY: floorElevation(building.floors, storey),
    width: building.width,
    depth: building.height,
    walls: [...shell, ...partitions],
    doors,
    // What stands on a surface (#1115) doesn't touch the floor.
    blobs: floor.items.flatMap((item) => (restingParent(item, floor.items) ? [] : (contactBlob(item) ?? []))),
    holes,
  };
}

/** The four corners of a rectangle turned like a mesh about +Y, as [x, z] pairs. */
export function rectCorners({ x, z, width, depth, rotation }: ContactClearing): Array<[number, number]> {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
    const dx = (sx! * width) / 2;
    const dz = (sz! * depth) / 2;
    return [x + dx * cos + dz * sin, z - dx * sin + dz * cos];
  });
}

/**
 * A walker's stand-in for a cast shadow (#670): walkers cast none, so a
 * soft streak lies on the ground away from the sun instead. `yaw` turns a
 * mesh's +Z onto the streak (as `rotation.y` does), `length` is in metres
 * and `strength` 0..1 is how dark it is (0: none).
 */
export interface FigureSun {
  yaw: number;
  length: number;
  strength: number;
}

export const NO_FIGURE_SUN: FigureSun = { yaw: 0, length: 0, strength: 0 };
/** How tall the figure is that the streak stands for. */
export const FIGURE_SHADOW_HEIGHT = 1.75;
/** A low sun's streak stops here, or it would cross the room at dusk. */
export const FIGURE_SHADOW_MAX = 3.2;

/**
 * The streak a figure of FIGURE_SHADOW_HEIGHT casts from `toSun` (a
 * direction toward the light, like the sun light's position): as long as
 * the height over the tangent of the sun's elevation, capped.
 */
export function figureSun(toSun: Vec3, strength: number): FigureSun {
  const [x, y, z] = toSun;
  const across = Math.hypot(x, z);
  if (!(strength > 0.01) || !(y > 0) || across < 1e-6) return NO_FIGURE_SUN;
  return {
    yaw: Math.atan2(-x, -z),
    length: Math.min(FIGURE_SHADOW_MAX, (FIGURE_SHADOW_HEIGHT * across) / y),
    strength: Math.min(1, strength),
  };
}

/**
 * How big a walker's ground patches stay on a slope (#670), from the
 * ground's rise per metre around the feet: a flat floor keeps them whole, a
 * porch step's edge shrinks them, so they don't float off or sink into it.
 */
export function figureSlopeScale(slope: number): number {
  return Math.max(0.3, Math.min(1, 1 - Math.abs(slope) * 1.4));
}
