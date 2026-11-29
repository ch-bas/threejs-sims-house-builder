import { type BuilderContext, EDGE, lightenHex, material, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/*
 * Catalogue II (#1032): beds, bedroom pieces and storage. Every builder works
 * in the item's frame: centred on x and z, standing on y = 0, the front at +z
 * (a bed's head at -z). Parts that share a material are merged (#755).
 */

type Three = BuilderContext['THREE'];
type Geometry = ThreeNS.BufferGeometry;

/** A chamfered board centred at (x, y, z). */
function board(THREE: Three, w: number, h: number, d: number, x: number, y: number, z: number, radius: number = EDGE.wood): Geometry {
  return softBox(THREE, w, h, d, radius).translate(x, y, z);
}

/** An upright rod from `y0` to `y1` at (x, z). */
function rod(THREE: Three, radius: number, x: number, y0: number, y1: number, z: number, segments = 8): Geometry {
  return new THREE.CylinderGeometry(radius, radius, y1 - y0, segments).translate(x, (y0 + y1) / 2, z);
}

/** A rod lying along z, centred at (x, y, z). */
function rodAlongZ(THREE: Three, radius: number, length: number, x: number, y: number, z: number, segments = 8): Geometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(Math.PI / 2).translate(x, y, z);
}

function knob(THREE: Three, radius: number, x: number, y: number, z: number): Geometry {
  return new THREE.SphereGeometry(radius, 8, 6).translate(x, y, z);
}

/** One merged mesh, or nothing for an empty part list. */
function addMerged(group: ThreeNS.Group, THREE: Three, parts: readonly Geometry[], mat: ThreeNS.Material): ThreeNS.Mesh | null {
  if (parts.length === 0) return null;
  const merged = mesh(THREE, mergeParts(THREE, parts), mat);
  group.add(merged);
  return merged;
}

/** Brass knobs and pulls. */
function brass(ctx: BuilderContext): ThreeNS.MeshStandardMaterial {
  return surfaceMaterial(ctx, 0xc9a55a, 'brushedMetal');
}

/** The dark line round drawer and door fronts: a panel just behind them, like the kitchen units'. */
function shadowLine(ctx: BuilderContext): ThreeNS.MeshStandardMaterial {
  return surfaceMaterial(ctx, 0x2b2b2b, 'painted');
}

const FRONT_THICKNESS = 0.018;
const FRONT_GAP = 0.005;

interface FrontCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Fronts standing proud of a face at `faceZ`, each inset by the gap, with the dark panel behind them. */
function fronts(THREE: Three, cells: readonly FrontCell[], faceZ: number): { fronts: Geometry[]; trim: Geometry[]; frontZ: number } {
  const frontZ = faceZ + 0.002 + FRONT_THICKNESS / 2;
  const trim: Geometry[] = [];
  const out: Geometry[] = [];
  for (const cell of cells) {
    trim.push(new THREE.BoxGeometry(cell.w, cell.h, 0.002).translate(cell.x, cell.y, faceZ + 0.001));
    out.push(board(THREE, cell.w - FRONT_GAP, cell.h - FRONT_GAP, FRONT_THICKNESS, cell.x, cell.y, frontZ));
  }
  return { fronts: out, trim, frontZ: frontZ + FRONT_THICKNESS / 2 };
}

/** `count` equal rows between y0 and y1, `w` wide at x. */
function rows(count: number, x: number, w: number, y0: number, y1: number): FrontCell[] {
  const pitch = (y1 - y0) / count;
  return Array.from({ length: count }, (_, i) => ({ x, w, h: pitch, y: y0 + pitch * (i + 0.5) }));
}

/** A made-up mattress with a duvet over its foot end and a pillow at the head, for a bed whose deck top is `deckY`. */
function beddingParts(
  THREE: Three,
  width: number,
  length: number,
  deckY: number,
  mattressH: number,
  centreZ: number
): { linen: Geometry[]; duvet: Geometry[]; turnDown: Geometry[] } {
  const topY = deckY + mattressH;
  const head = centreZ - length / 2;
  const duvetLength = length * 0.7;
  const duvetZ = centreZ + length / 2 - duvetLength / 2;
  return {
    linen: [
      board(THREE, width, mattressH, length, 0, deckY + mattressH / 2, centreZ, EDGE.upholstery),
      softBox(THREE, width * 0.7, 0.1, 0.34, EDGE.cushion, { puff: 0.35 }).translate(0, topY + 0.04, head + 0.24),
    ],
    duvet: [board(THREE, width + 0.02, 0.07, duvetLength, 0, topY - 0.015, duvetZ, EDGE.upholstery)],
    turnDown: [board(THREE, width + 0.03, 0.075, 0.16, 0, topY - 0.012, duvetZ - duvetLength / 2 + 0.08, EDGE.upholstery)],
  };
}

function addBedding(ctx: BuilderContext, group: ThreeNS.Group, decks: ReadonlyArray<Parameters<typeof beddingParts>>): void {
  const { THREE, item, baseColor } = ctx;
  const linen: Geometry[] = [];
  const duvet: Geometry[] = [];
  const turnDown: Geometry[] = [];
  for (const deck of decks) {
    const parts = beddingParts(...deck);
    linen.push(...parts.linen);
    duvet.push(...parts.duvet);
    turnDown.push(...parts.turnDown);
  }
  addMerged(group, THREE, linen, surfaceMaterial(ctx, 0xf7f5f0, 'fabric', { detailed: true }));
  addMerged(group, THREE, duvet, surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true }));
  addMerged(group, THREE, turnDown, surfaceMaterial(ctx, lightenHex(item.color, 0.45), 'fabric', { detailed: true }));
}

/** The single bed's mattress top, as a share of its height (lib/seat-surface). */
const SINGLE_BED_MATTRESS_TOP = 0.59;

