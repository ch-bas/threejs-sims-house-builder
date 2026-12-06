import { CAT_TREE_PERCH, PET_BED_CUSHION } from '../../lib/pet-life';
import { type BuilderContext, EDGE, lightenHex, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/*
 * The pet's things (#1123): a bed, two bowls on a mat, a cat tree and a pet
 * flap. Every part is placed in the item's frame (front +z, back at -z,
 * floor at y = 0) and stays inside the catalogue box; parts that share a
 * material are merged. The pet settles at the heights lib/pet-life reads.
 */

type Three = BuilderContext['THREE'];
type Geometry = ThreeNS.BufferGeometry;

function add(group: ThreeNS.Group, THREE: Three, parts: readonly Geometry[], mat: ThreeNS.Material): void {
  if (parts.length > 0) group.add(mesh(THREE, mergeParts(THREE, parts), mat));
}

/** A round, tapered dish standing on the floor at (x, z). */
function dish(THREE: Three, radius: number, height: number, x: number, z: number): Geometry {
  return new THREE.CylinderGeometry(radius, radius * 0.8, height, 20).translate(x, height / 2, z);
}

/** A pet bed: a padded base, bolsters round three sides and a lower lip at the open front (+z), and a cushion. */
export function buildPetBed(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const bolster = Math.min(0.1, w * 0.16, d * 0.2);
  const base = h * 0.3;
  const frame: Geometry[] = [
    softBox(THREE, w, base, d, EDGE.upholstery * 0.5).translate(0, base / 2, 0),
    // Back and sides, full height; the front lip lower, to step over.
    softBox(THREE, w, h - base, bolster, EDGE.cushion, { puff: 0.4 }).translate(0, base + (h - base) / 2, -d / 2 + bolster / 2),
    softBox(THREE, w - bolster * 2 + 0.02, (h - base) * 0.45, bolster, EDGE.cushion, { puff: 0.4 }).translate(0, base + ((h - base) * 0.45) / 2, d / 2 - bolster / 2),
  ];
  for (const sx of [-1, 1]) {
    frame.push(softBox(THREE, bolster, h - base, d - bolster, EDGE.cushion, { puff: 0.4 }).translate(sx * (w / 2 - bolster / 2), base + (h - base) / 2, bolster / 2));
  }
  add(group, THREE, frame, surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true }));
  const cushionTop = h * PET_BED_CUSHION;
  add(group, THREE, [softBox(THREE, w - bolster * 2, cushionTop - base, d - bolster * 2, EDGE.cushion, { puff: 0.5 }).translate(0, base + (cushionTop - base) / 2, 0)],
    surfaceMaterial(ctx, lightenHex(item.color, 0.45), 'fabric', { detailed: true }));
  return group;
}

/** Two bowls on a mat: food on the left, water on the right. The colour is the bowls'. */
export function buildPetBowl(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const mat = 0.008;
  add(group, THREE, [softBox(THREE, w, mat, d, 0.004).translate(0, mat / 2, 0)], surfaceMaterial(ctx, 0x546e7a, 'plastic'));
  const radius = Math.min(d / 2 - 0.015, w / 4 - 0.02);
  const bowlH = h - mat;
  const centres = [-w / 4, w / 4];
  add(group, THREE, centres.map((x) => dish(THREE, radius, bowlH, x, 0).translate(0, mat, 0)), surfaceMaterial(ctx, baseColor, 'ceramic'));
  // What is in them, just under the rims.
  const fill = (x: number) => new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, 0.004, 20).translate(x, mat + bowlH - 0.012, 0);
  add(group, THREE, [fill(centres[0]!)], surfaceMaterial(ctx, 0x7b4a2a, 'fabric'));
  add(group, THREE, [fill(centres[1]!)], surfaceMaterial(ctx, 0x5fa8d3, 'ceramic'));
  return group;
}

/**
 * A cat tree: a carpeted base, a sisal post, a platform half way up and a
 * padded perch on top at `CAT_TREE_PERCH` of the height, where the pet naps.
 */
export function buildCatTree(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const board = 0.04;
  const perch = h * CAT_TREE_PERCH;
  const post = Math.min(0.06, w * 0.1);
  const middle = h * 0.45;
  const platformW = Math.min(w, d) * 0.62;
  const carpet: Geometry[] = [
    softBox(THREE, w, board, d, 0.01).translate(0, board / 2, 0),
    softBox(THREE, platformW, board, platformW, 0.01).translate(w / 2 - platformW / 2, middle, -d / 2 + platformW / 2),
    softBox(THREE, platformW * 1.1, board, platformW * 1.1, 0.01).translate(0, perch - board / 2, 0),
  ];
  add(group, THREE, carpet, surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true }));
  // The posts: one up the middle to the perch, one under the side platform.
  const sisal: Geometry[] = [
    new THREE.CylinderGeometry(post, post, perch - board * 2, 14).translate(0, board + (perch - board * 2) / 2, 0),
    new THREE.CylinderGeometry(post * 0.8, post * 0.8, middle - board * 1.5, 12).translate(w / 2 - platformW / 2, board + (middle - board * 1.5) / 2, -d / 2 + platformW / 2),
  ];
  add(group, THREE, sisal, surfaceMaterial(ctx, 0xd7c49e, 'fabric'));
  // A low rim round the perch, open at the front.
  const rim = Math.min(0.08, h - perch);
  const rimW = platformW * 1.1;
  const rimParts: Geometry[] = [softBox(THREE, rimW, rim, 0.05, EDGE.cushion * 0.5, { puff: 0.4 }).translate(0, perch + rim / 2, -rimW / 2 + 0.025)];
  for (const sx of [-1, 1]) rimParts.push(softBox(THREE, 0.05, rim, rimW - 0.05, EDGE.cushion * 0.5, { puff: 0.4 }).translate(sx * (rimW / 2 - 0.025), perch + rim / 2, 0.025));
  add(group, THREE, rimParts, surfaceMaterial(ctx, lightenHex(item.color, -0.15), 'fabric'));
  return group;
}

/**
 * A pet flap in a wall: a frame against the wall and the flap hung in it. In EXPLORE the pet goes out through one set in an outside
 * wall of the ground storey (lib/pet-life `petFlapDoors`).
 */
export function buildPetFlap(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const bar = Math.min(0.04, w * 0.12);
  const frame: Geometry[] = [
    softBox(THREE, w, bar, d, 0.004).translate(0, h - bar / 2, 0),
    softBox(THREE, w, bar, d, 0.004).translate(0, bar / 2, 0),
    softBox(THREE, bar, h - bar * 2, d, 0.004).translate(-w / 2 + bar / 2, h / 2, 0),
    softBox(THREE, bar, h - bar * 2, d, 0.004).translate(w / 2 - bar / 2, h / 2, 0),
  ];
  add(group, THREE, frame, surfaceMaterial(ctx, baseColor, 'plastic'));
  // The flap: a smoky panel inside the frame.
  add(group, THREE, [new THREE.BoxGeometry(w - bar * 2, h - bar * 2, 0.008).translate(0, h / 2, 0)], surfaceMaterial(ctx, 0x455a64, 'plastic'));
  return group;
}
