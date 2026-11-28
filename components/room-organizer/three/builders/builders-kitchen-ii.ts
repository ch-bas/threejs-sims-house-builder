import { fitHungDecor, BOILER_PIPE_DROP, COOKER_HOOD_CANOPY, RADIATOR_VALVE_DROP } from '../../lib/mount-band';
import { type BuilderContext, EDGE, material, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/*
 * Catalogue II (#1033): kitchen, bathroom and utility pieces. Every part is
 * placed in the item's frame (front +z, back on the wall at -z, floor at
 * y = 0) and stays inside the catalogue box; parts that share a material are
 * merged. The hung pieces read their mount from `fitHungDecor`, so a low
 * storey lowers them as it does the wall decor (#610).
 */

type Three = BuilderContext['THREE'];
type Geometry = ThreeNS.BufferGeometry;

/** A unit's door: its thickness, the gap around it and the toe kick under a floor unit. */
const FRONT_THICKNESS = 0.018;
const FRONT_GAP = 0.004;
const TOE_KICK = 0.1;
/** How far a carcass sits back so its doors and handles stay in the item's box. */
const FRONT_SETBACK = 0.035;
const HANDLE_SIZE = 0.012;
/** A hung piece's back stands this far off the wall plane (see #276). */
const HUNG_WALL_GAP = 0.01;
/** The dark of the trim: shadow gaps, toe kicks and handles. */
const TRIM = 0x2b2b2b;

/**
 * A row of fronts (doors or drawers) across `width` around `x0`, between
 * `bottom` and `top`, on the face at `faceZ`, each with a bar handle at
 * `handle` (or none). Returns the fronts and their handles separately: the
 * fronts take the carcass's material, the handles the trim's.
 */
function frontRow(
  THREE: Three,
  { width, x0 = 0, bottom, top, faceZ, count, handle }: {
    width: number;
    x0?: number;
    bottom: number;
    top: number;
    faceZ: number;
    count: number;
    handle: 'top' | 'bottom' | 'middle' | 'none';
  }
): { fronts: Geometry[]; handles: Geometry[] } {
  const fronts: Geometry[] = [];
  const handles: Geometry[] = [];
  const pitch = width / count;
  const height = top - bottom - FRONT_GAP;
  const z = faceZ + 0.001 + FRONT_THICKNESS / 2;
  for (let i = 0; i < count; i += 1) {
    const x = x0 + (i + 0.5 - count / 2) * pitch;
    fronts.push(softBox(THREE, pitch - FRONT_GAP, height, FRONT_THICKNESS, EDGE.wood).translate(x, bottom + FRONT_GAP / 2 + height / 2, z));
    if (handle === 'none') continue;
    const y = handle === 'top' ? top - 0.05 : handle === 'bottom' ? bottom + 0.05 : (bottom + top) / 2;
    handles.push(
      softBox(THREE, Math.min(0.14, pitch * 0.5), HANDLE_SIZE, HANDLE_SIZE, 0.003).translate(x, y, z + FRONT_THICKNESS / 2 + 0.001 + HANDLE_SIZE / 2)
    );
  }
  return { fronts, handles };
}

/** The dark panel behind a run of fronts: it shows as the gaps between them and as the toe kick. */
function shadowPanel(THREE: Three, width: number, bottom: number, top: number, faceZ: number, x0 = 0): Geometry {
  return new THREE.BoxGeometry(width - 0.002, top - bottom, 0.002).translate(x0, (bottom + top) / 2, faceZ + 0.001);
}

/** A horizontal bar or tube along x. */
function barX(THREE: Three, radius: number, length: number, x: number, y: number, z: number, segments = 8): Geometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).rotateZ(Math.PI / 2).translate(x, y, z);
}

/** A tube along z, from the wall out. */
function barZ(THREE: Three, radius: number, length: number, x: number, y: number, z: number, segments = 8): Geometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(Math.PI / 2).translate(x, y, z);
}

/** A vertical tube. */
function barY(THREE: Three, radius: number, length: number, x: number, y: number, z: number, segments = 8): Geometry {
  return new THREE.CylinderGeometry(radius, radius, length, segments).translate(x, y, z);
}

function add(group: ThreeNS.Group, THREE: Three, parts: Geometry[], mat: ThreeNS.Material): ThreeNS.Mesh | null {
  if (parts.length === 0) return null;
  const part = mesh(THREE, mergeParts(THREE, parts), mat);
  group.add(part);
  return part;
}

// ---------------------------------------------------------------- kitchen

/**
 * A kitchen island: base units with a drawer row on the front, a stone
 * worktop that overhangs the back for stools, and waterfall end panels in
 * the worktop's finish.
 */
