/**
 * The people's bodies and their measures: eight Microsoft Rocketbox
 * avatars, four women on the female reference skeleton and four men on the
 * male one (scripts/build-people-rocketbox.mjs). Every body on a skeleton
 * plays that skeleton's clips, so the measures are per skeleton, taken at
 * 1.75 m. Pure data, so the seat finder (lib/npc-seats) and the walkers
 * (hooks/use-npcs, through three/people-model) read the same ones.
 */

/** A Rocketbox reference skeleton: its clips, and the measures of its sitting pose. */
export type Skeleton = 'female' | 'male';

/** One body of the people files. */
export interface PersonBodySpec {
  /** Its scene's name in the file. */
  name: string;
  skeleton: Skeleton;
  /** The Rocketbox avatar it is (credits, assets/README.md). */
  avatar: string;
  /**
   * `first`: assets/people-rb.glb, fetched when people are first needed,
   * with the clips; `more`: assets/people-rb-more.glb, fetched after it;
   * `work`: assets/people-rb-work.glb, fetched only when one is shown (#1207);
   * `children`: assets/people-rb-children.glb, likewise (#1197).
   */
  file: 'first' | 'more' | 'work' | 'children';
  /**
   * #1197: a child, on a rig of its own: it plays the clips of `skeleton`
   * (its gender's) with the hips scaled to its size (three/child-people),
   * drawn at its own height, its measures scaled with it.
   */
  child?: true;
}

/**
 * The bodies, women and men alternating: walkers take them in this order
 * (no two alike up to eight), placed people by their id's hash.
 */
export const PERSON_BODIES: readonly PersonBodySpec[] = [
  { name: 'female', skeleton: 'female', avatar: 'Female_Adult_01', file: 'first' },
  { name: 'male', skeleton: 'male', avatar: 'Male_Adult_01', file: 'first' },
  { name: 'female2', skeleton: 'female', avatar: 'Female_Adult_11', file: 'more' },
  { name: 'male2', skeleton: 'male', avatar: 'Male_Adult_04', file: 'more' },
  { name: 'female3', skeleton: 'female', avatar: 'Business_Female_01', file: 'more' },
  { name: 'male3', skeleton: 'male', avatar: 'Male_Adult_03', file: 'more' },
  { name: 'female4', skeleton: 'female', avatar: 'Business_Female_02', file: 'more' },
  { name: 'male4', skeleton: 'male', avatar: 'Male_Adult_09', file: 'more' },
];

/**
 * #1207: people in work clothes, in assets/people-rb-work.glb, fetched only
 * when one is shown: a career client at the hand-over, the delivery, the
 * builder by a new partition. Never
 * a seed's pick (`bodyForSeed`) nor a placed person's: they are asked for
 * by name. Each plays the clips of the skeleton its rig is built on, which
 * the build measures (a woman in uniform may be on the male one).
 */
export const WORK_BODIES: readonly PersonBodySpec[] = [
  { name: 'delivery', skeleton: 'male', avatar: 'Delivery_Male_01', file: 'work' },
  { name: 'business', skeleton: 'male', avatar: 'Business_Male_01', file: 'work' },
  { name: 'builder', skeleton: 'female', avatar: 'Construction_Female_01', file: 'work' },
  { name: 'medic', skeleton: 'male', avatar: 'Medical_Male_02', file: 'work' },
  { name: 'pilot', skeleton: 'female', avatar: 'Pilot_Female_01', file: 'work' },
];

/** The delivery person's body (#1207). */
export const DELIVERY_BODY = 'delivery';

/** The builder's body (#1207): on site while partitions are drawn (lib/builder-visit). */
export const BUILDER_BODY = 'builder';

/** The bodies a career client may wear (#1207): every work body but the delivery's. */
export const CLIENT_BODIES: readonly string[] = WORK_BODIES.filter((spec) => spec.name !== DELIVERY_BODY).map((spec) => spec.name);

/**
 * #1197: the children, in assets/people-rb-children.glb, fetched only when
 * one is shown: the children of a career household at the hand-over.
 * Walkers only, never a placed person nor a seed's pick.
 */
export const CHILD_BODIES: readonly PersonBodySpec[] = [
  { name: 'girl', skeleton: 'female', avatar: 'Female_Child_01', file: 'children', child: true },
  { name: 'boy', skeleton: 'male', avatar: 'Male_Child_01', file: 'children', child: true },
];

/** Every body of the people files, the everyday ones first. */
export const ALL_BODIES: readonly PersonBodySpec[] = [...PERSON_BODIES, ...WORK_BODIES, ...CHILD_BODIES];

/** Whether a body is one of the children (people-rb-children.glb). */
export function isChildBody(name: string): boolean {
  return CHILD_BODIES.some((spec) => spec.name === name);
}

/**
 * #1197: each child's seated measures, taken on its skinned mesh in
 * `sitIdle` with its hips scaled (three/extra-people.test.ts checks them):
 * where the hips sit behind the feet, the seat of the trousers, the
 * buttocks and the shins. A child's proportions aren't an adult's scaled,
 * so these are its own; seated on an adult seat it is lifted to it (the
 * walkers' `sitLift`) and its feet hang.
 */
export const CHILD_SEATED: Readonly<Record<string, Pick<PersonMeasures, 'sitHipBack' | 'sitSurfaceHeight' | 'buttocksBehindHips' | 'shinsAheadOfHips'>>> = {
  girl: { sitHipBack: 0.372, sitSurfaceHeight: 0.377, buttocksBehindHips: 0.122, shinsAheadOfHips: 0.21 },
  boy: { sitHipBack: 0.364, sitSurfaceHeight: 0.36, buttocksBehindHips: 0.085, shinsAheadOfHips: 0.188 },
};