export function buildSingleBed(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const legTop = h * 0.17;
  const deckTop = h * 0.37;
  const wood: Geometry[] = [
    // Headboard at the head end (-z). No footboard: a walker sits on the
    // foot end (lib/npc-seats), its shins hanging where one would stand.
    board(THREE, w, h, 0.05, 0, h / 2, -d / 2 + 0.025),
    // Side rails and the slatted deck under the mattress, stopping short of
    // the foot so the sitter's heels clear it.
    board(THREE, w, deckTop - legTop, d - 0.12, 0, (legTop + deckTop) / 2, -0.035),
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) wood.push(board(THREE, 0.06, legTop, 0.06, sx * (w / 2 - 0.05), legTop / 2, sz * (d / 2 - 0.13)));
  }
  addMerged(group, THREE, wood, surfaceMaterial(ctx, 0xc49a6c, 'woodOiled', { detailed: true }));
  addBedding(ctx, group, [[THREE, w - 0.06, d - 0.12, deckTop, h * SINGLE_BED_MATTRESS_TOP - deckTop, -0.02]]);
  return group;
}

/** The lower bunk's mattress top, as a share of the bunk bed's height. */
const BUNK_LOWER_MATTRESS_TOP = 0.27;

export function buildBunkBed(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const post = 0.07;
  const px = w / 2 - post / 2;
  const pz = d / 2 - post / 2;
  const lowerDeck = h * 0.17;
  const upperDeck = h * 0.66;
  const deckH = 0.07;
  const mattressH = h * BUNK_LOWER_MATTRESS_TOP - lowerDeck;
  const wood: Geometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) wood.push(board(THREE, post, h, post, sx * px, h / 2, sz * pz));
  }
  for (const deck of [lowerDeck, upperDeck]) {
    // Deck and its rails, between the posts.
    wood.push(board(THREE, w - 0.02, deckH, d - 0.02, 0, deck - deckH / 2, 0));
    // Head and foot boards rise above each mattress.
    for (const sz of [-1, 1]) wood.push(board(THREE, w - post * 2, 0.22, 0.03, 0, deck + mattressH + 0.06, sz * pz));
  }
  // The top bunk's guard rails: the far side full length, the near side
  // open at the foot where the ladder comes up.
  const railY = upperDeck + mattressH + 0.25;
  const ladderZ0 = d / 2 - post - 0.42;
  wood.push(board(THREE, 0.035, 0.06, d - post * 2, -px, railY, 0));
  wood.push(board(THREE, 0.035, 0.06, ladderZ0 - (-d / 2 + post), px, railY, (ladderZ0 - d / 2 + post) / 2));
  wood.push(board(THREE, 0.035, 0.06, d - post * 2, -px, upperDeck + mattressH + 0.05, 0));
  // Ladder on the near side, at the foot.
  const ladderX = w / 2 - 0.025;
  const ladder: Geometry[] = [];
  for (const z of [ladderZ0 + 0.02, d / 2 - post - 0.02]) ladder.push(board(THREE, 0.04, upperDeck + 0.2, 0.04, ladderX, (upperDeck + 0.2) / 2, z));
  const rungs = 4;
  for (let i = 1; i <= rungs; i += 1) {
    ladder.push(board(THREE, 0.04, 0.03, d / 2 - post - ladderZ0 - 0.04, ladderX, (upperDeck / (rungs + 1)) * i + 0.02, (ladderZ0 + d / 2 - post) / 2));
  }
  addMerged(group, THREE, [...wood, ...ladder], surfaceMaterial(ctx, 0xd2b48c, 'woodOiled', { detailed: true }));
  const length = d - post * 2 - 0.02;
  addBedding(ctx, group, [
    [THREE, w - post * 2 - 0.02, length, lowerDeck, mattressH, 0],
    [THREE, w - post * 2 - 0.02, length, upperDeck, mattressH, 0],
  ]);
  return group;
}

export function buildCot(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const post = 0.05;
  const px = w / 2 - post / 2;
  const pz = d / 2 - post / 2;
  const baseY = h * 0.36;
  const lowRail = h * 0.3;
  const rail = 0.04;
  const frame: Geometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) frame.push(board(THREE, post, h, post, sx * px, h / 2, sz * pz));
  }
  // Top and bottom rails all round, bars between them.
  for (const y of [lowRail, h - rail / 2]) {
    for (const sx of [-1, 1]) frame.push(board(THREE, 0.035, rail, d - post * 2, sx * px, y, 0));
    for (const sz of [-1, 1]) frame.push(board(THREE, w - post * 2, rail, 0.035, 0, y, sz * pz));
  }
  const barTop = h - rail;
  const barBottom = lowRail + rail / 2;
  const pitch = 0.075;
  const along = (span: number): number[] => {
    const count = Math.max(1, Math.floor(span / pitch));
    return Array.from({ length: count }, (_, i) => -span / 2 + (span / count) * (i + 0.5));
  };
  for (const z of along(d - post * 2)) for (const sx of [-1, 1]) frame.push(rod(THREE, 0.011, sx * px, barBottom, barTop, z, 6));
  for (const x of along(w - post * 2)) for (const sz of [-1, 1]) frame.push(rod(THREE, 0.011, x, barBottom, barTop, sz * pz, 6));
  // The base the mattress lies on.
  frame.push(board(THREE, w - post * 2, 0.03, d - post * 2, 0, baseY - 0.015, 0));
  addMerged(group, THREE, frame, surfaceMaterial(ctx, ctx.baseColor, 'painted'));

  const mattressH = 0.1;
  const inner = { w: w - post * 2 - 0.01, d: d - post * 2 - 0.01 };
  addMerged(group, THREE, [
    board(THREE, inner.w, mattressH, inner.d, 0, baseY + mattressH / 2, 0, EDGE.upholstery),
    softBox(THREE, inner.w * 0.55, 0.06, 0.2, EDGE.cushion, { puff: 0.35 }).translate(0, baseY + mattressH + 0.025, -inner.d / 2 + 0.14),
  ], surfaceMaterial(ctx, 0xf7f5f0, 'fabric', { detailed: true }));
  // A folded blanket and a little bear.
  addMerged(group, THREE, [board(THREE, inner.w * 0.9, 0.04, inner.d * 0.42, 0, baseY + mattressH + 0.015, inner.d * 0.22, EDGE.upholstery)],
    surfaceMaterial(ctx, 0xbcd6e6, 'fabric', { detailed: true }));
  const bearY = baseY + mattressH;
  const bearZ = -inner.d / 2 + 0.34;
  const bearX = inner.w * 0.22;
  addMerged(group, THREE, [
    new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1.1, 0.9).translate(bearX, bearY + 0.06, bearZ),
    new THREE.SphereGeometry(0.045, 10, 8).translate(bearX, bearY + 0.15, bearZ),
    knob(THREE, 0.018, bearX - 0.035, bearY + 0.19, bearZ),
    knob(THREE, 0.018, bearX + 0.035, bearY + 0.19, bearZ),
  ], material(THREE, 0xa47148, ctx.hasCollision, ctx.opacity, { roughness: 0.9 }));
  return group;
}