export function buildKitchenIsland(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const top = 0.04;
  const panel = Math.min(0.04, item.width * 0.05);
  const carcassTop = item.height - top;
  const overhang = Math.min(0.3, item.depth * 0.35);
  const carcassWidth = item.width - panel * 2;
  const carcassDepth = item.depth - overhang - FRONT_SETBACK;
  const faceZ = item.depth / 2 - FRONT_SETBACK;
  const kick = Math.min(TOE_KICK, carcassTop * 0.15);
  const drawerBottom = carcassTop - Math.min(0.2, carcassTop * 0.25);
  const count = Math.max(1, Math.round(carcassWidth / 0.5));

  const carcass = softBox(THREE, carcassWidth, carcassTop, carcassDepth, EDGE.wood).translate(0, carcassTop / 2, -item.depth / 2 + overhang + carcassDepth / 2);
  const drawers = frontRow(THREE, { width: carcassWidth, bottom: drawerBottom, top: carcassTop, faceZ, count, handle: 'middle' });
  const doors = frontRow(THREE, { width: carcassWidth, bottom: kick, top: drawerBottom, faceZ, count, handle: 'top' });
  add(group, THREE, [carcass, ...drawers.fronts, ...doors.fronts], surfaceMaterial(ctx, baseColor, 'painted'));
  add(group, THREE, [shadowPanel(THREE, carcassWidth, 0, carcassTop, faceZ), ...drawers.handles, ...doors.handles], surfaceMaterial(ctx, TRIM, 'painted'));

  const worktop = [
    softBox(THREE, item.width, top, item.depth, EDGE.wood).translate(0, item.height - top / 2, 0),
    ...[-1, 1].map((side) => softBox(THREE, panel, carcassTop, item.depth, EDGE.wood).translate(side * (item.width / 2 - panel / 2), carcassTop / 2, 0)),
  ];
  add(group, THREE, worktop, surfaceMaterial(ctx, 0xe9e4da, 'ceramic'));
  return group;
}

/**
 * A chimney cooker hood hung over a hob: a canopy with a sloped front, a
 * control strip on its lip and a filter under it, and a narrower chimney
 * up the wall.
 */
export function buildCookerHood(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item: authored, baseColor, hasCollision, opacity } = ctx;
  const { mount, height } = fitHungDecor(authored, ctx.storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const back = -item.depth / 2 + HUNG_WALL_GAP;
  const depth = item.depth - HUNG_WALL_GAP;
  // The canopy keeps its size; a low ceiling shortens the chimney above it (`fitHungDecor`).
  const canopy = Math.min(COOKER_HOOD_CANOPY, height);
  const lip = Math.min(0.05, canopy * 0.2);
  const chimneyWidth = Math.min(0.3, item.width * 0.5);
  const chimneyDepth = Math.min(0.26, depth * 0.6);
  const bodyMat = surfaceMaterial(ctx, baseColor, 'painted');
  const frontZ = back + depth;

  const parts: Geometry[] = [softBox(THREE, item.width, lip, depth, EDGE.wood).translate(0, mount + lip / 2, back + depth / 2)];
  if (height - canopy > 0.01) {
    parts.push(softBox(THREE, chimneyWidth, height - canopy, chimneyDepth, EDGE.wood).translate(0, mount + canopy + (height - canopy) / 2, back + chimneyDepth / 2));
  }
  add(group, THREE, parts, bodyMat);

  // The sloped canopy: a side profile (z across, y up) drawn as a shape and
  // extruded across the width. Shape x is -z, so after the quarter turn
  // about y the profile's x lands on the item's z.
  if (canopy - lip > 0.005) {
    const shape = new THREE.Shape();
    const topFront = back + chimneyDepth;
    shape.moveTo(-back, lip);
    shape.lineTo(-frontZ, lip);
    shape.lineTo(-topFront - (frontZ - topFront) * 0.15, canopy);
    shape.lineTo(-back, canopy);
    shape.closePath();
    const slope = new THREE.ExtrudeGeometry(shape, { depth: item.width, bevelEnabled: false })
      .rotateY(Math.PI / 2)
      .translate(-item.width / 2, mount, 0);
    group.add(mesh(THREE, slope, bodyMat));
  }

  // Filter underneath, controls on the lip's front.
  const dark = [
    softBox(THREE, item.width * 0.9, 0.004, depth * 0.85, 0.001).translate(0, mount - 0.001, back + depth / 2),
    softBox(THREE, item.width * 0.32, lip * 0.5, 0.004, 0.001).translate(item.width * 0.25, mount + lip / 2, frontZ - 0.001),
  ];
  add(group, THREE, dark, surfaceMaterial(ctx, TRIM, 'plastic'));
  const lights = [-1, 1].map((side) =>
    new THREE.CylinderGeometry(0.03, 0.03, 0.004, 12).translate(side * item.width * 0.28, mount - 0.001, back + depth * 0.55)
  );
  add(group, THREE, lights, material(THREE, 0xfff8e1, hasCollision, opacity, { roughness: 0.3, metalness: 0, emissive: 0x6d5f3a }));
  return group;
}

/** A wall cupboard: a carcass with doors, their handles along the bottom edge. */
export function buildWallCupboard(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item: authored, baseColor } = ctx;
  const { mount, height } = fitHungDecor(authored, ctx.storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const back = -item.depth / 2 + HUNG_WALL_GAP;
  const carcassDepth = item.depth - FRONT_SETBACK - HUNG_WALL_GAP;
  const faceZ = back + carcassDepth;
  const count = Math.max(1, Math.round(item.width / 0.4));
  const carcass = softBox(THREE, item.width, height, carcassDepth, EDGE.wood).translate(0, mount + height / 2, back + carcassDepth / 2);
  const doors = frontRow(THREE, { width: item.width, bottom: mount, top: mount + height, faceZ, count, handle: 'bottom' });
  add(group, THREE, [carcass, ...doors.fronts], surfaceMaterial(ctx, baseColor, 'painted'));
  add(group, THREE, [shadowPanel(THREE, item.width, mount, mount + height, faceZ), ...doors.handles], surfaceMaterial(ctx, TRIM, 'painted'));
  return group;
}

