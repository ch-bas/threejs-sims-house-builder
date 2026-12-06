import { fitHungDecor } from '../../lib/mount-band';
import { WALL_BED_MATTRESS_TOP } from '../../lib/seat-surface';
import { type BuilderContext, EDGE, lightenHex, material, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/*
 * Flex and multigenerational pieces (#1114): a fold-down wall bed, a grab
 * rail, a level-access shower and a stair lift. Every part is placed in the
 * item's frame (front +z, back on the wall at -z, floor at y = 0) and stays
 * inside the catalogue box; parts that share a material are merged.
 */

type Three = BuilderContext['THREE'];
type Geometry = ThreeNS.BufferGeometry;

/** A hung piece's back stands this far off the wall plane (see #276). */
const HUNG_WALL_GAP = 0.01;
/** The wall bed's cabinet: how deep it stands out from the wall. */
export const WALL_BED_CABINET_DEPTH = 0.42;

function board(THREE: Three, w: number, h: number, d: number, x: number, y: number, z: number, radius: number = EDGE.wood): Geometry {
  return softBox(THREE, w, h, d, radius).translate(x, y, z);
}

/** A tube along x. */
function barX(THREE: Three, radius: number, length: number, x: number, y: number, z: number, segments = 10): Geometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).rotateZ(Math.PI / 2).translate(x, y, z);
}

/** A tube along z, from the wall out. */
function barZ(THREE: Three, radius: number, length: number, x: number, y: number, z: number, segments = 10): Geometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(Math.PI / 2).translate(x, y, z);
}

/** A vertical tube. */
function barY(THREE: Three, radius: number, length: number, x: number, y: number, z: number, segments = 10): Geometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).translate(x, y, z);
}

function add(group: ThreeNS.Group, THREE: Three, parts: readonly Geometry[], mat: ThreeNS.Material): ThreeNS.Mesh | null {
  if (parts.length === 0) return null;
  const part = mesh(THREE, mergeParts(THREE, parts), mat);
  group.add(part);
  return part;
}

/**
 * A fold-down wall bed, folded down: the tall cabinet on the wall at -z
 * (the colour is the cabinet's), the bed frame on two fold-out legs at the
 * foot, a mattress, a duvet and two pillows at the head. Walkers sleep in
 * it as in any bed (lib/npc-seats); the mattress top is `WALL_BED_MATTRESS_TOP`.
 */
export function buildWallBed(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const back = -d / 2;
  const cabinet = Math.min(WALL_BED_CABINET_DEPTH, d * 0.3);
  const side = 0.035;
  const mattressTop = h * WALL_BED_MATTRESS_TOP;
  const mattressH = Math.min(0.2, mattressTop * 0.4);
  const frameTop = mattressTop - mattressH;
  const frameH = Math.min(0.1, frameTop * 0.5);
  // The cabinet: sides, top, a back panel and a shelf across over the pillows.
  const shell: Geometry[] = [
    board(THREE, side, h, cabinet, -w / 2 + side / 2, h / 2, back + cabinet / 2),
    board(THREE, side, h, cabinet, w / 2 - side / 2, h / 2, back + cabinet / 2),
    board(THREE, w - side * 2, side, cabinet, 0, h - side / 2, back + cabinet / 2),
    board(THREE, w - side * 2, 0.02, cabinet * 0.6, 0, h * 0.72, back + 0.02 + (cabinet * 0.6) / 2),
  ];
  // The bed frame: the cabinet's front panel, now lying flat, and the fold-out legs.
  const frameDepth = d - cabinet + side;
  shell.push(board(THREE, w - side * 2, frameH, frameDepth, 0, frameTop - frameH / 2, d / 2 - frameDepth / 2));
  add(group, THREE, shell, surfaceMaterial(ctx, baseColor, 'painted'));
  add(group, THREE, [new THREE.BoxGeometry(w - side * 2, h - side, 0.012).translate(0, (h - side) / 2, back + HUNG_WALL_GAP + 0.006)],
    surfaceMaterial(ctx, lightenHex(item.color, -0.18), 'painted'));
  const legs: Geometry[] = [];
  for (const sx of [-1, 1]) legs.push(barY(THREE, 0.018, frameTop - frameH, sx * (w / 2 - 0.12), (frameTop - frameH) / 2, d / 2 - 0.08, 8));
  // The fold-out leg's bar across the foot.
  legs.push(barX(THREE, 0.012, w - 0.24, 0, 0.06, d / 2 - 0.08, 8));
  add(group, THREE, legs, surfaceMaterial(ctx, 0x9e9e9e, 'brushedMetal'));

  const innerW = w - side * 2 - 0.02;
  const bedD = frameDepth - 0.02;
  const bedZ = d / 2 - 0.01 - bedD / 2;
  add(group, THREE, [board(THREE, innerW, mattressH, bedD, 0, frameTop + mattressH / 2, bedZ, EDGE.upholstery)],
    surfaceMaterial(ctx, 0xf5f5f5, 'fabric', { detailed: true }));
  // The duvet over the foot two-thirds, a little over the mattress top.
  const duvetD = bedD * 0.66;
  add(group, THREE, [softBox(THREE, innerW + 0.01, 0.05, duvetD, EDGE.cushion, { puff: 0.3 }).translate(0, mattressTop + 0.02, d / 2 - 0.015 - duvetD / 2)],
    surfaceMaterial(ctx, 0x90a4ae, 'fabric', { detailed: true }));
  const pillows: Geometry[] = [];
  const pillowW = Math.min(0.6, innerW * 0.42);
  const pillowZ = back + cabinet + 0.2;
  for (const sx of innerW > 1.1 ? [-1, 1] : [0]) {
    pillows.push(softBox(THREE, pillowW, 0.11, 0.34, EDGE.cushion, { puff: 0.5 }).translate(sx * innerW * 0.24, mattressTop + 0.05, pillowZ));
  }
  add(group, THREE, pillows, surfaceMaterial(ctx, 0xffffff, 'fabric'));
  return group;
}

