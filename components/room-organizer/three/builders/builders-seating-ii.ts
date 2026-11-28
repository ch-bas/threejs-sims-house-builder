/**
 * Catalogue II seating and tables (#1031): office, rocking and high chairs,
 * a recliner, loveseat, corner sofa, chaise longue, ottoman, bean bag and a
 * dining bench; round, bistro, console, farmhouse, glass coffee and bar
 * tables. Every seat faces its local +z with its back at −z, as in
 * builders-seating.ts, and the sitting heights match `lib/seat-surface`.
 */
import { type BuilderContext, EDGE, lightenHex, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

type THREEModule = BuilderContext['THREE'];

/** A softBox placed in the item's frame, for `mergeParts`. */
function box(THREE: THREEModule, w: number, h: number, d: number, radius: number, x: number, y: number, z: number): ThreeNS.BufferGeometry {
  return softBox(THREE, w, h, d, radius).translate(x, y, z);
}

/** A cushion: a softBox with puffed faces. */
function cushion(THREE: THREEModule, w: number, h: number, d: number, x: number, y: number, z: number, puff = 0.3): ThreeNS.BufferGeometry {
  return softBox(THREE, w, h, d, EDGE.cushion, { puff }).translate(x, y, z);
}

/** A vertical cylinder from `y0` to `y1`, centred on (x, z). */
function post(
  THREE: THREEModule,
  radiusTop: number,
  radiusBottom: number,
  y0: number,
  y1: number,
  x = 0,
  z = 0,
  segments = 12
): ThreeNS.BufferGeometry {
  return new THREE.CylinderGeometry(radiusTop, radiusBottom, y1 - y0, segments).translate(x, (y0 + y1) / 2, z);
}

/** A square bar of side `t` from point a to point b: a splayed leg or a rail. */
function beam(
  THREE: THREEModule,
  t: number,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  radius: number = EDGE.wood
): ThreeNS.BufferGeometry {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const length = Math.hypot(dx, dy, dz);
  // (0, 1, 0) turned by X then Z lands on (dx, dy, dz) / length.
  const tiltX = Math.asin(dz / length);
  const tiltZ = Math.atan2(-dx, dy);
  return softBox(THREE, t, length, t, radius)
    .rotateX(tiltX)
    .rotateZ(tiltZ)
    .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/** Dark wood for feet and legs under upholstery. */
const DARK_WOOD = 0x3e2723;
/** Black powder-coated steel. */
const BLACK_STEEL = 0x2b2b2b;

// ─── Seating ────────────────────────────────────────────────────────────────

/** Office chair seat top as a share of its height (`lib/seat-surface`). */
const OFFICE_CHAIR_SEAT = 0.48;

/**
 * An office chair: a padded seat and back in the item's colour on a gas
 * column, with five spokes on casters and two armrests.
 */
export function buildOfficeChair(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const reach = Math.min(w, d) / 2;
  const seatTop = h * OFFICE_CHAIR_SEAT;
  const seatThick = 0.08;

  // The star base: five spokes, a hub and a caster under each tip.
  const caster = 0.03;
  const spokeLength = reach - caster - 0.01;
  const base: ThreeNS.BufferGeometry[] = [post(THREE, 0.05, 0.055, 0.04, 0.1)];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    base.push(
      softBox(THREE, 0.05, 0.035, spokeLength, EDGE.wood).translate(0, 0.075, spokeLength / 2).rotateY(angle),
      new THREE.SphereGeometry(caster, 10, 8).translate(Math.sin(angle) * spokeLength, caster, Math.cos(angle) * spokeLength)
    );
  }
  // Armrest uprights, from under the seat to the pads.
  const armX = w / 2 - 0.035;
  const armY = seatTop + 0.17;
  for (const side of [-1, 1]) {
    base.push(
      box(THREE, 0.03, armY - seatTop + 0.04, 0.04, EDGE.wood, side * armX, (seatTop - 0.04 + armY) / 2, -d * 0.05),
      box(THREE, 0.06, 0.03, d * 0.4, EDGE.wood, side * armX, armY, -d * 0.05)
    );
  }
  group.add(mesh(THREE, mergeParts(THREE, base), surfaceMaterial(ctx, 0x263238, 'plastic')));

  // The gas column and the bar up to the back.
  const steel = [
    post(THREE, 0.028, 0.028, 0.1, seatTop - seatThick),
    box(THREE, 0.05, h * 0.3, 0.025, EDGE.wood, 0, seatTop + h * 0.05, -d * 0.4),
  ];
  group.add(mesh(THREE, mergeParts(THREE, steel), surfaceMaterial(ctx, 0x9e9e9e, 'brushedMetal')));

  // Seat and back pad: one fabric mesh. The back leans a little.
  const backHeight = h * 0.42;
  const pads = [
    cushion(THREE, w * 0.8, seatThick, d * 0.78, 0, seatTop - seatThick / 2, d * 0.02, 0.25),
    softBox(THREE, w * 0.74, backHeight, 0.07, EDGE.upholstery, { puff: 0.25 })
      .rotateX(-0.12)
      .translate(0, h - backHeight / 2 - 0.04, -d * 0.4),
  ];
  group.add(mesh(THREE, mergeParts(THREE, pads), surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true })));
  return group;
}

