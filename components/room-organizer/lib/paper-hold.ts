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
/**
 * How far each elbow bends up (radians) to hold the paper up to read
 * (#1205 review): the seated arms rest at the lap, where the paper's lower
 * edge would touch the knees.
 */
export const READ_FOREARM_LIFT = 0.4;
/** How far the head bows (radians, neck and head together) to look at the page held there. */
export const READ_HEAD_BOW = 0.3;
/** The hands hold it this far (m) up from its lower edge. */
export const PAPER_GRIP = 0.02;

/**
 * How steeply the paper stands (radians from level), its top leaning back
 * toward the reader: held up from the knees like a book. The hands hold it
 * lower than the eyes look, so facing the eyes alone would lay it nearly
 * flat, a tray.
 */
export const PAPER_TILT = (72 * Math.PI) / 180;

/** A fresh frame to fill (`paperFrame`'s `out`). */
export function emptyPaperFrame(): PaperFrame {
  return { center: [0, 0, 0], across: [1, 0, 0], up: [0, 1, 0], facing: [0, 0, 1] };
}

/**
 * The paper between the hands (`left`, `right`: the wrists), its lower
 * edge at `grip` (where the fingers are; absent: midway between the
 * hands), its page to the reader: across runs from the right hand to the
 * left (level, whatever the hands' heights), up leans back toward the
 * reader at `PAPER_TILT`, and the page faces the head. Hands on top of
 * each other fall back to the world's x across. Written into `out`
 * (allocation-free, once a step per reader) or a new frame.
 */
export function paperFrame(left: Vec3, right: Vec3, head: Vec3, grip?: Vec3, out: PaperFrame = emptyPaperFrame()): PaperFrame {
  let ax = left[0] - right[0];
  let az = left[2] - right[2];
  const length = Math.hypot(ax, az);
  if (length > 1e-9) {
    ax /= length;
    az /= length;
  } else {
    ax = 1;
    az = 0;
  }
  const mx = grip ? grip[0] : (left[0] + right[0]) / 2;
  const my = grip ? grip[1] : (left[1] + right[1]) / 2;
  const mz = grip ? grip[2] : (left[2] + right[2]) / 2;
  const hx = head[0] - mx;
  const hy = head[1] - my;
  const hz = head[2] - mz;
  // Level and square to across (across × world up), toward the reader (the head).
  let bx = -az;
  let bz = ax;
  if (hx * bx + hz * bz < 0) {
    bx = -bx;
    bz = -bz;
  }
  const cos = Math.cos(PAPER_TILT);
  const ux = bx * cos;
  const uy = Math.sin(PAPER_TILT);
  const uz = bz * cos;
  // facing = across × up
  let fx = -az * uy;
  let fy = az * ux - ax * uz;
  let fz = ax * uy;
  if (fx * hx + fy * hy + fz * hz < 0) {
    // Right-handed with the page to the reader: across runs the other way.
    ax = -ax;
    az = -az;
    fx = -fx;
    fy = -fy;
    fz = -fz;
  }
  const lift = PAPER_HEIGHT / 2 - PAPER_GRIP;
  set(out.center, mx + ux * lift, my + uy * lift, mz + uz * lift);
  set(out.across, ax, 0, az);
  set(out.up, ux, uy, uz);
  set(out.facing, fx, fy, fz);
  return out;
}

function set(v: Vec3, x: number, y: number, z: number): void {
  v[0] = x;
  v[1] = y;
  v[2] = z;
}