/** The day bed's mattress top, as a share of its height (lib/seat-surface). */
const DAY_BED_MATTRESS_TOP = 0.575;

export function buildDayBed(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const legTop = h * 0.14;
  const deckTop = h * 0.36;
  const back = 0.07;
  const arm = 0.07;
  const frame: Geometry[] = [
    board(THREE, w, deckTop - legTop, d, 0, (legTop + deckTop) / 2, 0),
    // Back along the wall side, arms at both ends.
    board(THREE, w, h - legTop, back, 0, (h + legTop) / 2, -d / 2 + back / 2),
    board(THREE, arm, h * 0.8 - legTop, d - back, -w / 2 + arm / 2, (h * 0.8 + legTop) / 2, back / 2),
    board(THREE, arm, h * 0.8 - legTop, d - back, w / 2 - arm / 2, (h * 0.8 + legTop) / 2, back / 2),
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) frame.push(board(THREE, 0.05, legTop, 0.05, sx * (w / 2 - 0.04), legTop / 2, sz * (d / 2 - 0.04)));
  }
  addMerged(group, THREE, frame, surfaceMaterial(ctx, 0x5d4037, 'woodOiled', { detailed: true }));
  const mattressH = h * DAY_BED_MATTRESS_TOP - deckTop;
  const innerW = w - arm * 2 - 0.01;
  const innerD = d - back - 0.01;
  addMerged(group, THREE, [board(THREE, innerW, mattressH, innerD, 0, deckTop + mattressH / 2, back / 2, EDGE.upholstery)],
    surfaceMaterial(ctx, baseColor, 'fabric', { detailed: true }));
  // Cushions against the back, a bolster at each end.
  const top = deckTop + mattressH;
  const cushions: Geometry[] = [];
  const cushionW = innerW * 0.26;
  for (const x of [-cushionW * 1.02, 0, cushionW * 1.02]) {
    cushions.push(softBox(THREE, cushionW, 0.32, 0.14, EDGE.cushion, { puff: 0.4 }).rotateX(-0.18).translate(x, top + 0.16, -d / 2 + back + 0.09));
  }
  addMerged(group, THREE, cushions, surfaceMaterial(ctx, lightenHex(item.color, 0.3), 'fabric', { detailed: true }));
  // Short bolsters in the back corners, against the arms: the end seats'
  // hips (lib/npc-seats, near the front edge) stay clear of them.
  const bolsters: Geometry[] = [];
  const bolsterLength = innerD * 0.4;
  for (const sx of [-1, 1]) {
    bolsters.push(new THREE.CylinderGeometry(0.085, 0.085, bolsterLength, 14).rotateX(Math.PI / 2)
      .translate(sx * (innerW / 2 - 0.09), top + 0.085, -d / 2 + back + bolsterLength / 2 + 0.01));
  }
  addMerged(group, THREE, bolsters, surfaceMaterial(ctx, lightenHex(item.color, -0.2), 'fabric'));
  return group;
}

export function buildVanityTable(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const topY = Math.min(0.77, h * 0.53);
  const topT = 0.03;
  const apron = 0.12;
  const legY = topY - topT - apron;
  const body: Geometry[] = [
    board(THREE, w, topT, d, 0, topY - topT / 2, 0),
    board(THREE, w - 0.04, apron, d - 0.04, 0, topY - topT - apron / 2, 0),
  ];
  // Tapered legs.
  const legs: Geometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      legs.push(new THREE.CylinderGeometry(0.022, 0.014, legY, 8).translate(sx * (w / 2 - 0.05), legY / 2, sz * (d / 2 - 0.05)));
    }
  }
  // Two small drawers either side of the mirror.
  const podW = w * 0.17;
  const podH = 0.12;
  const podD = d * 0.6;
  const podZ = -d / 2 + podD / 2 + 0.02;
  for (const sx of [-1, 1]) body.push(board(THREE, podW, podH, podD, sx * (w / 2 - podW / 2 - 0.03), topY + podH / 2, podZ));
  // The mirror on its two uprights.
  const mirrorW = w * 0.5;
  const mirrorTop = h - 0.01;
  const mirrorBottom = topY + 0.1;
  const mirrorZ = -d / 2 + 0.06;
  for (const sx of [-1, 1]) body.push(board(THREE, 0.03, mirrorTop - topY - 0.08, 0.03, sx * (mirrorW / 2 + 0.015), (topY + mirrorTop - 0.08) / 2, mirrorZ));
  body.push(board(THREE, mirrorW, mirrorTop - mirrorBottom, 0.025, 0, (mirrorTop + mirrorBottom) / 2, mirrorZ));
  const drawerFace = fronts(THREE, [{ x: 0, y: topY - topT - apron / 2, w: w * 0.5, h: apron - 0.02 }], d / 2 - 0.02);
  for (const sx of [-1, 1]) {
    const pod = fronts(THREE, [{ x: sx * (w / 2 - podW / 2 - 0.03), y: topY + podH / 2, w: podW - 0.02, h: podH - 0.02 }], podZ + podD / 2);
    drawerFace.fronts.push(...pod.fronts);
    drawerFace.trim.push(...pod.trim);
  }
  addMerged(group, THREE, [...body, ...drawerFace.fronts], surfaceMaterial(ctx, baseColor, 'painted'));
  addMerged(group, THREE, legs, surfaceMaterial(ctx, baseColor, 'painted'));
  addMerged(group, THREE, drawerFace.trim, shadowLine(ctx));
  addMerged(group, THREE, [
    knob(THREE, 0.014, 0, topY - topT - apron / 2, drawerFace.frontZ + 0.008),
    knob(THREE, 0.011, -(w / 2 - podW / 2 - 0.03), topY + podH / 2, podZ + podD / 2 + 0.03),
    knob(THREE, 0.011, w / 2 - podW / 2 - 0.03, topY + podH / 2, podZ + podD / 2 + 0.03),
  ], brass(ctx));
  const glass = mesh(
    THREE,
    board(THREE, mirrorW - 0.05, mirrorTop - mirrorBottom - 0.05, 0.006, 0, (mirrorTop + mirrorBottom) / 2, mirrorZ + 0.015),
    // A pale, glossy dielectric: a bare metal mirror only reflects the dim room and reads as a dark screen.
    material(THREE, 0xc9dde4, ctx.hasCollision, ctx.opacity, { roughness: 0.08, metalness: 0 })
  );
  group.add(glass);
  // A scent bottle and a little dish on the top.
  addMerged(group, THREE, [
    rod(THREE, 0.025, w * 0.12, topY, topY + 0.09, 0.02, 10),
    new THREE.SphereGeometry(0.018, 8, 6).translate(w * 0.12, topY + 0.105, 0.02),
    new THREE.CylinderGeometry(0.06, 0.045, 0.025, 14).translate(-w * 0.14, topY + 0.0125, 0.06),
  ], material(THREE, 0xe8b4c8, ctx.hasCollision, ctx.opacity, { roughness: 0.2 }));
  return group;
}