/** Rocking chair cushion top as a share of its height. */
const ROCKING_CHAIR_SEAT = 0.44;

/**
 * A rocking chair: two curved runners of short straight pieces (low-poly),
 * four posts, a slatted back leaning back, arms, and a seat cushion.
 */
export function buildRockingChair(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const seatTop = h * ROCKING_CHAIR_SEAT;
  const cushionThick = 0.05;
  const boardTop = seatTop - cushionThick;
  const runnerX = w / 2 - 0.05;
  const runnerT = 0.035;
  const half = d / 2 - 0.02;
  const R = 1.4;
  const arcMax = Math.asin(half / R);
  const runnerY = (z: number): number => R - Math.sqrt(R * R - z * z) + runnerT;

  const wood: ThreeNS.BufferGeometry[] = [];
  const segments = 6;
  for (const side of [-1, 1]) {
    for (let i = 0; i < segments; i++) {
      const a0 = -arcMax + (2 * arcMax * i) / segments;
      const a1 = -arcMax + (2 * arcMax * (i + 1)) / segments;
      const mid = (a0 + a1) / 2;
      const chord = 2 * R * Math.sin((a1 - a0) / 2) * 1.04;
      wood.push(
        softBox(THREE, runnerT, runnerT, chord, EDGE.wood)
          .rotateX(-mid)
          .translate(side * runnerX, R - R * Math.cos(mid) + runnerT / 2, R * Math.sin(mid))
      );
    }
  }

  // Posts: the front ones rise to the arms, the back ones to the seat.
  const legZ = d * 0.24;
  const armY = seatTop + 0.2;
  for (const side of [-1, 1]) {
    wood.push(
      box(THREE, 0.04, armY - runnerY(legZ), 0.04, EDGE.wood, side * runnerX, (runnerY(legZ) + armY) / 2, legZ),
      box(THREE, 0.04, boardTop - runnerY(-legZ), 0.04, EDGE.wood, side * runnerX, (runnerY(-legZ) + boardTop) / 2, -legZ),
      // Arm, front post to the back.
      box(THREE, 0.06, 0.03, d * 0.52, EDGE.wood, side * runnerX, armY + 0.015, -d * 0.02),
      // A side rung low between the posts.
      box(THREE, 0.025, 0.025, legZ * 2, EDGE.wood, side * runnerX, runnerY(0) + 0.12, 0)
    );
  }
  // The seat board.
  wood.push(box(THREE, w - 0.06, 0.04, d * 0.56, EDGE.wood, 0, boardTop - 0.02, 0));

  // The back, built upright then leaned back as one.
  const lean = 0.2;
  const backBottomZ = -legZ - 0.01;
  const backLength = (h - 0.02 - boardTop) / Math.cos(lean);
  const back: ThreeNS.BufferGeometry[] = [];
  for (const side of [-1, 1]) back.push(box(THREE, 0.045, backLength, 0.04, EDGE.wood, side * (runnerX - 0.005), backLength / 2, 0));
  back.push(box(THREE, w - 0.1, 0.08, 0.035, EDGE.wood, 0, backLength - 0.04, 0));
  const slats = 5;
  for (let i = 0; i < slats; i++) {
    const x = (i + 0.5 - slats / 2) * ((w - 0.16) / slats);
    back.push(box(THREE, 0.03, backLength - 0.1, 0.02, EDGE.wood, x, (backLength - 0.1) / 2 + 0.02, 0));
  }
  for (const geometry of back) wood.push(geometry.rotateX(-lean).translate(0, boardTop, backBottomZ));
  group.add(mesh(THREE, mergeParts(THREE, wood), surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true })));

  const pad = [cushion(THREE, w - 0.12, cushionThick, d * 0.5, 0, seatTop - cushionThick / 2, d * 0.01)];
  group.add(mesh(THREE, mergeParts(THREE, pad), surfaceMaterial(ctx, 0xd9c7a3, 'fabric', { detailed: true })));
  return group;
}

/** Recliner seat cushion top (it gives a little) as a share of its height. */
const RECLINER_SEAT = 0.6;