/** One built-in oven in a tower: a steel control strip over a dark glass door with a bar handle. */
function ovenFront(THREE: Three, width: number, bottom: number, top: number, faceZ: number): { glass: Geometry[]; metal: Geometry[] } {
  const strip = Math.min(0.06, (top - bottom) * 0.2);
  const z = faceZ + 0.001 + FRONT_THICKNESS / 2;
  const door = top - bottom - strip - FRONT_GAP;
  const glass = [
    softBox(THREE, width - 0.03, door, FRONT_THICKNESS, 0.003).translate(0, bottom + door / 2, z),
  ];
  const metal = [
    softBox(THREE, width - 0.03, strip - FRONT_GAP, FRONT_THICKNESS, 0.003).translate(0, top - strip / 2, z),
    barX(THREE, 0.009, width * 0.7, 0, bottom + door - 0.04, z + FRONT_THICKNESS / 2 + 0.012),
  ];
  return { glass, metal };
}

/**
 * A tall oven housing: two drawers at the bottom, a full oven and a compact
 * one at eye level, and a cupboard over them.
 */
export function buildOvenTower(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const h = item.height;
  const faceZ = item.depth / 2 - FRONT_SETBACK;
  const kick = Math.min(TOE_KICK, h * 0.05);
  const drawersTop = h * 0.34;
  const ovenTop = h * 0.62;
  const compactTop = h * 0.84;

  const carcass = softBox(THREE, item.width, h, item.depth - FRONT_SETBACK, EDGE.wood).translate(0, h / 2, -FRONT_SETBACK / 2);
  const lower = frontRow(THREE, { width: item.width, bottom: kick, top: (kick + drawersTop) / 2, faceZ, count: 1, handle: 'middle' });
  const upper = frontRow(THREE, { width: item.width, bottom: (kick + drawersTop) / 2, top: drawersTop, faceZ, count: 1, handle: 'middle' });
  const cupboard = frontRow(THREE, { width: item.width, bottom: compactTop, top: h - 0.01, faceZ, count: 1, handle: 'bottom' });
  add(group, THREE, [carcass, ...lower.fronts, ...upper.fronts, ...cupboard.fronts], surfaceMaterial(ctx, baseColor, 'painted'));
  add(
    group,
    THREE,
    [shadowPanel(THREE, item.width, 0, h, faceZ), ...lower.handles, ...upper.handles, ...cupboard.handles],
    surfaceMaterial(ctx, TRIM, 'painted')
  );

  const oven = ovenFront(THREE, item.width, drawersTop + 0.01, ovenTop, faceZ);
  const compact = ovenFront(THREE, item.width, ovenTop + 0.01, compactTop, faceZ);
  add(group, THREE, [...oven.glass, ...compact.glass], surfaceMaterial(ctx, 0x1f262b, 'ceramic'));
  add(group, THREE, [...oven.metal, ...compact.metal], surfaceMaterial(ctx, 0xb0bec5, 'brushedMetal'));
  return group;
}

/**
 * An American fridge freezer: freezer and fridge doors side by side, long
 * bar handles at the meeting edges, a water and ice dispenser in the freezer
 * door and a grille under the doors.
 */
export function buildAmericanFridge(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const doorDepth = 0.025;
  const bodyDepth = item.depth - 0.05;
  const faceZ = -item.depth / 2 + bodyDepth;
  const grille = 0.07;
  const doorHeight = item.height - grille - 0.01;
  const split = -item.width * 0.06;
  const leftWidth = item.width / 2 + split - FRONT_GAP / 2;
  const rightWidth = item.width / 2 - split - FRONT_GAP / 2;
  const doorZ = faceZ + doorDepth / 2;
  const doorY = grille + doorHeight / 2;

  const body = softBox(THREE, item.width, item.height, bodyDepth, EDGE.wood).translate(0, item.height / 2, -item.depth / 2 + bodyDepth / 2);
  const left = softBox(THREE, leftWidth, doorHeight, doorDepth, EDGE.wood).translate(-item.width / 2 + leftWidth / 2, doorY, doorZ);
  const right = softBox(THREE, rightWidth, doorHeight, doorDepth, EDGE.wood).translate(item.width / 2 - rightWidth / 2, doorY, doorZ);
  add(group, THREE, [body, left, right], surfaceMaterial(ctx, baseColor, 'painted'));

  const handleZ = faceZ + doorDepth + 0.012;
  const handleLength = doorHeight * 0.55;
  const handles = [-1, 1].map((side) => barY(THREE, 0.011, handleLength, split + side * 0.045, grille + doorHeight * 0.55, handleZ));
  // Stand-offs fix each handle to its door.
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) handles.push(barZ(THREE, 0.007, 0.02, split + side * 0.045, grille + doorHeight * 0.55 + end * handleLength * 0.45, faceZ + doorDepth + 0.006));
  }
  add(group, THREE, handles, surfaceMaterial(ctx, 0xcfd8dc, 'brushedMetal'));

  const dispenserWidth = Math.min(0.2, leftWidth * 0.55);
  const dark = [
    softBox(THREE, dispenserWidth, 0.3, 0.006, 0.002).translate(-item.width / 2 + leftWidth / 2, item.height * 0.58, faceZ + doorDepth + 0.002),
    softBox(THREE, item.width - 0.04, grille * 0.6, 0.006, 0.002).translate(0, grille / 2, faceZ + doorDepth - 0.003),
  ];
  add(group, THREE, dark, surfaceMaterial(ctx, 0x263238, 'plastic'));
  return group;
}

/**
 * A corner counter: two base runs in an L inside a square box, along the
 * back and the left, with a door on each front and one worktop over both.
 */
