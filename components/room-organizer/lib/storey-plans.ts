/**
 * Each storey's tracing image (#936). The ground floor's plan stays on the
 * house (`RoomLayout.floorPlanImage` and friends), where every save before
 * per-storey plans keeps it, so an old save loads as it was stored and an
 * older build still opens the ground floor's; every other storey's plan sits
 * on its own `FloorLayout` under the same field names. Nothing else reads or
 * writes the fields directly: `storeyPlan(layout, index)` is the one way to a
 * storey's plan, `withStoreyPlan` the one way to change it.
 *
 * The ground floor is `floors[0]`. A reorder or removal that changes which
 * storey that is moves the plans with their storeys (`plansFollowFloors`).
 *
 * No React and no Three.js.
 */

import { mapPlanHolders, type PlanFieldsMapper } from './plan-image-ref';
import type { FloorLayout, FloorPlanFields, RoomLayout } from './types';

/** Every plan field, on the house and on a floor alike. */
export const STOREY_PLAN_KEYS = [
  'floorPlanImage',
  'floorPlanImageRef',
  'floorPlanOpacity',
  'floorPlanFitMode',
  'floorPlanTransform',
  'floorPlanMode',
] as const satisfies readonly (keyof FloorPlanFields)[];

const NO_PLAN: FloorPlanFields = Object.freeze({});

/**
 * Storey `index`'s plan fields: the house itself for the ground floor, the
 * floor for any other (the same objects, so effects can key on their fields).
 * An index with no storey has no plan.
 */
export function storeyPlan(layout: RoomLayout, index: number): FloorPlanFields {
  if (index === 0) return layout;
  return layout.floors[index] ?? NO_PLAN;
}

/** The storey index of `floor` in `layout`, by identity then id; -1 when it isn't one of them. */
export function storeyIndexOf(layout: RoomLayout, floor: FloorLayout): number {
  const index = layout.floors.indexOf(floor);
  return index >= 0 ? index : layout.floors.findIndex((each) => each.id === floor.id);
}

/** `floor`'s plan fields in `layout` (see `storeyPlan`). */
export function storeyPlanOf(layout: RoomLayout, floor: FloorLayout): FloorPlanFields {
  const index = storeyIndexOf(layout, floor);
  return index < 0 ? NO_PLAN : storeyPlan(layout, index);
}

/** Only the plan fields of `fields` (a house or a floor), for moving them. */
function planFieldsOf(fields: FloorPlanFields): FloorPlanFields {
  const picked: Record<string, unknown> = {};
  for (const key of STOREY_PLAN_KEYS) if (fields[key] !== undefined) picked[key] = fields[key];
  return picked as FloorPlanFields;
}

/** `fields` without any plan field; the same object when it has none. */
export function withoutPlanFields<F extends FloorPlanFields>(fields: F): F {
  if (!STOREY_PLAN_KEYS.some((key) => fields[key] !== undefined)) return fields;
  const next: F = { ...fields };
  for (const key of STOREY_PLAN_KEYS) delete next[key];
  return next;
}

/**
 * `layout` with storey `index`'s plan fields run through `update`: copy on
 * write, the same layout when `update` returns its input (a refusal or no
 * change: no undo entry, no autosave). An index with no storey is a no-op.
 */
export function withStoreyPlan(layout: RoomLayout, index: number, update: PlanFieldsMapper): RoomLayout {
  if (index === 0) return update(layout);
  const floor = layout.floors[index];
  if (!floor) return layout;
  const next = update(floor);
  if (next === floor) return layout;
  return { ...layout, floors: layout.floors.map((each, i) => (i === index ? next : each)) };
}

/** Every storey's plan fields by floor id, the ground floor's from the house. */
function plansById(layout: RoomLayout): Map<string, FloorPlanFields> {
  const plans = new Map<string, FloorPlanFields>();
  layout.floors.forEach((floor, index) => plans.set(floor.id, planFieldsOf(storeyPlan(layout, index))));
  return plans;
}