/**
 * A recliner: a deep leather armchair with a padded headrest, a thick seat
 * cushion and the folded footrest panel showing at the front.
 */
export function buildRecliner(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const U = EDGE.upholstery;
  const plinth = h * 0.1;
  const armW = w * 0.15;
  const innerW = w - armW * 2;
  group.add(
    mesh(
      THREE,
      box(THREE, w - 0.12, plinth, d * 0.8, EDGE.wood, 0, plinth / 2, 0),
      surfaceMaterial(ctx, 0x2a211b, 'woodOiled')
    )
  );
  const leather = [
    // Seat block and the footrest panel at its front.
    box(THREE, innerW + 0.02, h * 0.42, d * 0.78, U, 0, plinth + h * 0.21, d * 0.06),
    box(THREE, innerW * 0.96, h * 0.3, 0.07, U, 0, plinth + h * 0.17, d / 2 - 0.035),
    // Back and its rolled headrest.
    box(THREE, w * 0.9, h * 0.82, d * 0.2, U, 0, h * 0.41 + plinth * 0.5, -d * 0.39),
    cushion(THREE, innerW * 0.92, h * 0.2, d * 0.14, 0, h * 0.86, -d * 0.24, 0.45),
    cushion(THREE, innerW * 0.92, h * 0.3, d * 0.12, 0, h * 0.67, -d * 0.24, 0.35),
    // Arms, rounded on top.
    ...[-1, 1].map((side) => box(THREE, armW, h * 0.6, d * 0.86, U, side * (w / 2 - armW / 2), plinth + h * 0.3, d * 0.04)),
    // The seat cushion.
    cushion(THREE, innerW * 0.98, h * 0.12, d * 0.6, 0, h * RECLINER_SEAT - h * 0.06 + 0.02, d * 0.1),
  ];
  group.add(mesh(THREE, mergeParts(THREE, leather), surfaceMaterial(ctx, baseColor, 'leather', { detailed: true })));
  return group;
}

/**
 * A loveseat: a two-seat sofa on tapered wooden legs, with two seat and two
 * back cushions and slim arms.
 */
export function buildLoveseat(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const U = EDGE.upholstery;
  const legH = h * 0.125;
  const armW = w * 0.08;
  const innerW = w - armW * 2;

  const legs = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => post(THREE, 0.025, 0.017, 0, legH + 0.02, sx * (w / 2 - 0.08), sz * (d / 2 - 0.08), 8))
  );
  group.add(mesh(THREE, mergeParts(THREE, legs), surfaceMaterial(ctx, DARK_WOOD, 'woodOiled')));

  const body = [
    box(THREE, w, h * 0.3, d * 0.9, U, 0, legH + h * 0.15, d * 0.05),
    box(THREE, w, h * 0.52, d * 0.16, U, 0, h - h * 0.26 - h * 0.04, -d * 0.42),
    ...[-1, 1].map((side) => box(THREE, armW, h * 0.5, d * 0.9, U, side * (w / 2 - armW / 2), legH + h * 0.25, d * 0.05)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, body), surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true })));

  const seatCushionH = h * 0.155;
  const cushionW = innerW / 2;
  const seatBottom = legH + h * 0.3;
  const cushions = [-1, 1].flatMap((side) => [
    cushion(THREE, cushionW * 0.96, seatCushionH, d * 0.62, side * cushionW / 2, seatBottom + seatCushionH / 2, d * 0.12),
    cushion(THREE, cushionW * 0.94, h * 0.36, d * 0.15, side * cushionW / 2, seatBottom + seatCushionH + h * 0.17, -d * 0.27, 0.4),
  ]);
  group.add(mesh(THREE, mergeParts(THREE, cushions), surfaceMaterial(ctx, lightenHex(item.color, 0.12), 'fabric', { detailed: true })));
  return group;
}

/** Corner sofa seat blocks' top as a share of its height; the cushions on them top out at 0.8 h (`lib/seat-surface`). */
const CORNER_SOFA_SEAT = 0.65;

/**
 * A corner sofa: an L of two sofas meeting at the back right. The long run
 * backs onto −z across the full width, the short run on +x comes forward to
 * the front edge and faces −x. Its catalogue box is the rectangle round it.
 */