export function buildChestOfDrawers(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const plinth = 0.06;
  const topT = 0.03;
  const carcassD = d - 0.04;
  const faceZ = -0.02 + carcassD / 2;
  const front = fronts(THREE, rows(4, 0, w - 0.06, plinth + 0.01, h - topT - 0.01), faceZ);
  addMerged(group, THREE, [
    board(THREE, w - 0.02, h - topT - plinth, carcassD, 0, (h - topT + plinth) / 2, -0.02),
    board(THREE, w, topT, d - 0.01, 0, h - topT / 2, -0.005),
    ...front.fronts,
  ], surfaceMaterial(ctx, baseColor, 'woodLacquered', { detailed: true }));
  addMerged(group, THREE, [board(THREE, w - 0.06, plinth, carcassD - 0.04, 0, plinth / 2, -0.02), ...front.trim], shadowLine(ctx));
  const knobs: Geometry[] = [];
  for (const cell of rows(4, 0, w, plinth + 0.01, h - topT - 0.01)) {
    for (const sx of [-1, 1]) knobs.push(knob(THREE, 0.015, sx * w * 0.25, cell.y, front.frontZ + 0.008));
  }
  addMerged(group, THREE, knobs, brass(ctx));
  return group;
}

export function buildBlanketBox(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const foot = 0.04;
  const lid = 0.05;
  const bodyD = d - 0.03;
  const wood: Geometry[] = [
    board(THREE, w - 0.03, h - lid - foot, bodyD, 0, (h - lid + foot) / 2, 0),
    board(THREE, w, lid, d, 0, h - lid / 2, 0),
    // Two raised panels on the front.
    board(THREE, w * 0.4, (h - lid - foot) * 0.6, 0.012, -w * 0.22, (h - lid + foot) / 2, bodyD / 2 + 0.006),
    board(THREE, w * 0.4, (h - lid - foot) * 0.6, 0.012, w * 0.22, (h - lid + foot) / 2, bodyD / 2 + 0.006),
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) wood.push(board(THREE, 0.07, foot, 0.07, sx * (w / 2 - 0.06), foot / 2, sz * (bodyD / 2 - 0.05)));
  }
  addMerged(group, THREE, wood, surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true }));
  // Iron handles at the ends and a hasp at the front.
  const iron: Geometry[] = [board(THREE, 0.05, 0.07, 0.012, 0, h - lid - 0.03, bodyD / 2 + 0.006)];
  for (const sx of [-1, 1]) iron.push(board(THREE, 0.012, 0.03, 0.14, sx * (w / 2 - 0.009), h * 0.6, 0));
  addMerged(group, THREE, iron, surfaceMaterial(ctx, 0x3a3a3a, 'brushedMetal'));
  return group;
}

export function buildCoatStand(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, height: h } = item;
  const top = h - 0.05;
  const wood: Geometry[] = [
    new THREE.CylinderGeometry(0.018, 0.024, top - 0.04, 10).translate(0, (top + 0.04) / 2, 0),
    new THREE.SphereGeometry(0.035, 10, 8).translate(0, h - 0.035, 0),
  ];
  // Four feet, splayed on the diagonals.
  const footLength = Math.min(w, item.depth) * 0.62;
  for (let i = 0; i < 4; i += 1) {
    wood.push(new THREE.BoxGeometry(footLength, 0.035, 0.04).translate(footLength / 2, 0.0175, 0).rotateY(Math.PI / 4 + (i * Math.PI) / 2));
  }
  // Pegs, two rows, angled up and out.
  for (const [y, turn] of [[top - 0.04, 0], [top - 0.2, Math.PI / 4]] as const) {
    for (let i = 0; i < 4; i += 1) {
      wood.push(
        new THREE.CylinderGeometry(0.009, 0.009, 0.12, 6)
          .translate(0, 0.06, 0)
          .rotateZ(-0.9)
          .rotateY(turn + (i * Math.PI) / 2)
          .translate(0, y, 0)
      );
    }
  }
  addMerged(group, THREE, wood, surfaceMaterial(ctx, baseColor, 'woodOiled'));
  // A coat on one peg, a hat on another. The coat hangs flat against the
  // pole: a tapered four-sided body under rounded shoulders.
  const coatTop = top - 0.1;
  const coatLength = 0.8;
  const coatX = 0.1;
  addMerged(group, THREE, [
    new THREE.CylinderGeometry(0.1, 0.15, coatLength, 4).rotateY(Math.PI / 4).scale(0.75, 1, 0.45).translate(coatX, coatTop - 0.04 - coatLength / 2, 0),
    new THREE.SphereGeometry(0.075, 10, 6).scale(1.1, 0.55, 0.6).translate(coatX, coatTop - 0.04, 0),
  ], surfaceMaterial(ctx, 0x8e3b3b, 'fabric'));
  addMerged(group, THREE, [
    new THREE.CylinderGeometry(0.095, 0.095, 0.012, 14).translate(-0.12, top - 0.05, 0),
    new THREE.CylinderGeometry(0.06, 0.065, 0.08, 14).translate(-0.12, top - 0.005, 0),
  ], surfaceMaterial(ctx, 0x37474f, 'fabric'));
  return group;
}

