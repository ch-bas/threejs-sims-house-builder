/**
 * The people's bodies, measured: the two Microsoft Rocketbox avatars of
 * assets/people-rb.glb, a woman and a man, each scaled to 1.75 m and posed
 * by its own clips (scripts/build-people-rocketbox.mjs). Pure numbers, so
 * the seat finder (lib/npc-seats) and the walkers (hooks/use-npcs, through
 * three/people-model) read the same ones.
 */

export type BodyName = 'female' | 'male';

export interface PersonMeasures {
  /**
   * Seated (sit_chair_idle), how far the hip joint is behind the spot the
   * feet stood on: sit_down_chair steps back a whole thigh.
   */
  sitHipBack: number;
  /** Seated, the height of the underside of the seat of the trousers: the seat surface the pose suits. */
  sitSurfaceHeight: number;
  /** Seated, how far the back of the buttocks is behind the hip joint. */
  buttocksBehindHips: number;
  /**
   * Seated, how far ahead of the hip joint the backs of the lower legs are,
   * below the seat surface: a seat whose solid front stands further out
   * than this from the hips swallows the shins.
   */
  shinsAheadOfHips: number;
  /** Ground speed (m/s) at which the walk clip's feet don't slide at timeScale 1. */
  walkClipSpeed: number;
}

/**
 * Measured on people-rb.glb's skinned meshes in their sitting pose and from
 * the walk's travel before the build took it out (1.214 and 1.012 m/s on the
 * 1.743 and 1.824 m rigs).
 */
export const PERSON_MEASURES: Readonly<Record<BodyName, PersonMeasures>> = {
  female: { sitHipBack: 0.455, sitSurfaceHeight: 0.46, buttocksBehindHips: 0.156, shinsAheadOfHips: 0.254, walkClipSpeed: 1.22 },
  male: { sitHipBack: 0.442, sitSurfaceHeight: 0.424, buttocksBehindHips: 0.131, shinsAheadOfHips: 0.232, walkClipSpeed: 0.97 },
};

/** The bodies, the woman first: placed people and walkers alternate them. */
export const BODY_NAMES: readonly BodyName[] = ['female', 'male'];

/** The tallest walker's scale (hooks/use-npcs varies heights by −6 % to +4 %). */
const TALLEST = 1.04;
/** The shortest walker's scale. */
const SHORTEST = 0.94;

/** At most this far in front of the hips (m) the feet stand to sit: the longest thigh, at the tallest walker. */
export const SIT_FEET_FORWARD = Math.max(...BODY_NAMES.map((body) => PERSON_MEASURES[body].sitHipBack)) * TALLEST;

/**
 * How far in front of a backrest's inner face the hips land (m): the
 * deepest buttocks, at the tallest walker, plus a finger's breadth.
 */
export const HIPS_FROM_BACKREST = Math.max(...BODY_NAMES.map((body) => PERSON_MEASURES[body].buttocksBehindHips)) * TALLEST + 0.015;

/**
 * At most this far behind a seat's solid front (m) the hips land, so the
 * shortest walker's shins come out in front of it: an armchair's or a
 * sofa's upholstered base goes down to the floor (lib/seat-surface
 * `solidSeatFront`). On a deep seat the sitter then sits forward of the
 * backrest, as a person does whose thighs are shorter than the seat.
 */
export const SEAT_FRONT_REACH = Math.min(...BODY_NAMES.map((body) => PERSON_MEASURES[body].shinsAheadOfHips)) * SHORTEST - 0.015;