export function buildCornerSofa(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const U = EDGE.upholstery;
  const seatDepth = Math.min(0.95, d * 0.55, w * 0.4);
  const back = 0.18;
  const arm = 0.18;
  const left = -w / 2;
  const right = w / 2;
  const rear = -d / 2;
  const front = d / 2;
  const legX0 = right - seatDepth; // the short run's inner edge
  const mainFront = rear + seatDepth;

  // The plinth under both runs.
  const plinthH = h * 0.17;
  const inset = 0.06;
  const plinth = [
    box(THREE, w - inset * 2, plinthH, seatDepth - inset * 2, EDGE.wood, 0, plinthH / 2, rear + seatDepth / 2),
    box(THREE, seatDepth - inset * 2, plinthH, front - mainFront, EDGE.wood, (legX0 + right) / 2, plinthH / 2, (mainFront + front) / 2 - inset),
  ];
  group.add(mesh(THREE, mergeParts(THREE, plinth), surfaceMaterial(ctx, 0x2a211b, 'woodOiled')));

  const body = [
    // Seat blocks.
    box(THREE, w, h * 0.5, seatDepth, U, 0, h * 0.4, rear + seatDepth / 2),
    box(THREE, seatDepth, h * 0.5, front - mainFront, U, (legX0 + right) / 2, h * 0.4, (mainFront + front) / 2),
    // The backs: along −z, and along +x.
    box(THREE, w, h * 0.6, back, U, 0, h * 0.7, rear + back / 2),
    box(THREE, back, h * 0.6, d - back, U, right - back / 2, h * 0.7, (rear + back + front) / 2),
    // An arm at each open end.
    box(THREE, arm, h * 0.55, seatDepth - back, U, left + arm / 2, h * 0.575, (rear + back + mainFront) / 2),
    box(THREE, seatDepth - back, h * 0.55, arm, U, (legX0 + right - back) / 2, h * 0.575, front - arm / 2),
  ];
  group.add(mesh(THREE, mergeParts(THREE, body), surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true })));

  // Back cushions lean on both backs; seat cushions fill what is in front.
  const backCushion = 0.14;
  const seatH = h * 0.15;
  const seatY = h * CORNER_SOFA_SEAT + seatH / 2;
  const backH = h * 0.36;
  const backY = h - backH / 2 - 0.01;
  const seatX0 = left + arm;
  const seatX1 = right - back - backCushion;
  const seatZ0 = rear + back + backCushion;
  const seatZ1 = front - arm;
  const gap = 0.015;
  const cushions: ThreeNS.BufferGeometry[] = [];
  // The long run: two seats left of the corner, then the corner seat.
  const runW = (legX0 - seatX0) / 2;
  for (let i = 0; i < 2; i++) {
    cushions.push(cushion(THREE, runW - gap, seatH, mainFront - seatZ0, seatX0 + runW * (i + 0.5), seatY, (seatZ0 + mainFront) / 2));
  }
  cushions.push(cushion(THREE, seatX1 - legX0 - gap, seatH, mainFront - seatZ0, (legX0 + seatX1) / 2, seatY, (seatZ0 + mainFront) / 2));
  cushions.push(cushion(THREE, seatX1 - legX0 - gap, seatH, seatZ1 - mainFront - gap, (legX0 + seatX1) / 2, seatY, (mainFront + seatZ1) / 2));
  // Back cushions along −z, then along +x.
  const along = 3;
  const alongW = (seatX1 - seatX0) / along;
  for (let i = 0; i < along; i++) {
    cushions.push(cushion(THREE, alongW - gap, backH, backCushion, seatX0 + alongW * (i + 0.5), backY, rear + back + backCushion / 2, 0.4));
  }
  const side = 2;
  const sideD = (seatZ1 - seatZ0) / side;
  for (let i = 0; i < side; i++) {
    cushions.push(cushion(THREE, backCushion, backH, sideD - gap, right - back - backCushion / 2, backY, seatZ0 + sideD * (i + 0.5), 0.4));
  }
  group.add(mesh(THREE, mergeParts(THREE, cushions), surfaceMaterial(ctx, lightenHex(item.color, 0.15), 'fabric', { detailed: true })));

  // A throw pillow tucked into the corner.
  // Lifted onto the cushions, its top no higher than the sofa's (as the sofa's pillows).
  const pillow = softBox(THREE, 0.4, 0.3, 0.13, EDGE.cushion, { puff: 0.45 }).rotateX(-0.25).rotateY(-Math.PI / 4);
  pillow.computeBoundingBox();
  const pillowLow = pillow.boundingBox?.min.y ?? 0;
  const pillowHigh = pillow.boundingBox?.max.y ?? 0;
  pillow.translate(seatX1 - 0.2, Math.min(seatY + seatH / 2 - pillowLow - 0.04, h - pillowHigh), seatZ0 + 0.18);
  group.add(mesh(THREE, pillow, surfaceMaterial(ctx, 0xf2d488, 'fabric', { detailed: true })));
  return group;
}

/** Chaise longue mattress top as a share of its height. */
const CHAISE_SEAT = 0.6;