export function buildShoeCabinet(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const leg = 0.08;
  const topT = 0.025;
  // The cabinet stops under a key bowl on its top.
  const bowlH = 0.035;
  const top = h - bowlH;
  const bodyD = d - 0.05;
  const bodyZ = -0.025;
  const faceZ = bodyZ + bodyD / 2;
  const tilt = 0.05;
  const flaps = rows(3, 0, w - 0.03, leg + 0.01, top - topT - 0.005);
  // The flaps tip out at the top, as a shoe cabinet's do.
  const flapParts: Geometry[] = [];
  const trim: Geometry[] = [];
  const handles: Geometry[] = [];
  for (const cell of flaps) {
    trim.push(new THREE.BoxGeometry(cell.w, cell.h, 0.002).translate(0, cell.y, faceZ + 0.001));
    flapParts.push(
      softBox(THREE, cell.w - FRONT_GAP, cell.h - FRONT_GAP, FRONT_THICKNESS, EDGE.wood)
        .translate(0, cell.h / 2, FRONT_THICKNESS / 2)
        .rotateX(tilt)
        .translate(0, cell.y - cell.h / 2, faceZ + 0.002)
    );
    const rise = cell.h * 0.82;
    handles.push(board(THREE, w * 0.35, 0.014, 0.014, 0, cell.y - cell.h / 2 + rise, faceZ + 0.002 + FRONT_THICKNESS + 0.007 + rise * Math.sin(tilt), 0.003));
  }
  addMerged(group, THREE, [
    board(THREE, w - 0.01, top - topT - leg, bodyD, 0, (top - topT + leg) / 2, bodyZ),
    board(THREE, w, topT, d - 0.02, 0, top - topT / 2, -0.01),
    ...flapParts,
  ], surfaceMaterial(ctx, baseColor, 'painted'));
  addMerged(group, THREE, trim, shadowLine(ctx));
  const metal: Geometry[] = [...handles];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) metal.push(rod(THREE, 0.013, sx * (w / 2 - 0.05), 0, leg, bodyZ + sz * (bodyD / 2 - 0.04), 8));
  }
  addMerged(group, THREE, metal, surfaceMaterial(ctx, 0x3c3c3c, 'brushedMetal'));
  addMerged(group, THREE, [new THREE.CylinderGeometry(0.075, 0.05, bowlH, 16).translate(w * 0.25, top + bowlH / 2, -0.01)],
    surfaceMaterial(ctx, 0x6f8f8a, 'ceramic'));
  return group;
}

export function buildSideboard(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const legH = h * 0.24;
  const carcassD = d - 0.05;
  const faceZ = carcassD / 2 - 0.025;
  const col = (w - 0.06) / 3;
  const y0 = legH + 0.02;
  const y1 = h - 0.02;
  const cells: FrontCell[] = [
    { x: -col, y: (y0 + y1) / 2, w: col, h: y1 - y0 },
    ...rows(2, 0, col, y0, y1),
    { x: col, y: (y0 + y1) / 2, w: col, h: y1 - y0 },
  ];
  const front = fronts(THREE, cells, faceZ);
  addMerged(group, THREE, [board(THREE, w, h - legH, carcassD, 0, (h + legH) / 2, -0.025), ...front.fronts],
    surfaceMaterial(ctx, baseColor, 'woodLacquered', { detailed: true }));
  addMerged(group, THREE, front.trim, shadowLine(ctx));
  // Splayed, tapered legs.
  const legs: Geometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      legs.push(
        new THREE.CylinderGeometry(0.022, 0.013, legH + 0.01, 8)
          .translate(0, (legH + 0.01) / 2, 0)
          .rotateZ(sx * 0.12)
          .rotateX(-sz * 0.1)
          .translate(sx * (w / 2 - 0.12), 0, sz * (carcassD / 2 - 0.08) - 0.025)
      );
    }
  }
  addMerged(group, THREE, legs, surfaceMaterial(ctx, 0x3e2a1e, 'woodOiled'));
  const pulls: Geometry[] = [
    board(THREE, 0.014, 0.16, 0.014, -col / 2 - 0.04, (y0 + y1) / 2, front.frontZ + 0.01, 0.003),
    board(THREE, 0.014, 0.16, 0.014, col / 2 + 0.04, (y0 + y1) / 2, front.frontZ + 0.01, 0.003),
  ];
  for (const cell of rows(2, 0, col, y0, y1)) pulls.push(board(THREE, col * 0.4, 0.014, 0.014, 0, cell.y + cell.h * 0.3, front.frontZ + 0.01, 0.003));
  addMerged(group, THREE, pulls, brass(ctx));
  return group;
}

