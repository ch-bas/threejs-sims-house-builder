import { SOFA_CUSHION_TOP, UPHOLSTERED_BASE_FRONT, UPHOLSTERED_SEAT_LIP } from '../../lib/seat-surface';
import { type BuilderContext, EDGE, mergeParts, mesh, cornerPositions, lightenHex, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/** How far an upholstered base's plinth sits in from the seat above it. */
const PLINTH_INSET = 0.06;

/** A softBox part placed in the item's frame, for `mergeParts`. */
function part(THREE: BuilderContext['THREE'], w: number, h: number, d: number, radius: number, x: number, y: number, z: number): ThreeNS.BufferGeometry {
  return softBox(THREE, w, h, d, radius).translate(x, y, z);
}

/**
 * The dark recessed base under an upholstered seat, from the floor up: the
 * seats start 10 cm or more above it, so they hovered with nothing under them.
 * Each footprint is [width, depth, x, z]; together they are one draw call.
 */
function addPlinth(
  ctx: BuilderContext,
  group: ThreeNS.Group,
  height: number,
  footprints: ReadonlyArray<readonly [number, number, number, number]>
): void {
  const { THREE } = ctx;
  const parts = footprints.map(([width, depth, x, z]) =>
    part(THREE, width - PLINTH_INSET * 2, height, depth - PLINTH_INSET * 2, EDGE.wood, x, height / 2, z)
  );
  group.add(mesh(THREE, mergeParts(THREE, parts), surfaceMaterial(ctx, 0x2a211b, 'woodOiled')));
}

export function buildChair(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const seatMat = surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true });

  const seat = mesh(THREE, softBox(THREE, item.width, item.height * 0.1, item.depth, EDGE.wood), seatMat);
  seat.position.y = item.height * 0.5;
  group.add(seat);

  const back = mesh(THREE, softBox(THREE, item.width, item.height * 0.5, item.depth * 0.1, EDGE.wood), seatMat);
  back.position.set(0, item.height * 0.75, -item.depth * 0.45);
  group.add(back);

  const legMat = surfaceMaterial(ctx, 0x654321, 'woodOiled');
  const legGeo = new THREE.CylinderGeometry(0.03, 0.03, item.height * 0.5, 8);
  for (const [x, y, z] of cornerPositions(item.width * 0.4, item.height * 0.25, item.depth * 0.4)) {
    const leg = mesh(THREE, legGeo, legMat);
    leg.position.set(x, y, z);
    group.add(leg);
  }

  return group;
}

export function buildArmchair(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const mat = surfaceMaterial(ctx, baseColor, 'leather', { detailed: true });
  const { width: w, depth: d, height: h } = item;
  // The base stops short under the seat (lib/seat-surface): a sitter's legs tuck in.
  const baseDepth = d * (0.425 + UPHOLSTERED_BASE_FRONT);
  const baseZ = d * ((UPHOLSTERED_BASE_FRONT - 0.425) / 2);
  addPlinth(ctx, group, h * 0.15, [[w, baseDepth, 0, baseZ]]);

  // Seat, back and arms share the leather: one draw call (#755). The back
  // stays inside the item's box.
  const lip = h * UPHOLSTERED_SEAT_LIP;
  const upholstery = [
    part(THREE, w, h * 0.45 - lip, baseDepth, EDGE.upholstery, 0, h * 0.35 - lip / 2, baseZ),
    part(THREE, w, lip, d * 0.85, EDGE.upholstery, 0, h * 0.575 - lip / 2, 0),
    part(THREE, w, h * 0.65, d * 0.18, EDGE.upholstery, 0, h * 0.675, -d * 0.41),
    // Panel arms down to the floor, flush with the seat's front: the base between them is set back.
    ...[-1, 1].map((dx) => part(THREE, w * 0.15, h * 0.7, d * 0.85, EDGE.upholstery, dx * w * 0.425, h * 0.35, 0)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, upholstery), mat));
  return group;
}