/**
 * A chaise longue: a long upholstered seat on short legs, the raised back
 * leaning out over the −x end, a low back rail and a bolster.
 */
export function buildChaiseLongue(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const legH = h * 0.12;
  const seatTop = h * CHAISE_SEAT;
  const baseTop = seatTop - h * 0.18;

  const legs = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => post(THREE, 0.022, 0.016, 0, legH + 0.02, sx * (w / 2 - 0.07), sz * (d / 2 - 0.07), 8))
  );
  group.add(mesh(THREE, mergeParts(THREE, legs), surfaceMaterial(ctx, DARK_WOOD, 'woodOiled')));

  const U = EDGE.upholstery;
  const backLean = 0.45;
  const backLength = h * 0.55;
  const backThick = 0.14;
  const reachX = (backThick / 2) * Math.cos(backLean) + (backLength / 2) * Math.sin(backLean);
  const reachY = (backThick / 2) * Math.sin(backLean) + (backLength / 2) * Math.cos(backLean);
  const backX = -w / 2 + reachX + 0.01;
  const backY = h - reachY;
  const fabric = [
    box(THREE, w, baseTop - legH, d, U, 0, (legH + baseTop) / 2, 0),
    cushion(THREE, w - 0.04, seatTop - baseTop, d - 0.04, 0, (baseTop + seatTop) / 2, 0, 0.25),
    softBox(THREE, backThick, backLength, d * 0.94, U, { puff: 0.3 })
      .rotateZ(backLean)
      .translate(backX, backY, 0),
    // The low back rail along −z.
    box(THREE, w * 0.42, h * 0.2, 0.09, U, -w * 0.2, seatTop + h * 0.08, -d / 2 + 0.045),
  ];
  group.add(mesh(THREE, mergeParts(THREE, fabric), surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true })));

  // The bolster lies against the back's inner face, clear of the first sitter's hips.
  const bolsterR = 0.075;
  const bolsterY = seatTop + bolsterR * 0.85;
  const innerFaceX = backX + (backThick / 2 - (bolsterY - backY) * Math.sin(backLean)) / Math.cos(backLean);
  const bolster = new THREE.CylinderGeometry(bolsterR, bolsterR, d * 0.78, 14)
    .rotateX(Math.PI / 2)
    .translate(innerFaceX + bolsterR, bolsterY, 0.02);
  group.add(mesh(THREE, bolster, surfaceMaterial(ctx, lightenHex(item.color, 0.2), 'fabric')));
  return group;
}

/**
 * An ottoman: a padded block on four short feet with a tufted top. The
 * item's top is the seat.
 */
export function buildOttoman(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const feet = Math.min(0.06, h * 0.15);
  const legs = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => post(THREE, 0.025, 0.02, 0, feet + 0.01, sx * (w / 2 - 0.06), sz * (d / 2 - 0.06), 8))
  );
  group.add(mesh(THREE, mergeParts(THREE, legs), surfaceMaterial(ctx, DARK_WOOD, 'woodOiled')));

  const topH = Math.min(0.09, h * 0.22);
  const body = [
    box(THREE, w * 0.96, h - feet - topH, d * 0.96, EDGE.upholstery, 0, feet + (h - feet - topH) / 2, 0),
    cushion(THREE, w, topH, d, 0, h - topH / 2, 0, 0.35),
  ];
  group.add(mesh(THREE, mergeParts(THREE, body), surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true })));

  // Buttons on a 3 × 3 grid less the corners: a tufted top.
  const buttons: ThreeNS.BufferGeometry[] = [];
  for (const [bx, bz] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
    buttons.push(new THREE.SphereGeometry(0.014, 8, 6).scale(1, 0.5, 1).translate(bx * w * 0.25, h - 0.006, bz * d * 0.25));
  }
  group.add(mesh(THREE, mergeParts(THREE, buttons), surfaceMaterial(ctx, lightenHex(item.color, -0.25), 'fabric')));
  return group;
}

/**
 * A bean bag: one ball, flattened onto the floor, heaped up behind and
 * pressed down in front where it is sat in (the hips land at about 0.6 h).
 */
export function buildBeanBag(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const body = new THREE.SphereGeometry(1, 20, 14);
  const position = body.attributes.position as ThreeNS.BufferAttribute;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const z = position.getZ(i);
    const shaped = y < 0 ? y * 0.3 : y * (1 + 0.9 * Math.max(0, -z) - 0.8 * Math.max(0, z + 0.35));
    position.setY(i, shaped);
    low = Math.min(low, shaped);
    high = Math.max(high, shaped);
  }
  // Stand it on the floor, exactly h tall and inside its box.
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, position.getX(i) * (w / 2) * 0.97, ((position.getY(i) - low) / (high - low)) * h, position.getZ(i) * (d / 2) * 0.97);
  }
  body.computeVertexNormals();
  group.add(mesh(THREE, body, surfaceMaterial(ctx, baseColor, 'fabric')));
  return group;
}