export function buildDisplayCabinet(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const base = h * 0.4;
  const cornice = 0.05;
  const side = 0.03;
  const carcassD = d - 0.03;
  const faceZ = carcassD / 2 - 0.015;
  const glazedTop = h - cornice;
  const lower = fronts(THREE, [{ x: -w / 4 + side / 4, y: (0.06 + base) / 2, w: w / 2 - side / 2, h: base - 0.06 }, { x: w / 4 - side / 4, y: (0.06 + base) / 2, w: w / 2 - side / 2, h: base - 0.06 }], faceZ);
  const wood: Geometry[] = [
    // Lower cupboard, plinth and cornice.
    board(THREE, w - 0.01, base, carcassD, 0, base / 2, -0.015),
    board(THREE, w, cornice, d, 0, h - cornice / 2, 0),
    board(THREE, w, 0.03, d - 0.01, 0, base + 0.015, -0.005),
    // The glazed case's sides and back.
    board(THREE, side, glazedTop - base, carcassD, -w / 2 + side / 2 + 0.005, (glazedTop + base) / 2, -0.015),
    board(THREE, side, glazedTop - base, carcassD, w / 2 - side / 2 - 0.005, (glazedTop + base) / 2, -0.015),
    ...lower.fronts,
  ];
  // Two glazed doors: a frame each round its pane.
  const doorW = (w - side * 2) / 2;
  const doorH = glazedTop - base - 0.04;
  const doorY = (glazedTop + base + 0.03) / 2;
  const doorZ = faceZ + 0.01;
  const stile = 0.035;
  const panes: Geometry[] = [];
  for (const sx of [-1, 1]) {
    const x = sx * doorW / 2;
    wood.push(board(THREE, doorW - 0.005, stile, 0.02, x, doorY + doorH / 2 - stile / 2, doorZ));
    wood.push(board(THREE, doorW - 0.005, stile, 0.02, x, doorY - doorH / 2 + stile / 2, doorZ));
    wood.push(board(THREE, stile, doorH, 0.02, x - sx * (doorW / 2 - stile / 2 - 0.0025), doorY, doorZ));
    wood.push(board(THREE, stile, doorH, 0.02, x + sx * (doorW / 2 - stile / 2 - 0.0025), doorY, doorZ));
    panes.push(new THREE.BoxGeometry(doorW - stile * 2, doorH - stile * 2, 0.004).translate(x, doorY, doorZ));
  }
  addMerged(group, THREE, wood, surfaceMaterial(ctx, baseColor, 'woodLacquered', { detailed: true }));
  addMerged(group, THREE, lower.trim, shadowLine(ctx));
  // A pale lining inside the case, so its contents show through the glass, and glass shelves.
  const insideD = carcassD - 0.04;
  addMerged(group, THREE, [board(THREE, w - side * 2 - 0.01, glazedTop - base - 0.03, 0.01, 0, (glazedTop + base + 0.03) / 2, -d / 2 + 0.02)],
    surfaceMaterial(ctx, 0xefe6d8, 'painted'));
  const shelfYs = [base + 0.03 + (glazedTop - base) / 3, base + 0.03 + ((glazedTop - base) * 2) / 3];
  const china: Geometry[] = [];
  const shelfTops = [base + 0.03, ...shelfYs.map((y) => y + 0.006)];
  for (const [i, y] of shelfTops.entries()) {
    // Plates on edge against the back, cups in front.
    for (const x of [-0.22, 0, 0.22].map((f) => f * w * (i === 1 ? 0.9 : 1))) {
      china.push(new THREE.CylinderGeometry(0.1, 0.1, 0.015, 16).rotateX(Math.PI / 2).rotateX(-0.12).translate(x, y + 0.1, -d / 2 + 0.06));
    }
    for (const x of [-0.12, 0.12]) china.push(new THREE.CylinderGeometry(0.035, 0.028, 0.07, 12).translate(x * w * 1.6, y + 0.035, insideD * 0.15));
  }
  addMerged(group, THREE, china, surfaceMaterial(ctx, 0xf5f7fa, 'ceramic'));
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8f0, roughness: 0.05, metalness: 0, transparent: true, opacity: hasCollision ? 0.7 : opacity * 0.25 });
  const glassParts = [...panes];
  for (const y of shelfYs) glassParts.push(new THREE.BoxGeometry(w - side * 2 - 0.02, 0.012, insideD).translate(0, y, -0.015));
  const glass = addMerged(group, THREE, glassParts, glassMat);
  if (glass) glass.castShadow = false;
  addMerged(group, THREE, [
    knob(THREE, 0.011, -0.04, (0.06 + base) / 2 + 0.05, lower.frontZ + 0.006),
    knob(THREE, 0.011, 0.04, (0.06 + base) / 2 + 0.05, lower.frontZ + 0.006),
    knob(THREE, 0.01, -0.045, doorY, doorZ + 0.014),
    knob(THREE, 0.01, 0.045, doorY, doorZ + 0.014),
  ], brass(ctx));
  return group;
}

export function buildFilingCabinet(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const carcassD = d - 0.03;
  const faceZ = carcassD / 2 - 0.015;
  const cells = rows(4, 0, w - 0.03, 0.04, h - 0.02);
  const front = fronts(THREE, cells, faceZ);
  addMerged(group, THREE, [board(THREE, w, h, carcassD, 0, h / 2, -0.015), ...front.fronts], surfaceMaterial(ctx, baseColor, 'painted'));
  addMerged(group, THREE, front.trim, shadowLine(ctx));
  const metal: Geometry[] = [];
  const labels: Geometry[] = [];
  for (const cell of cells) {
    metal.push(board(THREE, w * 0.36, 0.018, 0.016, 0, cell.y - cell.h * 0.08, front.frontZ + 0.008, 0.004));
    metal.push(board(THREE, w * 0.24, 0.05, 0.004, 0, cell.y + cell.h * 0.22, front.frontZ + 0.002, 0.001));
    labels.push(new THREE.BoxGeometry(w * 0.2, 0.034, 0.002).translate(0, cell.y + cell.h * 0.22, front.frontZ + 0.005));
  }
  addMerged(group, THREE, metal, surfaceMaterial(ctx, 0xb0bec5, 'brushedMetal'));
  addMerged(group, THREE, labels, surfaceMaterial(ctx, 0xfaf7ee, 'painted'));
  return group;
}