/**
 * `after` (a reorder or removal of `before`'s storeys) with each plan kept
 * on its storey: when another storey became the ground floor, its plan moves
 * up to the house and the old ground floor's moves onto its floor. A removed
 * storey's plan goes with it. The same object when the ground floor stayed.
 */
export function plansFollowFloors(before: RoomLayout, after: RoomLayout): RoomLayout {
  if (before.floors[0]?.id === after.floors[0]?.id) return after;
  const plans = plansById(before);
  const floors = after.floors.map((floor, index) =>
    index === 0 ? withoutPlanFields(floor) : { ...withoutPlanFields(floor), ...plans.get(floor.id) }
  );
  const ground = after.floors[0];
  return { ...withoutPlanFields(after), ...(ground ? plans.get(ground.id) : undefined), floors };
}

/** Whether storey `index` has an image, held or only named. */
function storeyHasPlan(layout: RoomLayout, index: number): boolean {
  const plan = storeyPlan(layout, index);
  return !!plan.floorPlanImage || plan.floorPlanImageRef !== undefined;
}

/** Whether any storey of `layout` has an image, held or only named. */
export function anyStoreyPlan(layout: RoomLayout): boolean {
  return layout.floors.some((_, index) => storeyHasPlan(layout, index));
}

/**
 * `layout` with no storey holding or naming an image: what restore points,
 * kept versions and received houses store (a restore point names its
 * images in its header instead, `version-history`). Calibration, mode,
 * opacity and fit stay, for the History panel to put back with the image.
 */
export function withoutPlanImages(layout: RoomLayout): RoomLayout {
  return mapPlanHolders(layout, stripImage);
}

const stripImage: PlanFieldsMapper = (fields) => {
  if (fields.floorPlanImage === undefined && fields.floorPlanImageRef === undefined) return fields;
  const next = { ...fields };
  delete next.floorPlanImage;
  delete next.floorPlanImageRef;
  return next;
};

/**
 * `layout` as a share link carries it: no storey's image or ref, nor what
 * belongs to an image (its calibration, #726, and its mode, #920).
 */
export function withoutSharedPlans(layout: RoomLayout): RoomLayout {
  return mapPlanHolders(layout, (fields) => {
    if (fields.floorPlanImage === undefined && fields.floorPlanImageRef === undefined && fields.floorPlanTransform === undefined && fields.floorPlanMode === undefined) return fields;
    const next = { ...fields };
    delete next.floorPlanImage;
    delete next.floorPlanImageRef;
    delete next.floorPlanTransform;
    delete next.floorPlanMode;
    return next;
  });
}

/** `floor` as a copy starts: a duplicated storey traces no plan of its own until one is uploaded. */
export function floorWithoutPlan(floor: FloorLayout): FloorLayout {
  return withoutPlanFields(floor);
}

/** One storey's plan fields without the image it holds (a printout leaves an underlay out, #920). */
export const withoutHeldImage: PlanFieldsMapper = (fields) => {
  if (fields.floorPlanImage === undefined) return fields;
  const next = { ...fields };
  delete next.floorPlanImage;
  return next;
};

/** Where an upload was picked (#936): the house and the storey on screen when the file was chosen. */
export interface PlanUploadTarget {
  houseId: string | undefined;
  floorId: string;
}

/**
 * The storey an upload read meanwhile may land on, or null to drop it: a
 * whole-house load while the file was read (`replaced`; copies of a house
 * share an id, so the id alone can't tell), another house now, or its storey
 * gone (removed, undone).
 */
export function planUploadLanding(target: PlanUploadTarget, now: RoomLayout, replaced: boolean): string | null {
  if (replaced || now.id !== target.houseId) return null;
  return now.floors.some((floor) => floor.id === target.floorId) ? target.floorId : null;
}