export function buildCornerCounter(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const top = Math.min(0.04, item.height * 0.05);
  const carcassTop = item.height - top;
  const leg = Math.min(0.6, item.width * 0.6, item.depth * 0.6);
  const left = -item.width / 2;
  const back = -item.depth / 2;
  const kick = Math.min(TOE_KICK, carcassTop * 0.15);

  // The back run faces +z; the left run faces +x, built in a +z-facing frame
  // and turned a quarter (local x → world -z, local z → world x).
  const backRun = softBox(THREE, item.width, carcassTop, leg - FRONT_SETBACK, EDGE.wood).translate(0, carcassTop / 2, back + (leg - FRONT_SETBACK) / 2);
  const leftRun = softBox(THREE, leg - FRONT_SETBACK, carcassTop, item.depth - leg + FRONT_SETBACK, EDGE.wood).translate(
    left + (leg - FRONT_SETBACK) / 2,
    carcassTop / 2,
    back + leg - FRONT_SETBACK + (item.depth - leg + FRONT_SETBACK) / 2
  );
  const backWidth = item.width - leg;
  const backFaceZ = back + leg - FRONT_SETBACK;
  const backDoors = frontRow(THREE, { width: backWidth, x0: left + leg + backWidth / 2, bottom: kick, top: carcassTop, faceZ: backFaceZ, count: Math.max(1, Math.round(backWidth / 0.5)), handle: 'top' });
  const leftWidth = item.depth - leg;
  const leftFace = left + leg - FRONT_SETBACK;
  const leftCentreZ = back + leg + leftWidth / 2;
  const turn = (geometry: Geometry): Geometry => geometry.rotateY(Math.PI / 2);
  const leftDoors = frontRow(THREE, { width: leftWidth, x0: -leftCentreZ, bottom: kick, top: carcassTop, faceZ: leftFace, count: Math.max(1, Math.round(leftWidth / 0.5)), handle: 'top' });
  add(group, THREE, [backRun, leftRun, ...backDoors.fronts, ...leftDoors.fronts.map(turn)], surfaceMaterial(ctx, 0xf5f5f5, 'painted'));
  add(
    group,
    THREE,
    [
      shadowPanel(THREE, backWidth, 0, carcassTop, backFaceZ, left + leg + backWidth / 2),
      turn(shadowPanel(THREE, leftWidth, 0, carcassTop, leftFace, -leftCentreZ)),
      ...backDoors.handles,
      ...leftDoors.handles.map(turn),
    ],
    surfaceMaterial(ctx, TRIM, 'painted')
  );

  const worktop = [
    softBox(THREE, item.width, top, leg, EDGE.wood).translate(0, item.height - top / 2, back + leg / 2),
    softBox(THREE, leg, top, item.depth - leg, EDGE.wood).translate(left + leg / 2, item.height - top / 2, back + leg + (item.depth - leg) / 2),
  ];
  add(group, THREE, worktop, surfaceMaterial(ctx, baseColor, 'plastic'));
  return group;
}

// ---------------------------------------------------------------- bathroom

/** A vessel basin's profile: the outside up to the rim, then the inside down to its floor. */
function basinProfile(THREE: Three, radius: number, height: number): ThreeNS.Vector2[] {
  const p = (r: number, y: number) => new THREE.Vector2(r * radius, y * height);
  return [p(0, 0), p(0.6, 0), p(0.92, 0.45), p(1, 1), p(0.93, 1), p(0.86, 0.5), p(0.55, 0.14), p(0, 0.14)];
}

/**
 * A double vanity: a wooden unit with two rows of drawers, a white top, two
 * vessel basins and a tall mixer behind each.
 */
export function buildDoubleVanity(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const counterTop = item.height * 0.86;
  const slab = 0.03;
  const carcassTop = counterTop - slab;
  const faceZ = item.depth / 2 - FRONT_SETBACK;
  const plinth = Math.min(0.08, carcassTop * 0.1);
  const mid = (plinth + carcassTop) / 2 + 0.06;

  const carcass = softBox(THREE, item.width, carcassTop, item.depth - FRONT_SETBACK, EDGE.wood).translate(0, carcassTop / 2, -FRONT_SETBACK / 2);
  const upper = frontRow(THREE, { width: item.width, bottom: mid, top: carcassTop, faceZ, count: 2, handle: 'middle' });
  const lower = frontRow(THREE, { width: item.width, bottom: plinth, top: mid, faceZ, count: 2, handle: 'middle' });
  add(group, THREE, [carcass, ...upper.fronts, ...lower.fronts], surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true }));
  add(group, THREE, [shadowPanel(THREE, item.width, 0, carcassTop, faceZ), ...upper.handles, ...lower.handles], surfaceMaterial(ctx, TRIM, 'painted'));
  add(group, THREE, [softBox(THREE, item.width, slab, item.depth, EDGE.wood).translate(0, counterTop - slab / 2, 0)], surfaceMaterial(ctx, 0xf5f5f5, 'ceramic'));

  const basinRadius = Math.min(0.19, item.width / 4 - 0.05, item.depth * 0.36);
  const basinHeight = Math.min(0.12, (item.height - counterTop) * 0.9);
  const basinZ = item.depth * 0.06;
  const ceramic = material(THREE, 0xfafafa, hasCollision, opacity, { roughness: 0.15, metalness: 0, side: THREE.DoubleSide });
  const tapZ = -item.depth / 2 + 0.05;
  const tapTop = item.height - 0.012;
  const metal: Geometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * item.width / 4;
    const basin = new THREE.LatheGeometry(basinProfile(THREE, basinRadius, basinHeight), 24).translate(x, counterTop, basinZ);
    group.add(mesh(THREE, basin, ceramic));
    const reach = basinZ - tapZ - basinRadius * 0.45;
    metal.push(
      barY(THREE, 0.016, tapTop - counterTop, x, (counterTop + tapTop) / 2, tapZ, 12),
      barZ(THREE, 0.011, reach, x, tapTop - 0.002, tapZ + reach / 2, 10),
      barX(THREE, 0.006, 0.06, x, tapTop - 0.04, tapZ, 6)
    );
  }
  add(group, THREE, metal, surfaceMaterial(ctx, 0xcfd8dc, 'brushedMetal'));
  return group;
}