export function buildCubeShelving(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const cols = Math.max(1, Math.round(w / 0.37));
  const levels = Math.max(1, Math.round(h / 0.37));
  const outer = 0.035;
  const inner = 0.015;
  const cellW = (w - outer * 2 - inner * (cols - 1)) / cols;
  const cellH = (h - outer * 2 - inner * (levels - 1)) / levels;
  const boards: Geometry[] = [
    board(THREE, w, outer, d, 0, outer / 2, 0),
    board(THREE, w, outer, d, 0, h - outer / 2, 0),
    board(THREE, outer, h - outer * 2, d, -w / 2 + outer / 2, h / 2, 0),
    board(THREE, outer, h - outer * 2, d, w / 2 - outer / 2, h / 2, 0),
  ];
  const cellX = (c: number) => -w / 2 + outer + cellW / 2 + c * (cellW + inner);
  const cellY = (r: number) => outer + cellH / 2 + r * (cellH + inner);
  for (let c = 1; c < cols; c += 1) boards.push(board(THREE, inner, h - outer * 2, d, cellX(c) - cellW / 2 - inner / 2, h / 2, 0));
  for (let r = 1; r < levels; r += 1) boards.push(board(THREE, w - outer * 2, inner, d, 0, cellY(r) - cellH / 2 - inner / 2, 0));
  addMerged(group, THREE, boards, surfaceMaterial(ctx, baseColor, 'painted'));
  // A back panel set in, so the cubes read as boxes against any wall.
  addMerged(group, THREE, [new THREE.BoxGeometry(w - outer * 2, h - outer * 2, 0.006).translate(0, h / 2, -d / 2 + 0.004)],
    surfaceMaterial(ctx, lightenHex(item.color, -0.12), 'painted'));
  // Fabric boxes in some cubes, books in another.
  const BOX_COLOURS = [0x8fa9b8, 0xd8c3a5, 0x9bbf9b, 0xc98f7a];
  const filled: ReadonlyArray<readonly [number, number]> = [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 0]];
  for (const [i, [c, r]] of filled.entries()) {
    if (c >= cols || r >= levels) continue;
    if (i === filled.length - 1) {
      // Books.
      const books: Geometry[] = [];
      for (let b = 0; b < 6; b += 1) {
        const bh = cellH * (0.62 + ((b * 37) % 5) * 0.05);
        books.push(board(THREE, 0.035, bh, d * 0.7, cellX(c) - cellW / 2 + 0.03 + b * 0.04, cellY(r) - cellH / 2 + bh / 2, 0, 0.003));
      }
      addMerged(group, THREE, books, material(THREE, 0x6d4c41, hasCollision, opacity, { roughness: 0.8 }));
      continue;
    }
    const colour = BOX_COLOURS[i % BOX_COLOURS.length] ?? 0x8fa9b8;
    const bin = softBox(THREE, cellW - 0.01, cellH - 0.01, d - 0.03, 0.01).translate(cellX(c), cellY(r), 0);
    addMerged(group, THREE, [bin], surfaceMaterial(ctx, colour, 'fabric', { detailed: true }));
    // Its hand hole.
    addMerged(group, THREE, [board(THREE, cellW * 0.32, 0.03, 0.004, cellX(c), cellY(r) + cellH * 0.3, (d - 0.03) / 2 + 0.002, 0.001)], shadowLine(ctx));
  }
  return group;
}

export function buildLadderShelf(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const railT = 0.04;
  const railW = 0.035;
  // The rails lean from the floor at the front to the wall at the back.
  const zFoot = d / 2 - 0.03;
  const zTop = -d / 2 + 0.03;
  const run = zFoot - zTop;
  const rise = h - 0.01;
  const length = Math.hypot(run, rise);
  const lean = Math.atan2(run, rise);
  const railZ = (y: number) => zFoot - (run * y) / rise;
  const wood: Geometry[] = [];
  for (const sx of [-1, 1]) {
    wood.push(softBox(THREE, railW, length, railT, EDGE.wood).rotateX(-lean).translate(sx * (w / 2 - railW / 2), rise / 2 + 0.005, (zFoot + zTop) / 2));
  }
  const shelfYs = [0.28, 0.66, 1.04, 1.42].map((f) => (f / 1.8) * h);
  const back = -d / 2 + 0.01;
  for (const y of shelfYs) {
    const front = railZ(y) + 0.015;
    wood.push(board(THREE, w - railW * 2 + 0.01, 0.022, front - back, 0, y, (front + back) / 2));
  }
  addMerged(group, THREE, wood, surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true }));
  // Something on the shelves: a basket, books, a pot plant.
  const shelfTop = (i: number) => (shelfYs[i] ?? 0) + 0.011;
  const depthAt = (i: number) => railZ(shelfYs[i] ?? 0) - back;
  addMerged(group, THREE, [new THREE.CylinderGeometry(0.11, 0.09, 0.16, 12).translate(-w * 0.15, shelfTop(0) + 0.08, back + Math.min(0.13, depthAt(0) / 2))],
    material(THREE, 0xc8a26b, hasCollision, opacity, { roughness: 0.9 }));
  const books: Geometry[] = [];
  for (let b = 0; b < 5; b += 1) {
    const bh = 0.17 + ((b * 3) % 4) * 0.015;
    books.push(board(THREE, 0.03, bh, Math.min(0.16, depthAt(1) - 0.02), -w * 0.2 + b * 0.034, shelfTop(1) + bh / 2, back + Math.min(0.16, depthAt(1) - 0.02) / 2 + 0.005, 0.003));
  }
  addMerged(group, THREE, books, material(THREE, 0x4f6d7a, hasCollision, opacity, { roughness: 0.8 }));
  const potZ = back + depthAt(3) / 2;
  addMerged(group, THREE, [new THREE.CylinderGeometry(0.05, 0.04, 0.09, 12).translate(w * 0.12, shelfTop(3) + 0.045, potZ)], surfaceMaterial(ctx, 0xe07a5f, 'ceramic'));
  const leaves = new THREE.IcosahedronGeometry(0.06, 0).translate(w * 0.12, shelfTop(3) + 0.14, potZ);
  const plant = mesh(THREE, leaves, material(THREE, 0x4caf50, hasCollision, opacity, { roughness: 0.9, flatShading: true }));
  group.add(plant);
  return group;
}