/**
 * #1197: a child's measures: its seated ones (`CHILD_SEATED`), and the
 * rest its skeleton's scaled by `hipScale` (its hip height over the rig's):
 * it plays that rig's clips with the hips scaled by as much, so the walk's
 * and the stroll's speeds and the table clips' steps scale with it.
 */
export function childMeasures(name: string, skeleton: Skeleton, hipScale: number): PersonMeasures {
  const adult = PERSON_MEASURES[skeleton];
  const scaled = {} as Record<keyof PersonMeasures, number>;
  for (const key of Object.keys(adult) as Array<keyof PersonMeasures>) scaled[key] = adult[key] * hipScale;
  return { ...scaled, ...(Object.hasOwn(CHILD_SEATED, name) ? CHILD_SEATED[name] : {}) };
}

/** Whether a body is one of the work bodies (people-rb-work.glb). */
export function isWorkBody(name: string): boolean {
  return WORK_BODIES.some((spec) => spec.name === name);
}

/** The body a seed picks: a placed person's id hash, or a walker's index in the house. */
export function bodyForSeed(seed: number): PersonBodySpec {
  return PERSON_BODIES[Math.abs(Math.trunc(seed)) % PERSON_BODIES.length]!;
}

export interface PersonMeasures {
  /**
   * Seated (sit_chair_idle), how far the hip joint is behind the spot the
   * feet stood on: sit_down_chair steps back a whole thigh.
   */
  sitHipBack: number;
  /**
   * Seated, the height of the underside of the seat of the trousers: the
   * seat surface the pose suits (the middle of the skeleton's bodies, each
   * within 1.5 cm).
   */
  sitSurfaceHeight: number;
  /** Seated, how far the back of the buttocks is behind the hip joint: the skeleton's deepest body's. */
  buttocksBehindHips: number;
  /**
   * Seated, how far ahead of the hip joint the backs of the lower legs are,
   * more than 4 cm under the seat (above that the thighs rest on its edge),
   * the skeleton's nearest body's: a seat whose solid front stands further
   * out than this from the hips swallows the shins.
   */
  shinsAheadOfHips: number;
  /** Ground speed (m/s) at which the walk clip's feet don't slide at timeScale 1. */
  walkClipSpeed: number;
  /** The same for the stroll (#1194), the garden's slower walk. */
  strollClipSpeed: number;
  /**
   * #1203, the table clips (lib/table-sit): where the walker stands to sit
   * down at a table from the side, from the hips it sits on, in the
   * sitter's frame: this far to its right …
   */
  tableInRight: number;
  /** … and this far in front. */
  tableInForward: number;
  /** How far in front of that line the hips swing on the way in, standing (most, near the start). */
  tableInSwing: number;
  /** Where the table stand-up leaves it: this far to the sitter's left … */
  tableOutLeft: number;
  /** … and this far in front, toward the table. */
  tableOutForward: number;
  /** How far in front of the seat's hips the hips reach on the way out, standing, near its end. */
  tableOutReach: number;
}

/**
 * Measured on the bodies' skinned meshes in their sitting pose, all four on
 * each skeleton (three/people-model.test.ts checks every one), and from the
 * walk's travel before the build took it out (1.214 and 1.012 m/s on the
 * 1.743 and 1.824 m reference rigs; the stroll's 0.926 and 0.693 m/s); the
 * table clips' from where their hips are at the cuts (#1203).
 */
export const PERSON_MEASURES: Readonly<Record<Skeleton, PersonMeasures>> = {
  female: {
    sitHipBack: 0.455, sitSurfaceHeight: 0.449, buttocksBehindHips: 0.165, shinsAheadOfHips: 0.241, walkClipSpeed: 1.22, strollClipSpeed: 0.93,
    tableInRight: 0.654, tableInForward: 0.038, tableInSwing: 0.04, tableOutLeft: 0.39, tableOutForward: 0.163, tableOutReach: 0.26,
  },
  male: {
    sitHipBack: 0.442, sitSurfaceHeight: 0.428, buttocksBehindHips: 0.131, shinsAheadOfHips: 0.212, walkClipSpeed: 0.97, strollClipSpeed: 0.66,
    tableInRight: 0.623, tableInForward: 0, tableInSwing: 0.1, tableOutLeft: 0.53, tableOutForward: 0.243, tableOutReach: 0.29,
  },
};

export const SKELETONS: readonly Skeleton[] = ['female', 'male'];

/** The tallest walker's scale (hooks/use-npcs varies heights by −6 % to +4 %). */
export const TALLEST = 1.04;
/** The shortest walker's scale. */
export const SHORTEST = 0.94;

/** At most this far in front of the hips (m) the feet stand to sit: the longest thigh, at the tallest walker. */
export const SIT_FEET_FORWARD = Math.max(...SKELETONS.map((skeleton) => PERSON_MEASURES[skeleton].sitHipBack)) * TALLEST;

/**
 * How far in front of a backrest's inner face the hips land (m): the
 * deepest buttocks, at the tallest walker, plus a finger's breadth.
 */
export const HIPS_FROM_BACKREST = Math.max(...SKELETONS.map((skeleton) => PERSON_MEASURES[skeleton].buttocksBehindHips)) * TALLEST + 0.015;

/**
 * At most this far behind a seat's solid front (m) the hips land, so the
 * shortest walker's shins come out in front of it: an armchair's or a
 * sofa's upholstered base goes down to the floor (lib/seat-surface
 * `solidSeatFront`). On a deep seat the sitter then sits forward of the
 * backrest, as a person does whose thighs are shorter than the seat.
 */
export const SEAT_FRONT_REACH = Math.min(...SKELETONS.map((skeleton) => PERSON_MEASURES[skeleton].shinsAheadOfHips)) * SHORTEST - 0.015;