/** A roll-top bath's profile, radius 0–1 across the tub, from the floor of its feet up and back down inside. */
function bathProfile(THREE: Three, feet: number, height: number): ThreeNS.Vector2[] {
  const p = (r: number, y: number) => new THREE.Vector2(r, y);
  return [
    p(0, feet), p(0.78, feet), p(0.9, feet + 0.07), p(0.97, height - 0.12), p(1, height - 0.02),
    p(0.985, height), p(0.92, height), p(0.9, height - 0.05), p(0.84, feet + 0.16), p(0.6, feet + 0.06), p(0, feet + 0.06),
  ];
}

/**
 * A freestanding roll-top bath on four metal feet: a turned tub stretched to
 * an oval, its outside in the item's colour and its inside white, filled so
 * the water shows (#365).
 */
export function buildFreestandingBath(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const feet = Math.min(0.1, item.height * 0.18);
  const rx = item.width / 2;
  const rz = item.depth / 2;

  const tub = new THREE.LatheGeometry(bathProfile(THREE, feet, item.height), 40).scale(rx, 1, rz);
  group.add(mesh(THREE, tub, material(THREE, baseColor, hasCollision, opacity, { roughness: 0.15, metalness: 0, side: THREE.DoubleSide })));
  // The inside is white whatever the outside's colour: a lining just inside the tub's inner wall.
  const lining = new THREE.LatheGeometry(
    [new THREE.Vector2(0, feet + 0.061), new THREE.Vector2(0.6 * 0.99, feet + 0.061), new THREE.Vector2(0.84 * 0.99, feet + 0.161), new THREE.Vector2(0.9 * 0.99, item.height - 0.051)],
    40
  ).scale(rx, 1, rz);
  group.add(mesh(THREE, lining, material(THREE, 0xfafafa, hasCollision, opacity, { roughness: 0.15, metalness: 0, side: THREE.DoubleSide })));

  const waterTop = item.height - 0.12;
  const water = mesh(
    THREE,
    new THREE.CylinderGeometry(1, 1, waterTop - feet - 0.07, 40).scale(rx * 0.86, 1, rz * 0.86).translate(0, (waterTop + feet + 0.07) / 2, 0),
    new THREE.MeshStandardMaterial({ color: hasCollision ? 0xff0000 : 0x4fc3f7, roughness: 0.2, transparent: true, opacity: 0.55 })
  );
  water.castShadow = false;
  group.add(water);

  const footParts: Geometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      footParts.push(new THREE.CylinderGeometry(0.035, 0.022, feet + 0.02, 8).translate(sx * rx * 0.6, (feet + 0.02) / 2, sz * rz * 0.5));
    }
  }
  add(group, THREE, footParts, surfaceMaterial(ctx, 0xc9a96e, 'brushedMetal'));
  return group;
}

/**
 * A quadrant corner shower: a curved glass front on a quarter-round tray,
 * tiled panels on the two walls it stands against (back and left), a
 * shower head on the back panel and a mixer on the side.
 */
export function buildCornerShower(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision } = ctx;
  const group = new THREE.Group();
  const tray = Math.min(0.06, item.height * 0.04);
  const panel = 0.02;
  const left = -item.width / 2;
  const back = -item.depth / 2;
  // A quarter of a unit circle centred on the back-left corner, stretched to the box.
  const quarter = (geometry: Geometry, inset: number): Geometry =>
    geometry.scale(item.width - inset, 1, item.depth - inset).translate(left, 0, back);

  const panels = [
    softBox(THREE, item.width, item.height, panel, EDGE.wood).translate(0, item.height / 2, back + panel / 2),
    softBox(THREE, panel, item.height, item.depth - panel, EDGE.wood).translate(left + panel / 2, item.height / 2, back + panel + (item.depth - panel) / 2),
  ];
  add(group, THREE, panels, surfaceMaterial(ctx, 0xe8eaed, 'ceramic'));
  add(group, THREE, [quarter(new THREE.CylinderGeometry(1, 1, tray, 24, 1, false, 0, Math.PI / 2), 0).translate(0, tray / 2, 0)], surfaceMaterial(ctx, 0xfafafa, 'ceramic'));

  const frameTop = item.height - 0.03;
  const glassHeight = frameTop - tray - 0.03;
  const glass = mesh(
    THREE,
    quarter(new THREE.CylinderGeometry(1, 1, glassHeight, 24, 1, true, 0, Math.PI / 2), 0.03).translate(0, tray + 0.03 + glassHeight / 2, 0),
    new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.1,
      metalness: 0,
      transparent: true,
      opacity: hasCollision ? 0.7 : 0.3,
      side: THREE.DoubleSide,
    })
  );
  // Glass casts no shadow (#551).
  glass.castShadow = false;
  group.add(glass);

  const metal: Geometry[] = [
    quarter(new THREE.CylinderGeometry(1, 1, 0.03, 24, 1, true, 0, Math.PI / 2), 0.03).translate(0, frameTop, 0),
    quarter(new THREE.CylinderGeometry(1, 1, 0.03, 24, 1, true, 0, Math.PI / 2), 0.03).translate(0, tray + 0.015, 0),
    // Posts where the glass meets the panels.
    softBox(THREE, 0.03, frameTop - tray, 0.03, 0.004).translate(item.width / 2 - 0.03, (frameTop + tray) / 2, back + panel + 0.015),
    softBox(THREE, 0.03, frameTop - tray, 0.03, 0.004).translate(left + panel + 0.015, (frameTop + tray) / 2, item.depth / 2 - 0.03),
    // Riser and head on the back panel, the mixer on the left one.
    barY(THREE, 0.012, item.height * 0.45, left + item.width * 0.42, item.height * 0.62, back + panel + 0.03),
    barZ(THREE, 0.012, 0.1, left + item.width * 0.42, item.height * 0.84, back + panel + 0.05),
    new THREE.CylinderGeometry(0.08, 0.06, 0.03, 16).translate(left + item.width * 0.42, item.height * 0.83, back + panel + 0.12),
    barX(THREE, 0.03, 0.05, left + panel + 0.025, item.height * 0.5, back + item.depth * 0.45, 16),
  ];
  add(group, THREE, metal, surfaceMaterial(ctx, 0xcfd8dc, 'brushedMetal'));
  return group;
}