/**
 * A grab rail on the wall: one bar on two round flanges, hung at the height
 * in lib/mount-band. The colour is the bar's.
 */
export function buildGrabRail(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item: authored, baseColor } = ctx;
  const { mount, height } = fitHungDecor(authored, ctx.storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const radius = Math.min(0.017, height / 2);
  const wall = -item.depth / 2 + HUNG_WALL_GAP;
  const barZPos = item.depth / 2 - radius;
  const y = mount + height / 2;
  // The flange's rose on the wall fills the rail's height; its edge stays inside the width.
  const flange = Math.min(height / 2, item.width * 0.1);
  const parts: Geometry[] = [barX(THREE, radius, item.width - flange * 2, 0, y, barZPos, 14)];
  for (const sx of [-1, 1]) {
    const x = sx * (item.width / 2 - flange);
    // The arm from the flange out to the bar, and the rose.
    parts.push(barZ(THREE, radius * 0.8, barZPos - wall, x, y, (wall + barZPos) / 2, 10));
    parts.push(barZ(THREE, flange, 0.012, x, y, wall + 0.006, 16));
    // A rounded end where the bar turns into the arm.
    parts.push(new THREE.SphereGeometry(radius, 10, 8).translate(x, y, barZPos));
  }
  add(group, THREE, parts, surfaceMaterial(ctx, baseColor, 'brushedMetal'));
  return group;
}

/**
 * A level-access shower: a tiled floor laid flush with a linear drain, a
 * tiled back wall (the colour is the tiles'), one fixed glass panel down the
 * right side, a rain head on its riser, a fold-down seat and a grab rail.
 */
export function buildLevelAccessShower(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const back = -d / 2;
  const panel = 0.02;
  const floor = 0.012;
  const tiles: Geometry[] = [
    // Floor, flush with the room, falling to the drain.
    board(THREE, w, floor, d, 0, floor / 2, 0, 0.002),
    // Back wall.
    board(THREE, w, h - floor, panel, 0, floor + (h - floor) / 2, back + panel / 2),
  ];
  add(group, THREE, tiles, surfaceMaterial(ctx, baseColor, 'ceramic'));
  // The linear drain along the back.
  add(group, THREE, [new THREE.BoxGeometry(w * 0.8, 0.003, 0.05).translate(0, floor + 0.0015, back + panel + 0.07)], surfaceMaterial(ctx, 0x546e7a, 'brushedMetal'));

  const glassH = h - floor - 0.05;
  const glass = mesh(
    THREE,
    new THREE.BoxGeometry(0.01, glassH, d - panel - 0.02).translate(w / 2 - 0.02, floor + glassH / 2, back + panel + (d - panel - 0.02) / 2),
    new THREE.MeshStandardMaterial({
      color: 0xe1f5fe,
      roughness: 0.1,
      metalness: 0,
      transparent: true,
      opacity: hasCollision ? 0.7 : 0.28,
      side: THREE.DoubleSide,
    })
  );
  if (hasCollision) (glass.material as ThreeNS.MeshStandardMaterial).color.set(0xff0000);
  // Glass casts no shadow (#551).
  glass.castShadow = false;
  group.add(glass);

  const riserX = -w * 0.15;
  const fittings: Geometry[] = [
    // The glass panel's wall channel and its brace to the back wall at the top.
    new THREE.BoxGeometry(0.025, glassH, 0.03).translate(w / 2 - 0.02, floor + glassH / 2, back + panel + 0.015),
    barZ(THREE, 0.008, d * 0.5, w / 2 - 0.02, h - 0.06, back + panel + d * 0.25, 8),
    // Riser, arm and the rain head.
    barY(THREE, 0.011, h * 0.55, riserX, h * 0.58, back + panel + 0.03),
    barZ(THREE, 0.011, 0.25, riserX, h * 0.86, back + panel + 0.14),
    new THREE.CylinderGeometry(0.11, 0.11, 0.015, 20).translate(riserX, h * 0.85, back + panel + 0.26),
    // The mixer, and a grab rail along the back wall.
    barX(THREE, 0.025, 0.06, riserX + 0.2, h * 0.5, back + panel + 0.03, 14),
    barX(THREE, 0.016, Math.min(0.6, w * 0.45), riserX + 0.15, h * 0.42, back + panel + 0.07, 12),
  ];
  add(group, THREE, fittings, surfaceMaterial(ctx, 0xcfd8dc, 'brushedMetal'));
  // A fold-down seat on the left end of the back wall, folded down.
  const seatW = Math.min(0.42, w * 0.35);
  const seatX = -w / 2 + seatW / 2 + 0.04;
  add(group, THREE, [board(THREE, seatW, 0.03, 0.36, seatX, 0.47, back + panel + 0.18)], surfaceMaterial(ctx, 0xeceff1, 'plastic'));
  return group;
}