export function buildBench(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const mat = surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true });
  const seat = mesh(THREE, softBox(THREE, item.width, item.height * 0.18, item.depth, EDGE.wood), mat);
  seat.position.y = item.height * 0.91;
  group.add(seat);

  const legGeo = softBox(THREE, item.width * 0.08, item.height * 0.82, item.depth * 0.6, EDGE.wood);
  for (const dx of [-1, 1]) {
    const leg = mesh(THREE, legGeo, mat);
    leg.position.set(dx * item.width * 0.42, item.height * 0.41, 0);
    group.add(leg);
  }
  return group;
}

/** The standard sofa's seat lip top, as a share of its height; its cushions, 0.1 h thick, lie on it. */
const SOFA_LIP_TOP = 0.55;

export function buildSofa(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const sofaMat = surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true });
  const { width: w, depth: d, height: h } = item;
  const U = EDGE.upholstery;

  const shape = item.sofaShape ?? 'standard';
  const plinthHeight = h * 0.17;
  // Every part in the sofa's own fabric draws as one mesh (#755).
  const addBody = (parts: ThreeNS.BufferGeometry[]): void => {
    group.add(mesh(THREE, mergeParts(THREE, parts), sofaMat));
  };

  if (shape === 'standard') {
    // The base stops short under the seat (lib/seat-surface): a sitter's legs tuck in.
    const baseDepth = d * (0.4 + UPHOLSTERED_BASE_FRONT);
    const baseZ = d * ((UPHOLSTERED_BASE_FRONT - 0.4) / 2);
    const lip = h * UPHOLSTERED_SEAT_LIP;
    addPlinth(ctx, group, plinthHeight, [[w, baseDepth, 0, baseZ]]);
    // The seat lip's top at 0.55 h and the cushions on it to 0.64 h (lib/seat-surface):
    // below the arms, so a sitter's thighs rest on the cushions, not in them (#1216).
    addBody([
      part(THREE, w, h * 0.4 - lip, baseDepth, U, 0, h * 0.35 - lip / 2, baseZ),
      part(THREE, w, lip, d * 0.8, U, 0, SOFA_LIP_TOP * h - lip / 2, 0),
      part(THREE, w, h * 0.6, d * 0.15, U, 0, h * 0.7, -d * 0.4),
      // Panel arms down to the floor, flush with the seat's front: the base between them is set back.
      ...[-1, 1].map((dx) => part(THREE, w * 0.1, h * 0.7, d * 0.8, U, dx * w * 0.45, h * 0.35, 0)),
    ]);

    // Seat cushions — one per "person seat" (divide the sofa into pillows).
    const cushionMat = surfaceMaterial(ctx, lightenHex(item.color, 0.15), 'fabric', { detailed: true });
    const cushionCount = Math.max(2, Math.min(4, Math.round(w / 0.8)));
    const cushionWidth = (w * 0.92) / cushionCount;
    const cushions = Array.from({ length: cushionCount }, (_, i) =>
      // Thin enough that a sitter sunk into them (lib/seat-surface) still shows a lap.
      softBox(THREE, cushionWidth * 0.92, h * 0.1, d * 0.65, EDGE.cushion, { puff: 0.3 }).translate(
        (i + 0.5 - cushionCount / 2) * cushionWidth,
        (SOFA_CUSHION_TOP - 0.05) * h,
        d * 0.05
      )
    );
    group.add(mesh(THREE, mergeParts(THREE, cushions), cushionMat));

    // A bolster on each arm, lying along its front half (#1212), clear of a
    // sitter's elbow resting on the back half. Not on the
    // seat or against the back: a walker on an end seat fills the seat from
    // the backrest to the arm, knees reaching over the arm's inner edge and
    // the shoulder and resting hand over its back half, so a throw pillow in
    // the corner went through the sitter. Inside the sofa's box.
    const pillowColors: ReadonlyArray<number> = [0xf2d488, 0xeb9d6b, 0x9ec6c0];
    const armTop = h * 0.7;
    const armWidth = w * 0.1;
    const radius = Math.min(0.07, armWidth * 0.35, (h - armTop) * 0.3);
    const armFront = d * 0.4;
    const length = Math.min(0.36, armFront - 0.01);
    for (const dx of [-1, 1]) {
      const color = pillowColors[(dx + 1) / 2 % pillowColors.length]!;
      // Plain fabric: the weave detail needs UVs in metres, which a capsule lacks.
      const pillowMat = surfaceMaterial(ctx, color, 'fabric');
      const geometry = new THREE.CapsuleGeometry(radius, length - 2 * radius, 6, 16).rotateX(Math.PI / 2);
      const pillow = mesh(THREE, geometry, pillowMat);
      pillow.position.set(dx * (w / 2 - radius - 0.005), armTop + radius * 0.85, armFront - 0.01 - length / 2);
      group.add(pillow);
    }
  } else if (shape === 'L-shape') {
    addPlinth(ctx, group, plinthHeight, [[w, d * 0.8, 0, 0]]);
    addBody([
      part(THREE, w * 0.7, h * 0.5, d * 0.8, U, -w * 0.15, h * 0.4, 0),
      part(THREE, w * 0.7, h * 0.6, d * 0.15, U, -w * 0.15, h * 0.7, -d * 0.4),
      part(THREE, w * 0.4, h * 0.5, d * 0.8, U, w * 0.3, h * 0.4, 0),
      part(THREE, w * 0.15, h * 0.6, d * 0.6, U, w * 0.425, h * 0.7, -d * 0.1),
      part(THREE, w * 0.1, h * 0.4, d * 0.7, U, -w * 0.45, h * 0.5, 0),
    ]);
  } else {
    addPlinth(ctx, group, plinthHeight, [
      [w * 0.6, d * 0.7, 0, -d * 0.15],
      [w * 0.25, d * 0.7, -w * 0.375, d * 0.15],
      [w * 0.25, d * 0.7, w * 0.375, d * 0.15],
    ]);
    addBody([
      part(THREE, w * 0.6, h * 0.5, d * 0.7, U, 0, h * 0.4, -d * 0.15),
      part(THREE, w * 0.6, h * 0.6, d * 0.15, U, 0, h * 0.7, -d * 0.425),
      ...[-1, 1].flatMap((dx) => [
        part(THREE, w * 0.25, h * 0.5, d * 0.7, U, dx * w * 0.375, h * 0.4, d * 0.15),
        part(THREE, w * 0.15, h * 0.6, d * 0.7, U, dx * w * 0.425, h * 0.7, d * 0.15),
      ]),
      softBox(THREE, w * 0.4, h * 0.3, d * 0.4, EDGE.cushion, { puff: 0.3 }).translate(0, h * 0.35, d * 0.25),
    ]);
  }
  return group;
}