/** A heated towel ladder on the wall, with a towel folded over one of its bars. */
export function buildTowelRail(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item: authored, baseColor } = ctx;
  const { mount, height } = fitHungDecor(authored, ctx.storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const tube = 0.014;
  const tubeZ = -item.depth / 2 + HUNG_WALL_GAP + 0.035;
  const sideX = item.width / 2 - tube;

  const rail: Geometry[] = [-1, 1].map((side) => barY(THREE, tube, height, side * sideX, mount + height / 2, tubeZ, 10));
  const bars = Math.max(2, Math.round(height / 0.11));
  for (let i = 0; i < bars; i += 1) {
    const y = mount + 0.04 + (i * (height - 0.08)) / (bars - 1);
    rail.push(barX(THREE, 0.009, item.width - tube * 2, 0, y, tubeZ));
  }
  // Wall brackets near the top and bottom of each side.
  const bracketLength = tubeZ - (-item.depth / 2 + HUNG_WALL_GAP);
  for (const side of [-1, 1]) {
    for (const y of [mount + 0.08, mount + height - 0.08]) rail.push(barZ(THREE, 0.008, bracketLength, side * sideX, y, tubeZ - bracketLength / 2));
  }
  add(group, THREE, rail, surfaceMaterial(ctx, baseColor, 'painted'));

  const towelTop = mount + height * 0.62;
  const towelDrop = height * 0.36;
  const towel = softBox(THREE, item.width * 0.7, towelDrop, 0.028, 0.008, { puff: 0.3 }).translate(0, towelTop - towelDrop / 2, tubeZ + 0.028);
  add(group, THREE, [towel], surfaceMaterial(ctx, 0x80cbc4, 'fabric', { detailed: true }));
  return group;
}

/** A bathroom cabinet with two mirrored doors, hung over a basin. */
export function buildMirrorCabinet(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item: authored, baseColor, hasCollision, opacity } = ctx;
  const { mount, height } = fitHungDecor(authored, ctx.storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const back = -item.depth / 2 + HUNG_WALL_GAP;
  const carcassDepth = item.depth - HUNG_WALL_GAP - 0.025;
  const faceZ = back + carcassDepth;
  add(group, THREE, [softBox(THREE, item.width, height, carcassDepth, EDGE.wood).translate(0, mount + height / 2, back + carcassDepth / 2)], surfaceMaterial(ctx, baseColor, 'painted'));
  add(group, THREE, [shadowPanel(THREE, item.width, mount, mount + height, faceZ)], surfaceMaterial(ctx, TRIM, 'painted'));
  const doors = frontRow(THREE, { width: item.width, bottom: mount, top: mount + height, faceZ, count: 2, handle: 'none' });
  add(group, THREE, doors.fronts, material(THREE, 0xb3e5fc, hasCollision, opacity, { roughness: 0.05, metalness: 1 }));
  return group;
}

// ---------------------------------------------------------------- utility

/** How far a dryer's door stands proud of its front. */
const DRYER_DOOR_DEPTH = 0.03;

/**
 * A tumble dryer: the cabinet in the item's colour, a wide door with a
 * smoked window, a water tank drawer and a programme dial on the top strip.
 */
export function buildTumbleDryer(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const bodyDepth = item.depth - DRYER_DOOR_DEPTH;
  const front = item.depth / 2 - DRYER_DOOR_DEPTH;
  add(group, THREE, [softBox(THREE, item.width, item.height, bodyDepth, EDGE.wood).translate(0, item.height / 2, -DRYER_DOOR_DEPTH / 2)], surfaceMaterial(ctx, baseColor, 'painted'));

  const doorRadius = Math.min(item.width, item.height * 0.8) * 0.4;
  const doorY = item.height * 0.43;
  const ring = new THREE.CylinderGeometry(doorRadius, doorRadius, DRYER_DOOR_DEPTH * 0.6, 32).rotateX(Math.PI / 2).translate(0, doorY, front + DRYER_DOOR_DEPTH * 0.3);
  const drawer = softBox(THREE, item.width * 0.32, item.height * 0.07, 0.012, 0.003).translate(-item.width * 0.26, item.height * 0.9, front + 0.006);
  add(group, THREE, [ring, drawer], surfaceMaterial(ctx, 0xeceff1, 'plastic'));

  const window = new THREE.CylinderGeometry(doorRadius * 0.7, doorRadius * 0.7, DRYER_DOOR_DEPTH * 0.4, 32).rotateX(Math.PI / 2).translate(0, doorY, front + DRYER_DOOR_DEPTH * 0.8);
  const strip = softBox(THREE, item.width * 0.5, item.height * 0.08, 0.01, 0.003).translate(item.width * 0.2, item.height * 0.9, front + 0.005);
  add(group, THREE, [window, strip], surfaceMaterial(ctx, 0x37474f, 'plastic'));
  const dial = new THREE.CylinderGeometry(0.028, 0.028, 0.018, 16).rotateX(Math.PI / 2).translate(item.width * 0.36, item.height * 0.9, front + 0.019);
  add(group, THREE, [dial], surfaceMaterial(ctx, 0xb0bec5, 'brushedMetal'));
  return group;
}