export function buildWineRack(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const outer = 0.025;
  const inner = 0.012;
  const cols = Math.max(1, Math.round((w - outer * 2) / 0.14));
  const levels = Math.max(1, Math.round((h - outer * 2) / 0.14));
  const cellW = (w - outer * 2 - inner * (cols - 1)) / cols;
  const cellH = (h - outer * 2 - inner * (levels - 1)) / levels;
  const boards: Geometry[] = [
    board(THREE, w, outer, d, 0, outer / 2, 0),
    board(THREE, w, outer, d, 0, h - outer / 2, 0),
    board(THREE, outer, h - outer * 2, d, -w / 2 + outer / 2, h / 2, 0),
    board(THREE, outer, h - outer * 2, d, w / 2 - outer / 2, h / 2, 0),
  ];
  const cellX = (c: number) => -w / 2 + outer + cellW / 2 + c * (cellW + inner);
  const cellY = (r: number) => outer + cellH / 2 + r * (cellH + inner);
  for (let c = 1; c < cols; c += 1) boards.push(board(THREE, inner, h - outer * 2, d, cellX(c) - cellW / 2 - inner / 2, h / 2, 0));
  for (let r = 1; r < levels; r += 1) boards.push(board(THREE, w - outer * 2, inner, d, 0, cellY(r) - cellH / 2 - inner / 2, 0));
  addMerged(group, THREE, boards, surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true }));
  // Bottles lying base out, necks to the back; a few cells left empty.
  const radius = Math.min(cellW, cellH) * 0.36;
  const body = d * 0.66;
  const neck = d * 0.2;
  const green: Geometry[] = [];
  const red: Geometry[] = [];
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r < levels; r += 1) {
      const n = c * 7 + r * 3;
      if (n % 5 === 4) continue;
      const x = cellX(c);
      const y = cellY(r) - cellH / 2 + radius + 0.003;
      const front = d / 2 - 0.02;
      const parts = n % 3 === 0 ? red : green;
      parts.push(rodAlongZ(THREE, radius, body, x, y, front - body / 2, 12));
      parts.push(new THREE.CylinderGeometry(radius * 0.35, radius, 0.03, 12).rotateX(-Math.PI / 2).translate(x, y, front - body - 0.015));
      parts.push(rodAlongZ(THREE, radius * 0.35, neck, x, y, front - body - 0.03 - neck / 2, 8));
    }
  }
  addMerged(group, THREE, green, material(THREE, 0x1f4a2e, hasCollision, opacity, { roughness: 0.15 }));
  addMerged(group, THREE, red, material(THREE, 0x4a1420, hasCollision, opacity, { roughness: 0.15 }));
  return group;
}

export function buildToyBox(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  const wallH = h * 0.78;
  const t = 0.022;
  const foot = 0.03;
  addMerged(group, THREE, [
    board(THREE, w, wallH - foot, t, 0, (wallH + foot) / 2, d / 2 - t / 2),
    board(THREE, w, wallH - foot, t, 0, (wallH + foot) / 2, -d / 2 + t / 2),
    board(THREE, t, wallH - foot, d - t * 2, -w / 2 + t / 2, (wallH + foot) / 2, 0),
    board(THREE, t, wallH - foot, d - t * 2, w / 2 - t / 2, (wallH + foot) / 2, 0),
    board(THREE, w - t * 2, t, d - t * 2, 0, foot + t / 2, 0),
  ], surfaceMaterial(ctx, baseColor, 'painted'));
  // A band round the box and its feet.
  addMerged(group, THREE, [
    board(THREE, w, 0.05, 0.006, 0, wallH * 0.62, d / 2),
    board(THREE, w * 0.6, 0.05, 0.006, 0, wallH * 0.62, -d / 2),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => board(THREE, 0.06, foot, 0.06, sx * (w / 2 - 0.05), foot / 2, sz * (d / 2 - 0.05)))),
  ], surfaceMaterial(ctx, lightenHex(item.color, 0.55), 'painted'));
  // The heap of toys inside, and a few that show over the top.
  const heapY = wallH - 0.08;
  addMerged(group, THREE, [board(THREE, w - t * 2 - 0.004, 0.04, d - t * 2 - 0.004, 0, heapY, 0)], surfaceMaterial(ctx, 0x6c5b7b, 'fabric'));
  const top = heapY + 0.02;
  group.add(mesh(THREE, new THREE.SphereGeometry(0.075, 14, 10).translate(-w * 0.26, top + 0.04, 0.02), material(THREE, 0xffca3a, hasCollision, opacity, { roughness: 0.4 })));
  addMerged(group, THREE, [
    new THREE.SphereGeometry(0.07, 12, 10).translate(w * 0.05, top + 0.035, -0.04),
    knob(THREE, 0.025, w * 0.05 - 0.05, top + 0.085, -0.04),
    knob(THREE, 0.025, w * 0.05 + 0.05, top + 0.085, -0.04),
  ], material(THREE, 0xa47148, hasCollision, opacity, { roughness: 0.9 }));
  const BLOCKS: ReadonlyArray<readonly [number, number, number, number]> = [
    [w * 0.26, 0.05, 0.0, 0x1982c4],
    [w * 0.3, -0.07, 0.25, 0x8ac926],
    [w * 0.22, 0.03, -0.3, 0xff595e],
  ];
  for (const [x, z, turn, colour] of BLOCKS) {
    group.add(mesh(THREE, softBox(THREE, 0.07, 0.07, 0.07, 0.006).rotateY(turn).translate(x, top + 0.035, z), material(THREE, colour, hasCollision, opacity, { roughness: 0.5 })));
  }
  return group;
}
