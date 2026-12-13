/**
 * How high a seat's sitting surface is (#623): one table, read by the
 * walkers (`lib/npc-seats`) and by the seated player (`lib/walk-interact`),
 * so both sit at the same height on the same sofa and rise with a resized one.
 * Each entry is the top of the seat in the item's builder, as a fraction of
 * the item height plus a fixed thickness where the builder uses one.
 */

import type { FurnitureItem } from './types';

/** The wall bed's mattress top as a share of its (cabinet) height (#1114): 0.55 m on the catalogue's 2.2 m. */
export const WALL_BED_MATTRESS_TOP = 0.25;

interface SeatSurface {
  fraction: number;
  /** Metres added to the fraction: a seat board of fixed thickness. */
  offset?: number;
}

/**
 * The standard sofa's seat cushions' top as a share of its height
 * (three/builders/builders-seating.ts): 0.51 m on the catalogue's 0.8 m,
 * under the arms' top. It was 0.74 h over a seat table that said 0.65 h,
 * which sank a sitter's thighs into the cushions (#1216).
 */
export const SOFA_CUSHION_TOP = 0.64;

const SEAT_SURFACES: Readonly<Record<string, SeatSurface>> = {
  // builders-seating.ts: a 0.1 h seat board centred at 0.5 h.
  chair: { fraction: 0.55 },
  'dining-chair': { fraction: 0.55 },
  // The seat lip over the set-back base, its top at 0.575 h.
  armchair: { fraction: 0.575 },
  // The seat cushions' top, on the lip over the set-back base: the sitter sinks into them (`SEAT_SINKS`).
  sofa: { fraction: SOFA_CUSHION_TOP },
  // The top board is the item's top.
  bench: { fraction: 1 },
  // builders-seating.ts: the round seat's top is the item's top (#621).
  'bar-stool': { fraction: 1 },
  // builders-outdoor.ts: a 6 cm board at 0.5 h.
  'garden-bench': { fraction: 0.5, offset: 0.03 },
  // builders-bedroom.ts: the mattress, 0.32 h tall at 0.46 h.
  bed: { fraction: 0.62 },
  // builders-bathroom.ts: a 0.07 h seat ring at 0.5 h.
  toilet: { fraction: 0.535 },
  // Catalogue II (#1031), three/builders/builders-seating-ii.ts:
  // the padded seat's top at 0.48 h.
  'office-chair': { fraction: 0.48 },
  // the seat cushion's top at 0.44 h.
  'rocking-chair': { fraction: 0.44 },
  // the seat cushion, its top at 0.6 h plus 2 cm, gives under the sitter.
  recliner: { fraction: 0.6 },
  // two seat cushions on the base, their top at 0.58 h.
  loveseat: { fraction: 0.58 },
  // the seat cushions' top, 0.8 h.
  'corner-sofa': { fraction: 0.8 },
  // the mattress top at 0.6 h.
  'chaise-longue': { fraction: 0.6 },
  // the padded top is the item's top.
  ottoman: { fraction: 1 },
  // the seat pressed into the front, about 0.6 h where the hips land.
  'bean-bag': { fraction: 0.6 },
  // the plank top is the item's top.
  'dining-bench': { fraction: 1 },
  // Catalogue II (#1032), builders-bedroom-ii.ts: the mattress tops.
  'single-bed': { fraction: 0.59 },
  'day-bed': { fraction: 0.575 },
  // Catalogue II (#1035), builders-garden-ii.ts: the lounger's cushion top, the hammock's sag.
  'sun-lounger': { fraction: 0.4 },
  hammock: { fraction: 0.42 },
  // #1114, three/builders/builders-flex.ts: the folded-down wall bed's mattress top.
  'wall-bed': { fraction: WALL_BED_MATTRESS_TOP },
};

/** The type's sitting surface; undefined for anything else, a prototype key such as "constructor" included. */
function seatSurfaceOf(type: string): SeatSurface | undefined {
  return Object.hasOwn(SEAT_SURFACES, type) ? SEAT_SURFACES[type] : undefined;
}

/** Whether the item has a sitting surface. */
export function hasSeatSurface(item: Pick<FurnitureItem, 'type'>): boolean {
  return seatSurfaceOf(item.type) !== undefined;
}

/** Height of the sitting surface above the item's base, metres; null for something you can't sit on. */
export function seatSurfaceHeight(item: Pick<FurnitureItem, 'type' | 'height'>): number | null {
  const surface = seatSurfaceOf(item.type);
  if (!surface) return null;
  return Math.min(item.height, item.height * surface.fraction + (surface.offset ?? 0));
}