/**
 * A wicker laundry basket, wider at the top, woven bands round it and
 * clothes heaped inside.
 */
export function buildLaundryBasket(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor, hasCollision, opacity } = ctx;
  const group = new THREE.Group();
  const basket = item.height * 0.86;
  const taper = 0.86;
  // An oval tub stretched to the box, narrower at the bottom.
  const frustum = (bottom: number, top: number, rTop: number, rBottom: number, open: boolean): Geometry =>
    new THREE.CylinderGeometry(rTop, rBottom, top - bottom, 16, 1, open)
      .scale(item.width / 2, 1, item.depth / 2)
      .translate(0, (top + bottom) / 2, 0);
  const at = (y: number) => taper + (1 - taper) * (y / basket);

  group.add(mesh(THREE, frustum(0, basket, 0.99, taper * 0.99, true), material(THREE, baseColor, hasCollision, opacity, { roughness: 0.95, metalness: 0, side: THREE.DoubleSide })));
  const bands: Geometry[] = [frustum(0, 0.01, taper * 0.99, taper * 0.99, false)];
  for (const y of [0.02, basket * 0.35, basket * 0.68, basket - 0.02]) {
    bands.push(frustum(y - 0.012, y + 0.012, at(y + 0.012), at(y - 0.012), true));
  }
  add(group, THREE, bands, material(THREE, 0x8d6e4a, hasCollision, opacity, { roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));

  // A heap of washing just over the rim.
  const fabric = (color: number) => surfaceMaterial(ctx, color, 'fabric', { detailed: true });
  const heap: Array<[number, number, number, number, number, number]> = [
    // [colour, w share, d share, height, x share, z share]
    [0xe57373, 0.5, 0.5, 0.12, -0.12, 0.05],
    [0x90caf9, 0.45, 0.45, 0.1, 0.15, -0.08],
    [0xf5f5f5, 0.38, 0.4, 0.09, 0.05, 0.12],
  ];
  heap.forEach(([color, ws, ds, h, xs, zs], i) => {
    const y = item.height - h / 2 - i * 0.015;
    const cloth = softBox(THREE, item.width * ws, h, item.depth * ds, 0.03, { puff: 0.5 }).rotateY(i * 0.5 - 0.4).translate(item.width * xs * 0.5, y, item.depth * zs * 0.5);
    group.add(mesh(THREE, cloth, fabric(color)));
  });
  return group;
}

/**
 * A panel radiator low on the wall: two panels with the front one ribbed,
 * a grille between them on top, and the valve tails dropping out of its
 * lower corners, a thermostatic head on one.
 */
export function buildRadiator(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item: authored, baseColor } = ctx;
  const { mount, height } = fitHungDecor(authored, ctx.storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const back = -item.depth / 2 + HUNG_WALL_GAP;
  const span = item.depth - HUNG_WALL_GAP;
  const sheet = Math.min(0.022, span * 0.25);
  const y = mount + height / 2;
  const backZ = back + sheet / 2 + 0.01;
  const frontZ = back + span - 0.012 - sheet / 2;
  const parts: Geometry[] = [
    softBox(THREE, item.width, height, sheet, 0.004).translate(0, y, backZ),
    softBox(THREE, item.width, height, sheet, 0.004).translate(0, y, frontZ),
  ];
  const ribs = Math.max(4, Math.round(item.width / 0.05));
  const pitch = item.width / ribs;
  for (let i = 0; i < ribs; i += 1) {
    parts.push(softBox(THREE, pitch * 0.45, height * 0.96, 0.01, 0.003).translate(-item.width / 2 + (i + 0.5) * pitch, y, frontZ + sheet / 2 + 0.005));
  }
  // Valve tails: short pipes down from the bottom corners.
  const drop = Math.min(RADIATOR_VALVE_DROP, mount);
  if (drop > 0.005) {
    for (const side of [-1, 1]) parts.push(barY(THREE, 0.011, drop, side * (item.width / 2 - 0.04), mount - drop / 2, (backZ + frontZ) / 2));
  }
  add(group, THREE, parts, surfaceMaterial(ctx, baseColor, 'painted'));
  const grilleDepth = frontZ - backZ - sheet;
  add(group, THREE, [softBox(THREE, item.width - 0.02, 0.006, grilleDepth, 0.001).translate(0, mount + height - 0.004, (backZ + frontZ) / 2)], surfaceMaterial(ctx, TRIM, 'painted'));
  if (drop > 0.02) {
    const head = new THREE.CylinderGeometry(0.022, 0.022, Math.min(0.06, drop), 12).translate(item.width / 2 - 0.04, mount - Math.min(0.06, drop) / 2, (backZ + frontZ) / 2 + 0.005);
    add(group, THREE, [head], surfaceMaterial(ctx, 0xfafafa, 'plastic'));
  }
  return group;
}

