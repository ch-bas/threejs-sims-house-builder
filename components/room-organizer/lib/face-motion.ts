/**
 * The people's faces in motion (three/person-face.ts moves the bones):
 * blinks, a mouth that moves while talking and a smile. Pure functions of
 * time and a per-person seed, so they need no state and are tested here.
 * The mouth is procedural: syllables of a few shapes (open, wide, round,
 * closed), at a speaking rate, in phrases with pauses; no audio.
 * Decorative: the walkers only step (and their faces only move) without
 * reduced motion (hooks/use-npcs.ts).
 */

/** Seconds between blinks, [min, max]. */
export const BLINK_GAP = [2.2, 5.5] as const;
/** Seconds a blink takes, closing and opening. */
export const BLINK_SECONDS = 0.16;
/** Syllables per second while talking. */
export const SYLLABLE_RATE = 4.2;
/** A phrase lasts about this many syllables, then a short pause. */
const PHRASE_SYLLABLES = 7;
/** Seconds the smile takes to rise, and to fade at the end. */
export const SMILE_RISE = 0.35;

/** A face's pose: each 0 (rest) to 1, `round` from 0 (wide) to 1 (rounded lips). */
export interface FacePose {
  /** Eyelids: 1 shut. */
  blink: number;
  /** Jaw open. */
  jaw: number;
  /** Lip corners drawn in (O, U) rather than out (E, I). */
  round: number;
  /** Lip corners up and out. */
  smile: number;
  /** Smiling eyes (#1209): lower lids and cheeks up. */
  squint: number;
}

/** A face at rest. */
export function restingFace(): FacePose {
  return { blink: 0, jaw: 0, round: 0, smile: 0, squint: 0 };
}

/** A hash of two integers to [0, 1): stable per person (seed) and per beat (n). */
export function hash01(seed: number, n: number): number {
  let h = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A blink gap's length, the n-th of a person's. */
function blinkGap(seed: number, n: number): number {
  return BLINK_GAP[0] + hash01(seed, n) * (BLINK_GAP[1] - BLINK_GAP[0]);
}

/** Blinks in a person's cycle: it repeats every this many (minutes), unnoticed. */
const BLINK_CYCLE = 64;

/**
 * A person's blink gaps, one cycle of them, and their sum last: worked out
 * once per person (`NpcFace.blinks` in hooks/use-npcs) rather than on every
 * frame (`blinkAt`).
 */
export function blinkCycle(seed: number): Float32Array {
  const gaps = new Float32Array(BLINK_CYCLE + 1);
  let sum = 0;
  for (let n = 0; n < BLINK_CYCLE; n++) {
    gaps[n] = blinkGap(seed, n);
    sum += gaps[n]!;
  }
  gaps[BLINK_CYCLE] = sum;
  return gaps;
}

/**
 * How shut the eyelids are at time `t` (s): 0 open, 1 shut, in short
 * blinks every 2–5 s at irregular gaps, each person on its own beat
 * (`blinkCycle`, pass it in to save working it out again).
 */
export function blinkAt(t: number, seed: number, cycle: Float32Array = blinkCycle(seed)): number {
  const total = cycle[BLINK_CYCLE]!;
  let local = ((t % total) + total) % total;
  for (let n = 0; n < BLINK_CYCLE; n++) {
    const gap = cycle[n]!;
    if (local < gap) {
      const into = gap - local;
      if (into >= BLINK_SECONDS) return 0;
      // Shut fast, open a little slower.
      const f = 1 - into / BLINK_SECONDS;
      return f < 0.4 ? f / 0.4 : 1 - (f - 0.4) / 0.6;
    }
    local -= gap;
  }
  return 0;
}

/** Smooth step over [0, 1]. */
function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/**
 * The mouth while talking, at time `t` (s): the jaw opens and closes on
 * each syllable, each with its own height and lip shape, and drops shut in
 * the pause after a phrase. Writes `jaw` and `round` into `out`.
 */
export function mouthAt(t: number, seed: number, out: FacePose): FacePose {
  const beat = t * SYLLABLE_RATE;
  const n = Math.floor(beat);
  const phrase = Math.floor(n / PHRASE_SYLLABLES);
  // The last syllable or two of a phrase are a pause (a breath).
  const pauseLength = 1 + Math.floor(hash01(seed, phrase * 31 + 7) * 2);
  if (n % PHRASE_SYLLABLES >= PHRASE_SYLLABLES - pauseLength) {
    out.jaw = 0;
    out.round = 0;
    return out;
  }
  const f = beat - n;
  // Each syllable opens to its own height (a closed m, b, p is low) and back.
  const height = 0.25 + 0.75 * hash01(seed, n);
  out.jaw = height * Math.sin(Math.PI * f) ** 2;
  out.round = hash01(seed + 1, n) < 0.3 ? smooth(Math.sin(Math.PI * f) * 1.5) : 0;
  return out;
}

/**
 * A smile's strength `since` seconds after it began, for one lasting
 * `length` seconds: up over `SMILE_RISE`, held, and down at the end.
 */
export function smileAt(since: number, length: number): number {
  if (since < 0 || since > length) return 0;
  return smooth(since / SMILE_RISE) * smooth((length - since) / SMILE_RISE);
}

/**
 * Eases `current` toward `target` over about `seconds`: the mouth leaves a
 * syllable or a smile fades without a snap.
 */
export function easeToward(current: number, target: number, delta: number, seconds: number): number {
  if (seconds <= 0) return target;
  const k = 1 - Math.exp(-delta / seconds);
  return current + (target - current) * k;
}

/** Seconds a sleeper takes to nod off, or to lift the head again on waking (#1206 review). */
export const DOZE_EASE = 1.2;
/** How far a sleeper's head drops forward (radians), shared by the neck and the head. */
export const DOZE_PITCH = 0.42;
/** How far it leans to one side (radians), the side a person's own. */
export const DOZE_ROLL = 0.16;

/**
 * A sleeper sitting up nods off (#1206 review: the library has no lying
 * clip): at `level` 0 awake, 1 dozing, the head's turn forward and to the
 * side, each person to its own side. Writes `out` (pitch, roll).
 */
export function dozeAngles(level: number, seed: number, out: { pitch: number; roll: number }): { pitch: number; roll: number } {
  const eased = level <= 0 ? 0 : level >= 1 ? 1 : level * level * (3 - 2 * level);
  out.pitch = DOZE_PITCH * eased;
  out.roll = DOZE_ROLL * eased * (hash01(seed, 7) < 0.5 ? -1 : 1);
  return out;
}