/**
 * A high chair: four splayed legs, a small seat with a back and arms, the
 * tray in front, and a footrest. For a child, so no walker sits in it; it
 * pulls up to a table, the seat under the top and the tray over it.
 */
export function buildHighChair(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const seatY = h * 0.55;
  const topX = w * 0.3;
  const topZ = d * 0.24;
  const footX = w / 2 - 0.03;
  const footZ = d / 2 - 0.03;
  const t = 0.035;
  const wood: ThreeNS.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      wood.push(beam(THREE, t, [sx * footX, 0.0, sz * footZ], [sx * topX, seatY, sz * topZ]));
    }
    // Side rungs between front and back legs.
    const rungY = h * 0.22;
    const rungX = footX - ((footX - topX) * rungY) / seatY;
    const rungZ = footZ - ((footZ - topZ) * rungY) / seatY;
    wood.push(box(THREE, 0.025, 0.025, rungZ * 2, EDGE.wood, sx * rungX, rungY, 0));
  }
  // Footrest across the front legs.
  const footY = h * 0.3;
  const footRestZ = footZ - ((footZ - topZ) * footY) / seatY;
  const footRestX = footX - ((footX - topX) * footY) / seatY;
  wood.push(box(THREE, footRestX * 2, 0.025, 0.08, EDGE.wood, 0, footY, footRestZ));
  // Seat, back, arms and the tray.
  wood.push(
    box(THREE, topX * 2 + t, 0.035, topZ * 2 + t, EDGE.wood, 0, seatY, 0),
    box(THREE, topX * 2, h * 0.32, 0.03, EDGE.wood, 0, seatY + h * 0.18, -topZ),
    ...[-1, 1].map((side) => box(THREE, 0.03, 0.03, topZ * 2, EDGE.wood, side * topX, seatY + h * 0.17, 0)),
    ...[-1, 1].map((side) => box(THREE, 0.025, h * 0.21, 0.025, EDGE.wood, side * topX, seatY + h * 0.115, topZ * 0.6))
  );
  group.add(mesh(THREE, mergeParts(THREE, wood), surfaceMaterial(ctx, baseColor, 'woodLacquered', { detailed: true })));

  const trayD = d / 2 - topZ + 0.05;
  // The tray clears a 0.76 m table top, so the chair pulls up with the tray over it (lib/geometry tucks it).
  const tray = [box(THREE, topX * 2 + 0.1, 0.025, trayD, EDGE.wood, 0, seatY + h * 0.235, d / 2 - trayD / 2 - 0.01)];
  const pad = cushion(THREE, topX * 2 - 0.03, 0.03, topZ * 2 - 0.04, 0, seatY + 0.03, 0.01, 0.3);
  group.add(mesh(THREE, mergeParts(THREE, [...tray, pad]), surfaceMaterial(ctx, 0xf5f1e8, 'plastic')));
  return group;
}

/**
 * A dining bench: a two-plank top on trestle ends with feet and a low
 * stretcher; it tucks under a table like a chair. Its top is the seat.
 */
export function buildDiningBench(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const topH = Math.min(0.05, h * 0.12);
  const footH = 0.04;
  const endX = w / 2 - Math.min(0.15, w * 0.1);
  const plank = d / 2 - 0.003;
  const parts = [
    ...[-1, 1].map((side) => box(THREE, w, topH, plank, EDGE.wood, 0, h - topH / 2, side * (d / 4))),
    ...[-1, 1].flatMap((side) => [
      box(THREE, 0.06, h - topH - footH, d * 0.62, EDGE.wood, side * endX, footH + (h - topH - footH) / 2, 0),
      box(THREE, 0.08, footH, d * 0.94, EDGE.wood, side * endX, footH / 2, 0),
    ]),
    box(THREE, endX * 2, 0.05, 0.05, EDGE.wood, 0, h * 0.35, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, parts), surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true })));
  return group;
}

// ─── Tables ─────────────────────────────────────────────────────────────────
// Each top's underside stays above 0.9 × height (`TABLE_TOP_FRACTION` in
// lib/geometry), the height a tucked-in seat must stay under.