/**
 * A wall-hung combi boiler: a white case with a dark control fascia and a
 * small display, and its pipes dropping out of the bottom to the wall.
 */
export function buildBoiler(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item: authored, baseColor, hasCollision, opacity } = ctx;
  const { mount, height } = fitHungDecor(authored, ctx.storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const back = -item.depth / 2 + HUNG_WALL_GAP;
  // The knobs and display stand proud of the case, inside the box.
  const depth = item.depth - HUNG_WALL_GAP - 0.015;
  const frontZ = back + depth;
  add(group, THREE, [softBox(THREE, item.width, height, depth, 0.02).translate(0, mount + height / 2, back + depth / 2)], surfaceMaterial(ctx, baseColor, 'painted'));

  const fascia = Math.min(0.1, height * 0.16);
  const dark = [
    softBox(THREE, item.width * 0.86, fascia, 0.008, 0.003).translate(0, mount + fascia / 2 + 0.03, frontZ + 0.002),
    softBox(THREE, item.width * 0.9, 0.004, 0.004, 0.001).translate(0, mount + height * 0.58, frontZ),
  ];
  add(group, THREE, dark, surfaceMaterial(ctx, 0x37474f, 'plastic'));
  const knobs = [-1, 1].map((side) =>
    new THREE.CylinderGeometry(0.016, 0.016, 0.012, 12).rotateX(Math.PI / 2).translate(side * item.width * 0.28, mount + fascia / 2 + 0.03, frontZ + 0.007)
  );
  add(group, THREE, knobs, surfaceMaterial(ctx, 0xb0bec5, 'brushedMetal'));
  const display = softBox(THREE, item.width * 0.22, fascia * 0.45, 0.004, 0.001).translate(0, mount + fascia / 2 + 0.03, frontZ + 0.006);
  add(group, THREE, [display], material(THREE, 0x80deea, hasCollision, opacity, { roughness: 0.3, metalness: 0, emissive: 0x1e5a63 }));

  const drop = Math.min(BOILER_PIPE_DROP, mount);
  if (drop > 0.005) {
    const pipes = [-0.3, -0.1, 0.1, 0.3].map((share) => barY(THREE, 0.011, drop, share * item.width, mount - drop / 2, back + 0.05));
    add(group, THREE, pipes, surfaceMaterial(ctx, 0xb87333, 'brushedMetal'));
  }
  return group;
}

/**
 * An ironing board set up on its crossed legs, with an iron resting on the
 * square end.
 */
export function buildIroningBoard(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const thickness = 0.03;
  const surface = item.height - Math.min(0.12, item.height * 0.14);
  const half = item.width / 2;
  const halfDepth = item.depth / 2;
  const nose = Math.min(item.width * 0.3, 0.4);

  // The board: square at -x, a rounded point at +x. Drawn in x and z (shape y
  // is -z), extruded up through its thickness.
  const shape = new THREE.Shape();
  shape.moveTo(-half, -halfDepth);
  shape.lineTo(half - nose, -halfDepth);
  shape.quadraticCurveTo(half, -halfDepth * 0.7, half, 0);
  shape.quadraticCurveTo(half, halfDepth * 0.7, half - nose, halfDepth);
  shape.lineTo(-half, halfDepth);
  shape.closePath();
  const board = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 8 })
    .rotateX(-Math.PI / 2)
    .translate(0, surface - thickness, 0);
  group.add(mesh(THREE, board, surfaceMaterial(ctx, baseColor, 'fabric')));

  // Crossed legs, each a pair of tubes with a foot bar, seen as an X from the front.
  const legTop = surface - thickness;
  const reach = Math.min(0.36, half * 0.6);
  const legLength = Math.hypot(reach * 2, legTop);
  const tilt = Math.atan2(reach * 2, legTop);
  const legZ = Math.min(0.14, halfDepth * 0.7);
  const metal: Geometry[] = [];
  for (const lean of [-1, 1]) {
    for (const z of [-legZ, legZ]) {
      metal.push(new THREE.CylinderGeometry(0.011, 0.011, legLength, 8).rotateZ(lean * tilt).translate(-0.05, legTop / 2, z));
    }
    metal.push(barZ(THREE, 0.012, legZ * 2 + 0.06, -0.05 + lean * reach, 0.012, 0));
  }
  add(group, THREE, metal, surfaceMaterial(ctx, 0x90a4ae, 'brushedMetal'));

  // The iron on the square end.
  const ironX = -half + 0.2;
  add(group, THREE, [softBox(THREE, 0.22, 0.025, 0.11, 0.008).translate(ironX, surface + 0.0125, 0)], surfaceMaterial(ctx, 0xcfd8dc, 'brushedMetal'));
  const ironBody = [
    softBox(THREE, 0.19, 0.045, 0.1, 0.015, { puff: 0.3 }).translate(ironX + 0.005, surface + 0.025 + 0.0225, 0),
    softBox(THREE, 0.12, 0.022, 0.03, 0.008).translate(ironX - 0.01, surface + 0.1, 0),
    softBox(THREE, 0.025, 0.04, 0.03, 0.006).translate(ironX - 0.065, surface + 0.075, 0),
  ];
  add(group, THREE, ironBody, surfaceMaterial(ctx, 0x7e57c2, 'plastic'));
  return group;
}