/** A bar stool's seat cushion, in metres. */
const STOOL_SEAT_THICKNESS = 0.05;

/**
 * A bar stool (#621): a round seat in the item's colour on a steel column,
 * with a footrest ring and a base plate. The seat's top is the item's top
 * (`lib/seat-surface`).
 */
export function buildBarStool(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const radius = Math.min(item.width, item.depth) / 2;
  const seatThickness = Math.min(STOOL_SEAT_THICKNESS, item.height * 0.1);
  const seat = new THREE.CylinderGeometry(radius * 0.85, radius * 0.8, seatThickness, 24).translate(0, item.height - seatThickness / 2, 0);
  group.add(mesh(THREE, seat, surfaceMaterial(ctx, baseColor, 'leather')));

  const steel = [
    new THREE.CylinderGeometry(radius * 0.75, radius * 0.8, 0.02, 24).translate(0, 0.01, 0),
    new THREE.CylinderGeometry(0.025, 0.025, item.height - seatThickness - 0.02, 10).translate(0, 0.02 + (item.height - seatThickness - 0.02) / 2, 0),
    // The footrest: a flat ring a third of the way up.
    new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, 0.015, 24, 1, true).translate(0, item.height * 0.33, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, steel), surfaceMaterial(ctx, 0x9e9e9e, 'brushedMetal')));
  return group;
}
