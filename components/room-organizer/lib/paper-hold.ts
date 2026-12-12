/**
 * A newspaper held in both hands (#1205): where it sits, from where the
 * hands and the head are. Pure; three/walker-props.ts turns the frame into
 * the prop's transform every step it shows.
 */

export type Vec3 = [number, number, number];

/** The paper's frame: its centre and its three axes (unit, right-handed: across × up = toward the reader). */
export interface PaperFrame {
  center: Vec3;
  /** Along its width, level. */
  across: Vec3;
  /** Up its height, away from the hands. */
  up: Vec3;
  /** Its face, toward the reader's eyes. */
  facing: Vec3;
}

/** The paper's size (m): a tabloid folded once. */
export const PAPER_WIDTH = 0.36;
export const PAPER_HEIGHT = 0.27;
/** The hands hold it this far (m) up from its lower edge. */
export const PAPER_GRIP = 0.02;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
function unit(a: Vec3, fallback: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]);
  return length > 1e-9 ? scale(a, 1 / length) : fallback;
}

/**
 * How steeply the paper stands (radians from level), its top leaning back
 * toward the reader: held up from the knees like a book. The hands hold it
 * lower than the eyes look, so facing the eyes alone would lay it nearly
 * flat, a tray.
 */
export const PAPER_TILT = (72 * Math.PI) / 180;

/**
 * The paper between the hands (`left`, `right`: the wrists), its lower
 * edge at `grip` (where the fingers are; absent: midway between the
 * hands), its page to the reader: across runs from the right hand to the
 * left (level, whatever the hands' heights), up leans back toward the
 * reader at `PAPER_TILT`, and the page faces the head. Hands on top of
 * each other fall back to the world's x across.
 */
export function paperFrame(left: Vec3, right: Vec3, head: Vec3, grip?: Vec3): PaperFrame {
  const across = unit([left[0] - right[0], 0, left[2] - right[2]], [1, 0, 0]);
  const mid: Vec3 = grip ?? [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2];
  // Level and square to across, toward the reader (the head).
  const level = cross(across, [0, 1, 0]);
  const sign = dot(sub(head, mid), level) < 0 ? -1 : 1;
  const back = scale(level, sign);
  const up: Vec3 = [back[0] * Math.cos(PAPER_TILT), Math.sin(PAPER_TILT), back[2] * Math.cos(PAPER_TILT)];
  let facing = cross(across, up);
  let side = across;
  if (dot(facing, sub(head, mid)) < 0) {
    // Right-handed with the page to the reader: across runs the other way.
    side = scale(across, -1);
    facing = scale(facing, -1);
  }
  const lift = PAPER_HEIGHT / 2 - PAPER_GRIP;
  return { center: [mid[0] + up[0] * lift, mid[1] + up[1] * lift, mid[2] + up[2] * lift], across: side, up, facing };
}