/**
 * A stair lift beside a stair: a rail on low posts climbing along the item
 * (low at -z, like the stairs, high at +z) and the chair parked at its foot,
 * facing +x. The colour is the chair's upholstery.
 */
export function buildStairLift(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const railX = -w / 2 + 0.06;
  const railRadius = 0.035;
  const y0 = 0.32;
  const y1 = h - railRadius - 0.01;
  const z0 = -d / 2 + 0.12;
  const z1 = d / 2 - railRadius - 0.01;
  const run = Math.hypot(z1 - z0, y1 - y0);
  const rail: Geometry[] = [
    new THREE.CylinderGeometry(railRadius, railRadius, run, 12)
      .rotateX(Math.atan2(z1 - z0, y1 - y0))
      .translate(railX, (y0 + y1) / 2, (z0 + z1) / 2),
  ];
  // Posts down to the floor along the rail.
  for (const t of [0.05, 0.5, 0.95]) {
    const y = y0 + (y1 - y0) * t;
    const z = z0 + (z1 - z0) * t;
    rail.push(new THREE.BoxGeometry(0.05, y, 0.05).translate(railX, y / 2, z));
  }
  add(group, THREE, rail, surfaceMaterial(ctx, 0xd7d7d2, 'painted'));

  // The carriage on the rail, the seat, back and arms across from it.
  const seatX = railX + 0.08 + (w - 0.2) / 2;
  const seatW = Math.min(0.48, w - 0.2);
  const seatZ = -d / 2 + 0.3;
  const seatY = 0.55;
  const body: Geometry[] = [
    board(THREE, 0.12, 0.5, 0.26, railX + 0.06, y0 + 0.2, seatZ),
    // Footplate.
    board(THREE, seatW * 0.8, 0.03, 0.3, seatX + 0.04, 0.1, seatZ),
    board(THREE, 0.04, seatY - 0.1, 0.06, railX + 0.14, (seatY + 0.1) / 2, seatZ),
  ];
  add(group, THREE, body, surfaceMaterial(ctx, 0x8d8d88, 'plastic'));
  const upholstery: Geometry[] = [
    softBox(THREE, seatW, 0.09, 0.42, EDGE.upholstery, { puff: 0.3 }).translate(seatX, seatY, seatZ),
    // The back, against the carriage side.
    softBox(THREE, 0.09, 0.55, 0.42, EDGE.upholstery, { puff: 0.3 }).translate(railX + 0.17, seatY + 0.32, seatZ),
  ];
  for (const sz of [-1, 1]) upholstery.push(softBox(THREE, seatW * 0.8, 0.05, 0.06, EDGE.cushion).translate(seatX - 0.02, seatY + 0.24, seatZ + sz * 0.22));
  add(group, THREE, upholstery, surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true }));
  // The control on the right arm, and a call button at the top of the rail.
  add(group, THREE, [
    new THREE.BoxGeometry(0.05, 0.03, 0.04).translate(seatX + seatW / 2 - 0.08, seatY + 0.28, seatZ + 0.22),
    new THREE.BoxGeometry(0.06, 0.09, 0.03).translate(railX + 0.06, y1 - 0.25, z1 - 0.08),
  ], material(THREE, 0x37474f, ctx.hasCollision, ctx.opacity, { roughness: 0.4 }));
  return group;
}
