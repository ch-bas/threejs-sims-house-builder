import { describe, expect, it } from 'vitest';
import { PAPER_GRIP, PAPER_HEIGHT, PAPER_TILT, type Vec3, emptyPaperFrame, paperFrame } from './paper-hold';

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Vec3) => Math.hypot(...a);

describe('paperFrame (#1205)', () => {
  // A reader facing +z: the hands in the lap in front of the hips, the head above and behind them.
  const left: Vec3 = [0.12, 0.6, 0.3];
  const right: Vec3 = [-0.12, 0.62, 0.32];
  const head: Vec3 = [0, 1.15, 0];
  const grip: Vec3 = [0, 0.6, 0.4];

  it('is a right-handed frame of unit axes', () => {
    const { across, up, facing } = paperFrame(left, right, head, grip);
    for (const axis of [across, up, facing]) expect(length(axis)).toBeCloseTo(1, 9);
    expect(dot(across, up)).toBeCloseTo(0, 9);
    expect(dot(up, facing)).toBeCloseTo(0, 9);
    const product = cross(across, up);
    for (let k = 0; k < 3; k++) expect(product[k]).toBeCloseTo(facing[k]!, 9);
  });

  it('holds its lower edge in the fingers, level across, its top leaning back to the reader at PAPER_TILT, its page to the eyes', () => {
    const { center, across, up, facing } = paperFrame(left, right, head, grip);
    expect(across[1]).toBeCloseTo(0, 9);
    // From right hand to left: +x for this reader, or the frame turned round with the page still to the eyes.
    expect(Math.abs(across[0])).toBeCloseTo(1, 1);
    expect(Math.asin(up[1])).toBeCloseTo(PAPER_TILT, 9);
    // Leaning toward the head (−z here), not away.
    expect(up[2]).toBeLessThan(0);
    const toHead: Vec3 = [head[0] - center[0], head[1] - center[1], head[2] - center[2]];
    expect(dot(facing, toHead)).toBeGreaterThan(0);
    // The lower edge sits PAPER_GRIP under the grip.
    const lift = PAPER_HEIGHT / 2 - PAPER_GRIP;
    for (let k = 0; k < 3; k++) expect(center[k]).toBeCloseTo(grip[k]! + up[k]! * lift, 9);
  });

  it('without a grip holds it midway between the hands; hands on top of each other fall back to x across', () => {
    const { center, up } = paperFrame(left, right, head);
    const lift = PAPER_HEIGHT / 2 - PAPER_GRIP;
    expect(center[1]).toBeCloseTo(0.61 + up[1] * lift, 9);
    const stacked = paperFrame([0, 0.6, 0.3], [0, 0.7, 0.3], head);
    expect(Math.abs(stacked.across[0])).toBeCloseTo(1, 9);
  });

  it('turns with the reader', () => {
    // The same reader turned to face +x.
    const turn = ([x, y, z]: Vec3): Vec3 => [z, y, -x];
    const { up, facing, center } = paperFrame(turn(left), turn(right), turn(head), turn(grip));
    expect(up[0]).toBeLessThan(0);
    const toHead: Vec3 = [-center[0], 1.15 - center[1], -center[2]];
    expect(dot(facing, toHead)).toBeGreaterThan(0);
  });

  it('writes into a frame it is given, every step the same one (#1205 review: no allocation per reader per step)', () => {
    const out = emptyPaperFrame();
    const axes = [out.center, out.across, out.up, out.facing];
    expect(paperFrame(left, right, head, grip, out)).toBe(out);
    expect([out.center, out.across, out.up, out.facing]).toEqual(axes);
    for (let i = 0; i < 4; i++) expect([out.center, out.across, out.up, out.facing][i]).toBe(axes[i]);
    expect(out).toEqual(paperFrame(left, right, head, grip));
  });
});