/** A round dining table: a disc top on a turned pedestal with four feet. */
export function buildRoundDiningTable(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const radius = Math.min(w, d) / 2;
  const topH = Math.min(0.04, h * 0.06);
  const parts = [
    new THREE.CylinderGeometry(radius, radius, topH, 40).translate(0, h - topH / 2, 0),
    // A skirt ring under the top.
    new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, 0.04, 16).translate(0, h - topH - 0.02, 0),
    post(THREE, radius * 0.1, radius * 0.14, 0.06, h - topH - 0.04, 0, 0, 14),
    post(THREE, radius * 0.17, radius * 0.17, 0.08, 0.16, 0, 0, 14),
    ...[0, 1].map((i) => softBox(THREE, 0.07, 0.06, radius * 1.05, EDGE.wood).rotateY(Math.PI / 4 + (i * Math.PI) / 2).translate(0, 0.03, 0)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, parts), surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true })));
  return group;
}

/**
 * A bistro table: a round enamelled top in the item's colour on a slim
 * black cast column with three splayed feet.
 */
export function buildBistroTable(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const radius = Math.min(w, d) / 2;
  const topH = 0.025;
  const top = [
    new THREE.CylinderGeometry(radius, radius, topH, 32).translate(0, h - topH / 2, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, top), surfaceMaterial(ctx, baseColor, 'ceramic')));

  const iron: ThreeNS.BufferGeometry[] = [
    // A rim band round the top's edge, and the plate under it.
    new THREE.CylinderGeometry(radius, radius, 0.02, 32, 1, true).translate(0, h - topH - 0.005, 0),
    new THREE.CylinderGeometry(radius * 0.3, radius * 0.3, 0.02, 16).translate(0, h - topH - 0.01, 0),
    post(THREE, 0.022, 0.03, 0.05, h - topH - 0.02, 0, 0, 10),
    post(THREE, 0.045, 0.045, 0.04, 0.12, 0, 0, 12),
  ];
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const tip = radius * 0.78;
    iron.push(
      beam(THREE, 0.025, [Math.sin(angle) * 0.03, 0.1, Math.cos(angle) * 0.03], [Math.sin(angle) * tip, 0.015, Math.cos(angle) * tip], 0.004)
    );
  }
  group.add(mesh(THREE, mergeParts(THREE, iron), surfaceMaterial(ctx, BLACK_STEEL, 'painted')));
  return group;
}

/**
 * A console table: a slim top over an apron with two drawers, tapered square
 * legs and a lower shelf. Stands against a wall; no seat tucks under it.
 */
export function buildConsoleTable(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const topH = 0.035;
  const apronH = Math.min(0.1, h * 0.13);
  const legT = 0.04;
  const legX = w / 2 - 0.03 - legT / 2;
  const legZ = d / 2 - 0.02 - legT / 2;
  const apronD = legZ * 2 + legT;
  const apronY = h - topH - apronH / 2;
  const parts = [
    box(THREE, w, topH, d, EDGE.wood, 0, h - topH / 2, 0),
    box(THREE, legX * 2, apronH, apronD, EDGE.wood, 0, apronY, 0),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => beam(THREE, legT, [sx * legX, 0, sz * legZ], [sx * legX, h - topH, sz * legZ]))),
    box(THREE, legX * 2, 0.022, apronD - 0.01, EDGE.wood, 0, h * 0.2, 0),
    // Drawer fronts, proud of the apron.
    ...[-1, 1].map((side) => box(THREE, legX * 0.86, apronH * 0.7, 0.012, EDGE.wood, side * legX * 0.5, apronY, apronD / 2 + 0.006)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, parts), surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true })));

  const knobs = [-1, 1].map((side) => new THREE.SphereGeometry(0.012, 10, 8).translate(side * legX * 0.5, apronY, apronD / 2 + 0.018));
  group.add(mesh(THREE, mergeParts(THREE, knobs), surfaceMaterial(ctx, 0xc9a227, 'brushedMetal')));
  return group;
}

/**
 * A farmhouse table: a long top of four planks in the item's wood over a
 * painted apron and turned legs; three chairs a side and one at each end.
 */