/**
 * Where a seat's backrest meets the sitter: its inner face, as a share of
 * the item depth from the item's centre towards the back (−z), plus a
 * fixed thickness where the builder uses one. Only seats people sit up
 * against; the rest (stools, benches, beds, loungers) have none here.
 */
const BACKRESTS: Readonly<Record<string, SeatSurface>> = {
  // builders-seating.ts: a 0.1 d back centred at −0.45 d.
  chair: { fraction: -0.4 },
  'dining-chair': { fraction: -0.4 },
  // The back block, 0.18 d deep at −0.41 d.
  armchair: { fraction: -0.32 },
  // The back block, 0.15 d deep at −0.4 d.
  sofa: { fraction: -0.325 },
  // builders-outdoor.ts: a 6 cm back board at −0.3 d.
  'garden-bench': { fraction: -0.3, offset: 0.03 },
  // builders-seating-ii.ts: a 7 cm back pad at −0.4 d.
  'office-chair': { fraction: -0.4, offset: 0.035 },
};

/**
 * Where the base of a sofa or an armchair stops in front, under the seat,
 * as a share of the item depth from its centre (+z): the seat and its
 * cushion stand out over it, as on a real sofa, so a sitter's lower legs
 * tuck in under the seat and the hips sit back near the backrest
 * (three/builders/builders-seating.ts).
 */
export const UPHOLSTERED_BASE_FRONT = 0.18;
/** The seat's front edge over that base: a lip this share of the item height thick. */
export const UPHOLSTERED_SEAT_LIP = 0.1;

/**
 * Seats whose upholstered base goes down to the floor in front: where its
 * front face is, as a share of the item depth from the centre (+z). Only
 * the base counts: the seat's lip over it is level with the thighs.
 */
const SOLID_FRONTS: Readonly<Record<string, number>> = {
  armchair: UPHOLSTERED_BASE_FRONT,
  sofa: UPHOLSTERED_BASE_FRONT,
};

/**
 * How far a sitter sinks into a seat's cushions below its surface (m): the
 * walkers' sitting pose is lowered by it (lib/npc-seats `NpcSeat.sink`), so
 * the feet reach the floor from a deep, soft seat. It stays within the
 * seat's lip (`UPHOLSTERED_SEAT_LIP`) plus the 4 cm the thighs rest on.
 */
const SEAT_SINKS: Readonly<Record<string, number>> = {
  sofa: 0.04,
  armchair: 0.05,
};

/**
 * How far a sitting clip's body is lifted (or lowered) so its hips meet a
 * seat: the seat's surface less its sink, less the height the clip sits at
 * (`sitSurfaceHeight`, at the sitter's scale); within −5 cm and +20 cm, so
 * the feet stay near the floor. A child (`child`, #1197) sits on the
 * cushions, not into them, lifted up to `CHILD_MAX_LIFT`: its feet hang.
 * The walkers (hooks/use-npcs) and a placed sitter (#1216,
 * three/builders/builders-people) both sit by it.
 */
export function sitLift(seatHeight: number, sink: number, clipSurface: number, child = false): number {
  // #1197: a child's feet hang whatever it sits on: on the cushion, not into it, lifted as high as it takes.
  if (child) return Math.min(CHILD_MAX_LIFT, Math.max(-0.05, seatHeight - clipSurface));
  return Math.min(0.2, Math.max(-0.05, seatHeight - sink - clipSurface));
}

/** #1197: the most a child is lifted onto a seat (m): up to a bar stool's top from the smallest child's seat height. */
const CHILD_MAX_LIFT = 0.6;

/** How far a sitter sinks into the seat's cushions (m), 0 for a hard seat. */
export function seatSink(item: Pick<FurnitureItem, 'type'>): number {
  return Object.hasOwn(SEAT_SINKS, item.type) ? SEAT_SINKS[item.type]! : 0;
}

/**
 * The front face of a seat's solid base along the item's depth (local z,
 * metres from its centre); null for a seat with legs, which the shins pass.
 */
export function solidSeatFront(item: Pick<FurnitureItem, 'type' | 'depth'>): number | null {
  return Object.hasOwn(SOLID_FRONTS, item.type) ? item.depth * SOLID_FRONTS[item.type]! : null;
}

/**
 * The backrest's inner face along the item's depth (local z, metres from
 * its centre, negative: behind it); null for a seat without one.
 */
export function backrestFace(item: Pick<FurnitureItem, 'type' | 'depth'>): number | null {
  if (!Object.hasOwn(BACKRESTS, item.type)) return null;
  const back = BACKRESTS[item.type]!;
  return item.depth * back.fraction + (back.offset ?? 0);
}