export function buildFarmhouseTable(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const topH = Math.min(0.05, h * 0.07);
  const planks = 4;
  const plankD = d / planks;
  const top = Array.from({ length: planks }, (_, i) =>
    box(THREE, w, topH, plankD - 0.004, EDGE.wood, 0, h - topH / 2, -d / 2 + plankD * (i + 0.5))
  );
  group.add(mesh(THREE, mergeParts(THREE, top), surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true })));

  const legT = 0.09;
  const legX = w / 2 - 0.12;
  const legZ = d / 2 - 0.1;
  const apronH = Math.min(0.08, h * 0.1);
  const under = h - topH;
  const frame: ThreeNS.BufferGeometry[] = [
    // The apron, set in from the top's edge.
    ...[-1, 1].map((side) => box(THREE, legX * 2, apronH, 0.025, EDGE.wood, 0, under - apronH / 2, side * legZ)),
    ...[-1, 1].map((side) => box(THREE, 0.025, apronH, legZ * 2, EDGE.wood, side * legX, under - apronH / 2, 0)),
  ];
  const blockH = apronH + 0.03;
  const footH = 0.09;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * legX;
      const z = sz * legZ;
      frame.push(
        box(THREE, legT, blockH, legT, EDGE.wood, x, under - blockH / 2, z),
        box(THREE, legT * 0.9, footH, legT * 0.9, EDGE.wood, x, footH / 2, z)
      );
    }
  }
  group.add(mesh(THREE, mergeParts(THREE, frame), surfaceMaterial(ctx, 0xefebe4, 'painted')));

  // The turned part of each leg, between the block and the foot.
  const turned = [-1, 1].flatMap((sx) =>
    [-1, 1].flatMap((sz) => {
      const x = sx * legX;
      const z = sz * legZ;
      const y0 = footH;
      const y1 = under - blockH;
      const mid = (y0 + y1) / 2;
      return [
        post(THREE, legT * 0.32, legT * 0.45, y0, mid, x, z, 10),
        post(THREE, legT * 0.45, legT * 0.32, mid, y1, x, z, 10),
      ];
    })
  );
  group.add(mesh(THREE, mergeParts(THREE, turned), surfaceMaterial(ctx, 0xefebe4, 'painted')));
  return group;
}

/** Glass tint and see-through share; it casts no shadow (#551). */
const GLASS_TINT = 0xd6eef0;

/**
 * A glass coffee table: a frame of thin bars in the item's (metal) colour
 * holding a glass top and a glass shelf.
 */
export function buildGlassCoffeeTable(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const glassH = 0.012;
  const bar = 0.025;
  const legX = w / 2 - bar / 2;
  const legZ = d / 2 - bar / 2;
  const frameTop = h - glassH;
  const shelfY = h * 0.25;
  const frame: ThreeNS.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) frame.push(box(THREE, bar, frameTop, bar, 0.003, sx * legX, frameTop / 2, sz * legZ));
  }
  for (const y of [frameTop - bar / 2, shelfY - glassH - bar / 2]) {
    for (const side of [-1, 1]) {
      frame.push(
        box(THREE, w - bar * 2, bar, bar, 0.003, 0, y, side * legZ),
        box(THREE, bar, bar, d - bar * 2, 0.003, side * legX, y, 0)
      );
    }
  }
  group.add(mesh(THREE, mergeParts(THREE, frame), surfaceMaterial(ctx, baseColor, 'brushedMetal')));

  // Two panes, each its own mesh so they sort back to front, and neither
  // writes depth: the shelf shows through the top. A colliding table's glass
  // takes the tint, as the shower's does.
  const glass = new THREE.MeshStandardMaterial({
    color: hasCollision ? baseColor : GLASS_TINT,
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: hasCollision ? 0.7 : 0.35,
    depthWrite: false,
  });
  const panes = [
    box(THREE, w, glassH, d, 0.002, 0, h - glassH / 2, 0),
    box(THREE, w - bar * 2, glassH, d - bar * 2, 0.002, 0, shelfY - glassH / 2, 0),
  ];
  for (const geometry of panes) {
    const pane = mesh(THREE, geometry, glass);
    pane.castShadow = false;
    group.add(pane);
  }
  return group;
}

/**
 * A bar table at pub height: a square wooden top on a black column with a
 * footrest ring and a heavy round base.
 */
export function buildBarTable(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const topH = 0.04;
  group.add(
    mesh(THREE, box(THREE, w, topH, d, EDGE.wood, 0, h - topH / 2, 0), surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true }))
  );
  const reach = Math.min(w, d) / 2;
  const steel = [
    new THREE.CylinderGeometry(reach * 0.72, reach * 0.76, 0.03, 28).translate(0, 0.015, 0),
    post(THREE, 0.04, 0.04, 0.03, h - topH - 0.02, 0, 0, 14),
    new THREE.CylinderGeometry(reach * 0.35, reach * 0.35, 0.02, 16).translate(0, h - topH - 0.01, 0),
    // The footrest ring, a third of the way up, on four short spokes.
    new THREE.CylinderGeometry(reach * 0.6, reach * 0.6, 0.02, 28, 1, true).translate(0, h * 0.3, 0),
    ...[0, 1].map((i) => softBox(THREE, 0.015, 0.015, reach * 1.2, 0.003).rotateY((i * Math.PI) / 2).translate(0, h * 0.3, 0)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, steel), surfaceMaterial(ctx, BLACK_STEEL, 'painted')));
  return group;
}
