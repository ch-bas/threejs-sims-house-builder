import { PARASOL_BASE_RADIUS, PARASOL_CANOPY_SHARE, PARASOL_FINIAL, PARASOL_VALANCE, parasolRim } from '../../lib/canopy';
import { type BuilderContext, type ThreeModule, EDGE, markBedPart, material, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import { ringGeometry, rodGeometry } from './builders-decor-ii';
import type * as ThreeNS from 'three';

/*
 * Catalogue II (#1035): garden items. Like every outdoor item they stand on
 * `gardenGroundY`, which the scene applies to the whole group. Each faces its
 * local +z and stays inside its catalogue box.
 */

const TEAK = 0x9c6b3f;

/**
 * A sun lounger (#1035): a teak frame on four legs, a cushion in the item's
 * colour and a raised backrest at the head (−z), so a walker sits facing +z
 * (lib/npc-seats). The cushion top is 40 % up, as lib/seat-surface says.
 */
export function buildSunLounger(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const woodMat = surfaceMaterial(ctx, TEAK, 'woodOiled', { detailed: true });
  const cushionMat = surfaceMaterial(ctx, ctx.baseColor, 'fabric', { detailed: true });

  const seatTop = h * 0.4;
  const cushionH = 0.06;
  const railY = seatTop - cushionH - 0.025;
  const railW = 0.05;
  const legH = railY - 0.025;
  const hinge = -d / 2 + d * 0.34;
  const frame = [
    ...[-1, 1].map((s) => softBox(THREE, railW, 0.05, d - 0.02, EDGE.wood).translate(s * (w / 2 - railW / 2), railY, 0)),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => softBox(THREE, 0.05, legH, 0.05, EDGE.wood).translate(sx * (w / 2 - railW / 2), legH / 2, sz * (d / 2 - 0.06)))
    ),
    // Slats under the cushion.
    ...Array.from({ length: 7 }, (_, i) => softBox(THREE, w - 0.04, 0.02, 0.08, EDGE.wood).translate(0, railY + 0.035, hinge + 0.1 + i * ((d / 2 - hinge - 0.15) / 6))),
  ];

  // The backrest: a board from the hinge up to the head end, its prop under it.
  const backLen = Math.hypot(hinge + d / 2 - 0.03, h - seatTop - 0.04);
  const tilt = Math.atan2(h - seatTop - 0.04, hinge + d / 2 - 0.03);
  const board = (thick: number, lift: number) =>
    softBox(THREE, w - 0.1, thick, backLen, thick / 3)
      .translate(0, thick / 2 + lift, -backLen / 2)
      .rotateX(tilt)
      .translate(0, seatTop - cushionH, hinge);
  frame.push(board(0.03, 0));
  // The prop: a cross bar under the board, on two struts from the rails.
  const propZ = -d / 2 + 0.16;
  const propY = seatTop - cushionH + (hinge - propZ) * Math.tan(tilt) - 0.016;
  frame.push(softBox(THREE, w - 0.12, 0.03, 0.03, EDGE.wood).translate(0, propY, propZ));
  frame.push(
    ...[-1, 1].map((s) => rodGeometry(THREE, [s * (w / 2 - 0.09), railY, propZ + 0.2], [s * (w / 2 - 0.09), propY, propZ], 0.012, 6))
  );
  group.add(mesh(THREE, mergeParts(THREE, frame), woodMat));

  const cushions = [
    softBox(THREE, w - 0.08, cushionH, d / 2 - hinge - 0.02, EDGE.cushion, { puff: 0.25 }).translate(0, seatTop - cushionH / 2, (hinge + d / 2) / 2),
    softBox(THREE, w - 0.12, cushionH, backLen - 0.06, EDGE.cushion, { puff: 0.25 })
      .translate(0, cushionH / 2 + 0.03, -(backLen - 0.06) / 2 - 0.02)
      .rotateX(tilt)
      .translate(0, seatTop - cushionH, hinge),
  ];
  group.add(mesh(THREE, mergeParts(THREE, cushions), cushionMat));
  return group;
}

const PARASOL_SIDES = 8;

/**
 * A garden parasol (#1035): a weighted base, an aluminium pole, eight ribs
 * and an octagonal canopy in the item's colour with a short valance.
 */
export function buildParasol(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const metalMat = material(THREE, 0xb7bcc0, hasCollision, opacity, { roughness: 0.35, metalness: 1 });
  const baseMat = material(THREE, 0x3b3b3b, hasCollision, opacity, { roughness: 0.8 });
  const canvasMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.9, side: THREE.DoubleSide });

  // An octagon's corners reach its radius: keep them inside the box.
  const radius = Math.min(w, d) / 2 - 0.02;
  // Proportions shared with lib/canopy, which lets low things stand under the canopy.
  const canopyH = h * PARASOL_CANOPY_SHARE;
  const apex = h - PARASOL_FINIAL;
  const rim = parasolRim(h);
  const valance = PARASOL_VALANCE;

  group.add(mesh(THREE, new THREE.CylinderGeometry(PARASOL_BASE_RADIUS - 0.03, PARASOL_BASE_RADIUS, 0.08, 16).translate(0, 0.04, 0), baseMat));
  const metal: ThreeNS.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.022, 0.022, apex, 10).translate(0, apex / 2, 0),
    new THREE.SphereGeometry(0.03, 10, 6).translate(0, h - 0.03, 0),
    new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10).translate(0, rim - 0.35, 0),
  ];
  for (let i = 0; i < PARASOL_SIDES; i++) {
    // Under the canopy's corners: three puts a cone's vertex j at (sin, cos) of j/sides of a turn.
    const a = (i / PARASOL_SIDES) * Math.PI * 2;
    const [x, z] = [Math.sin(a) * (radius - 0.03), Math.cos(a) * (radius - 0.03)];
    // A rib under the canvas, and a stretcher from the runner up to it.
    metal.push(rodGeometry(THREE, [0, apex - 0.03, 0], [x, rim - 0.015, z], 0.008, 5));
    metal.push(rodGeometry(THREE, [0, rim - 0.33, 0], [x * 0.5, apex - 0.03 - canopyH * 0.5 - 0.02, z * 0.5], 0.006, 5));
  }
  group.add(mesh(THREE, mergeParts(THREE, metal), metalMat));

  const canopy = [
    new THREE.ConeGeometry(radius, canopyH, PARASOL_SIDES, 1, true).translate(0, rim + canopyH / 2, 0),
    new THREE.CylinderGeometry(radius, radius, valance, PARASOL_SIDES, 1, true).translate(0, rim - valance / 2, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, canopy), canvasMat));
  return group;
}

/** A sagging sheet between two spreader bars: `cols` along x, `rows` across, wound both ways by DoubleSide. */
function hammockCloth(THREE: ThreeModule, halfLength: number, width: number, high: number, low: number): ThreeNS.BufferGeometry {
  const cols = 20;
  const rows = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= cols; i++) {
    const u = i / cols;
    const x = -halfLength + u * halfLength * 2;
    const along = x / halfLength;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const across = v * 2 - 1;
      // A catenary-ish sag along, and a curl across that deepens towards the middle.
      const y = low + (high - low) * along * along - 0.08 * (1 - along * along) * (1 - across * across);
      const z = (across * width) / 2;
      positions.push(x, y, z);
      uvs.push(u * halfLength * 2, v * width);
    }
  }
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j;
      const b = a + rows + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  cloth.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  cloth.setIndex(indices);
  cloth.computeVertexNormals();
  return cloth;
}

/**
 * A hammock between two posts (#1035): a cloth in the item's colour slung
 * from spreader bars, ropes up to the posts, and a foot plank under each
 * post. Its lowest point is where lib/seat-surface seats a walker.
 */
export function buildHammock(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const woodMat = surfaceMaterial(ctx, TEAK, 'woodOiled', { detailed: true });
  const ropeMat = material(THREE, 0xd9c9a3, hasCollision, opacity, { roughness: 0.95 });
  const clothMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.95, side: THREE.DoubleSide });

  const post = 0.09;
  const postX = w / 2 - post / 2;
  const hookY = h - 0.12;
  const barX = w / 2 - 0.42;
  const barY = h * 0.72;
  const clothW = Math.min(d - 0.15, 0.85);
  const wood = [
    ...[-1, 1].map((s) => softBox(THREE, post, h, post, EDGE.wood).translate(s * postX, h / 2, 0)),
    ...[-1, 1].map((s) => softBox(THREE, 0.1, 0.07, d - 0.02, EDGE.wood).translate(s * postX, 0.035, 0)),
    // Knee braces from each plank up to its post.
    ...[-1, 1].flatMap((s) => [-1, 1].map((sz) => softBox(THREE, 0.05, 0.05, 0.42, EDGE.wood).rotateX(sz * 0.8).translate(s * postX, 0.2, sz * 0.15))),
  ];
  for (const s of [-1, 1]) {
    wood.push(new THREE.CylinderGeometry(0.018, 0.018, clothW + 0.06, 8).rotateX(Math.PI / 2).translate(s * barX, barY, 0));
  }
  group.add(mesh(THREE, mergeParts(THREE, wood), woodMat));

  const ropes: ThreeNS.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    for (const z of [-clothW / 2, 0, clothW / 2]) ropes.push(rodGeometry(THREE, [s * barX, barY, z], [s * (postX - post / 2 - 0.02), hookY, 0], 0.006, 5));
    ropes.push(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 8).rotateZ(Math.PI / 2).translate(s * (postX - post / 2 - 0.01), hookY, 0));
  }
  group.add(mesh(THREE, mergeParts(THREE, ropes), ropeMat));
  group.add(mesh(THREE, hammockCloth(THREE, barX, clothW, barY, h * 0.42 + 0.04), clothMat));
  return group;
}

/**
 * A swing set (#1035): an A-frame at each end carrying the top bar, painted
 * in the item's colour, and two swings on ropes.
 */
export function buildSwingSet(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.45, metalness: 0 });
  const ropeMat = material(THREE, 0x9e9e9e, hasCollision, opacity, { roughness: 0.5, metalness: 1 });
  const seatMats = [0xe53935, 0xfbc02d].map((c) => material(THREE, c, hasCollision, opacity, { roughness: 0.45 }));

  const tube = 0.045;
  const barY = h - tube - 0.005;
  const endX = w / 2 - tube - 0.01;
  const footZ = d / 2 - tube - 0.01;
  const frame = [rodGeometry(THREE, [-w / 2 + 0.005, barY, 0], [w / 2 - 0.005, barY, 0], tube, 12)];
  for (const s of [-1, 1]) {
    for (const sz of [-1, 1]) frame.push(rodGeometry(THREE, [s * endX, barY, 0], [s * endX, tube, sz * footZ], tube * 0.85, 10));
    // A cross brace at each end, a third of the way up.
    frame.push(rodGeometry(THREE, [s * endX, barY * 0.33, -footZ * 0.67], [s * endX, barY * 0.33, footZ * 0.67], tube * 0.6, 8));
  }
  group.add(mesh(THREE, mergeParts(THREE, frame), frameMat));

  const seatY = h * 0.22;
  const ropes: ThreeNS.BufferGeometry[] = [];
  [-1, 1].forEach((s, index) => {
    const x = s * w * 0.2;
    for (const dx of [-0.2, 0.2]) ropes.push(rodGeometry(THREE, [x + dx, barY - tube, 0], [x + dx, seatY + 0.02, 0], 0.008, 5));
    const seat = mesh(THREE, softBox(THREE, 0.46, 0.04, 0.2, 0.01).translate(x, seatY, 0), seatMats[index]!);
    group.add(seat);
  });
  group.add(mesh(THREE, mergeParts(THREE, ropes), ropeMat));
  return group;
}

const TRAMPOLINE_POSTS = 8;

/**
 * A round trampoline (#1035): a steel frame on legs, a black mat, padding in
 * the item's colour over the springs and a safety net on padded posts. The
 * net is see-through and casts no shadow.
 */
export function buildTrampoline(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const steelMat = material(THREE, 0xb0bec5, hasCollision, opacity, { roughness: 0.35, metalness: 1 });
  const matMat = material(THREE, 0x1c1c1c, hasCollision, opacity, { roughness: 0.85 });
  const padMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.6 });
  const netMat = new THREE.MeshStandardMaterial({
    color: hasCollision ? 0xff0000 : 0x202020,
    roughness: 0.9,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const outer = Math.min(w, d) / 2 - 0.03;
  const frameY = 0.72;
  const postR = outer - 0.06;
  const steel = [ringGeometry(THREE, outer - 0.06, 0.03, 40).translate(0, frameY, 0)];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const at = (r: number, y: number): readonly [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];
    steel.push(rodGeometry(THREE, at(outer - 0.06, frameY), at(outer - 0.1, 0.03), 0.025, 8));
    steel.push(rodGeometry(THREE, at(outer - 0.1, 0.03), at(outer - 0.35, 0.03), 0.022, 8));
  }
  group.add(mesh(THREE, mergeParts(THREE, steel), steelMat));
  group.add(mesh(THREE, new THREE.CylinderGeometry(outer - 0.3, outer - 0.3, 0.012, 40).translate(0, frameY + 0.01, 0), matMat));

  const pads: ThreeNS.BufferGeometry[] = [
    new THREE.LatheGeometry(
      [[outer - 0.31, 0], [outer, 0], [outer, 0.045], [outer - 0.31, 0.045], [outer - 0.31, 0]].map(([x, y]) => new THREE.Vector2(x, y)),
      40
    ).translate(0, frameY + 0.025, 0),
  ];
  const netBottom = frameY + 0.07;
  const top = h - 0.04;
  for (let i = 0; i < TRAMPOLINE_POSTS; i++) {
    const a = (i / TRAMPOLINE_POSTS) * Math.PI * 2;
    pads.push(new THREE.CylinderGeometry(0.035, 0.035, top - netBottom, 10).translate(Math.cos(a) * postR, (top + netBottom) / 2, Math.sin(a) * postR));
  }
  pads.push(ringGeometry(THREE, postR, 0.03, 40).translate(0, top, 0));
  group.add(mesh(THREE, mergeParts(THREE, pads), padMat));

  const net = new THREE.Mesh(new THREE.CylinderGeometry(postR - 0.04, postR - 0.04, top - netBottom, 40, 1, true).translate(0, (top + netBottom) / 2, 0), netMat);
  net.castShadow = false;
  net.receiveShadow = false;
  net.renderOrder = 1;
  group.add(net);
  return group;
}

/**
 * A garden shed (#1035): a solid painted body under a felt gable roof
 * (ridge along x), white corner boards and fascias, a plank door and a
 * window on the front (+z). A box, not a building: there is no inside.
 */
export function buildGardenShed(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const bodyMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.75 });
  const trimMat = material(THREE, 0xf1ede2, hasCollision, opacity, { roughness: 0.6 });
  const roofMat = material(THREE, 0x3d3a38, hasCollision, opacity, { roughness: 0.95 });
  const doorMat = surfaceMaterial(ctx, 0x6d4c33, 'woodOiled', { detailed: true });
  const glassMat = material(THREE, 0x9cc3df, hasCollision, opacity, { roughness: 0.08, metalness: 0 });
  const plinthMat = material(THREE, 0x9e9a92, hasCollision, opacity, { roughness: 0.95 });

  const plinth = 0.06;
  const bodyW = w - 0.1;
  // The roof overhangs the body front and back.
  const halfD = d / 2 - 0.08;
  const ridge = h - 0.075;
  const thick = 0.05;
  const slope = Math.atan2(ridge - h * 0.8, d / 2);
  const roofLine = (z: number) => ridge - Math.abs(z) * Math.tan(slope);
  // A hair under the roof's underside, so the two never share a plane.
  const eave = roofLine(halfD) - 0.01;
  const peak = ridge - 0.01;

  group.add(mesh(THREE, new THREE.BoxGeometry(bodyW + 0.04, plinth, 2 * halfD + 0.04).translate(0, plinth / 2, 0), plinthMat));

  // The body is the house profile extruded along x.
  const profile = new THREE.Shape();
  profile.moveTo(-halfD, plinth);
  profile.lineTo(halfD, plinth);
  profile.lineTo(halfD, eave);
  profile.lineTo(0, peak);
  profile.lineTo(-halfD, eave);
  profile.closePath();
  const body = new THREE.ExtrudeGeometry(profile, { depth: bodyW, bevelEnabled: false });
  body.rotateY(Math.PI / 2).translate(-bodyW / 2, 0, 0);
  group.add(mesh(THREE, body, bodyMat));

  // Two felt slabs from the ridge to just inside the box's front and back, and a ridge cap.
  const reachZ = d / 2 - thick * Math.sin(slope) - 0.002;
  const slabLen = reachZ / Math.cos(slope);
  const roof = [-1, 1].map((s) => {
    const slab = new THREE.BoxGeometry(w, thick, slabLen).translate(0, thick / 2, slabLen / 2).rotateX(slope);
    if (s < 0) slab.rotateY(Math.PI);
    return slab.translate(0, ridge, 0);
  });
  roof.push(new THREE.BoxGeometry(w, 0.03, 0.1).translate(0, ridge + thick * Math.cos(slope) - 0.005, 0));
  group.add(mesh(THREE, mergeParts(THREE, roof), roofMat));

  const board = 0.07;
  const trim = [
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => new THREE.BoxGeometry(board, eave - plinth, board).translate(sx * (bodyW / 2 - board / 2 + 0.01), (eave + plinth) / 2, sz * (halfD - board / 2 + 0.01)))
    ),
    // Window frame on the front, right of the door.
    new THREE.BoxGeometry(0.56, 0.46, 0.02).translate(bodyW * 0.22, eave * 0.62, halfD + 0.006),
    // Door frame.
    new THREE.BoxGeometry(0.86, 1.68, 0.025).translate(-bodyW * 0.2, plinth + 0.84, halfD + 0.01),
  ];
  group.add(mesh(THREE, mergeParts(THREE, trim), trimMat));

  const door = [
    softBox(THREE, 0.74, 1.6, 0.03, EDGE.wood).translate(-bodyW * 0.2, plinth + 0.8, halfD + 0.03),
    // Ledge and brace.
    ...[0.3, 1.3].map((y) => softBox(THREE, 0.7, 0.08, 0.02, EDGE.wood).translate(-bodyW * 0.2, plinth + y, halfD + 0.05)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, door), doorMat));
  const glass = [
    new THREE.BoxGeometry(0.46, 0.36, 0.01).translate(bodyW * 0.22, eave * 0.62, halfD + 0.02),
  ];
  group.add(mesh(THREE, mergeParts(THREE, glass), glassMat));
  // Glazing bars over the glass.
  const bars = [
    new THREE.BoxGeometry(0.025, 0.36, 0.012).translate(bodyW * 0.22, eave * 0.62, halfD + 0.03),
    new THREE.BoxGeometry(0.46, 0.025, 0.012).translate(bodyW * 0.22, eave * 0.62, halfD + 0.03),
    new THREE.SphereGeometry(0.025, 8, 6).translate(-bodyW * 0.2 + 0.28, plinth + 0.85, halfD + 0.06),
  ];
  group.add(mesh(THREE, mergeParts(THREE, bars), trimMat));
  return group;
}

/**
 * A raised vegetable bed (#1035): timber sides in the item's colour, dark
 * soil, and three rows: lettuces, carrot tops with their shoulders showing,
 * and tomatoes on canes.
 */
export function buildVegetablePatch(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const woodMat = surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true });
  const soilMat = material(THREE, 0x4a3526, hasCollision, opacity, { roughness: 1 });
  const lettuceMat = material(THREE, 0x8bc34a, hasCollision, opacity, { roughness: 0.8 });
  const leafMat = material(THREE, 0x4f8a2f, hasCollision, opacity, { roughness: 0.85 });
  const carrotMat = material(THREE, 0xef6c00, hasCollision, opacity, { roughness: 0.7 });
  const tomatoMat = material(THREE, 0xd32f2f, hasCollision, opacity, { roughness: 0.35 });
  const caneMat = material(THREE, 0xc8a165, hasCollision, opacity, { roughness: 0.9 });

  const rim = h * 0.62;
  const plank = 0.05;
  const sides = [
    ...[-1, 1].map((s) => softBox(THREE, w, rim, plank, EDGE.wood).translate(0, rim / 2, s * (d / 2 - plank / 2))),
    ...[-1, 1].map((s) => softBox(THREE, plank, rim, d - plank * 2, EDGE.wood).translate(s * (w / 2 - plank / 2), rim / 2, 0)),
  ];
  const frame = mesh(THREE, mergeParts(THREE, sides), woodMat);
  group.add(frame);
  const soilY = rim - 0.04;
  const soil = mesh(THREE, new THREE.BoxGeometry(w - plank * 2, soilY, d - plank * 2).translate(0, soilY / 2, 0), soilMat);
  group.add(soil);
  // The bed stays its size while its planting grows (#1122).
  markBedPart(frame, soilY);
  markBedPart(soil, soilY);

  const inner = w - plank * 2 - 0.16;
  const rowZ = [-(d / 2) * 0.55, 0, (d / 2) * 0.55];
  const count = Math.max(3, Math.floor(inner / 0.28) + 1);
  const xs = Array.from({ length: count }, (_, i) => -inner / 2 + (i * inner) / (count - 1));

  const lettuces = xs.flatMap((x, i) => [
    new THREE.SphereGeometry(0.1, 8, 6).scale(1, 0.62, 1).translate(x, soilY + 0.045, rowZ[0]!),
    new THREE.SphereGeometry(0.06, 7, 5).scale(1, 0.8, 1).translate(x + (i % 2 ? 0.02 : -0.02), soilY + 0.085, rowZ[0]!),
  ]);
  group.add(mesh(THREE, mergeParts(THREE, lettuces), lettuceMat));

  const carrotXs = Array.from({ length: count * 2 - 1 }, (_, i) => -inner / 2 + (i * inner) / (count * 2 - 2));
  const leaves: ThreeNS.BufferGeometry[] = [];
  const carrots: ThreeNS.BufferGeometry[] = [];
  for (const x of carrotXs) {
    carrots.push(new THREE.CylinderGeometry(0.022, 0.016, 0.03, 8).translate(x, soilY + 0.012, rowZ[1]!));
    for (const lean of [-0.35, 0, 0.35]) {
      leaves.push(new THREE.ConeGeometry(0.018, 0.14, 4).translate(0, 0.07, 0).rotateZ(lean).rotateY(x * 7).translate(x, soilY + 0.02, rowZ[1]!));
    }
  }
  // An unripe crop (#1122) shows its leaves only.
  if (!ctx.unripe) group.add(mesh(THREE, mergeParts(THREE, carrots), carrotMat));

  const canes: ThreeNS.BufferGeometry[] = [];
  const tomatoes: ThreeNS.BufferGeometry[] = [];
  const caneTop = h - 0.01;
  xs.filter((_, i) => i % 2 === 0).forEach((x, i) => {
    canes.push(new THREE.CylinderGeometry(0.008, 0.008, caneTop - soilY, 5).translate(x, (soilY + caneTop) / 2, rowZ[2]!));
    for (const [dy, dx, dz] of [[0.4, 0.05, 0.03], [0.58, -0.05, -0.03], [0.72, 0.04, -0.04]] as const) {
      const y = soilY + (caneTop - soilY) * dy;
      leaves.push(new THREE.SphereGeometry(0.065, 7, 5).scale(1, 0.7, 1).translate(x - dx, y + 0.03, rowZ[2]! - dz));
      tomatoes.push(new THREE.SphereGeometry(0.028 + 0.006 * ((i + dy * 10) % 2), 8, 6).translate(x + dx, y, rowZ[2]! + dz));
    }
  });
  group.add(mesh(THREE, mergeParts(THREE, canes), caneMat));
  group.add(mesh(THREE, mergeParts(THREE, leaves), leafMat));
  if (!ctx.unripe) group.add(mesh(THREE, mergeParts(THREE, tomatoes), tomatoMat));
  return group;
}

const PIT_STONES = 12;

/**
 * A fire pit (#1035): two staggered courses of stones in the item's colour
 * round an ash bed, a teepee of logs, embers and flames. The flames and
 * embers glow through their emissive only: no light of their own, and they
 * don't move.
 */
export function buildFirePit(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const stoneMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.95 });
  const ashMat = material(THREE, 0x2b2622, hasCollision, opacity, { roughness: 1 });
  const logMat = surfaceMaterial(ctx, 0x5d4030, 'woodOiled');
  const emberMat = material(THREE, 0xff5a1a, hasCollision, opacity, { roughness: 0.8, emissive: 0xff3d00, emissiveIntensity: 0.9 });
  const flameMat = new THREE.MeshStandardMaterial({
    color: hasCollision ? 0xff0000 : 0xffb13b,
    roughness: 0.4,
    emissive: 0xff7a00,
    emissiveIntensity: 1.3,
    transparent: true,
    opacity: hasCollision ? 0.7 : 0.88,
    depthWrite: false,
  });

  const radius = Math.min(w, d) / 2;
  const stoneD = radius * 0.28;
  const ringR = radius - stoneD / 2 - 0.035;
  const course = Math.min(0.17, h * 0.34);
  const stones: ThreeNS.BufferGeometry[] = [];
  for (const layer of [0, 1]) {
    for (let i = 0; i < PIT_STONES; i++) {
      const a = ((i + layer * 0.5) / PIT_STONES) * Math.PI * 2;
      const len = ((2 * Math.PI * ringR) / PIT_STONES) * 0.92;
      // Slightly uneven stones read as rubble, not a machined ring.
      const lift = ((i * 7 + layer * 3) % 5) * 0.004;
      stones.push(
        softBox(THREE, len, course - 0.008 + lift, stoneD, 0.02, { puff: 0.3 })
          .translate(0, layer * course + (course + lift) / 2, ringR)
          .rotateY(a)
      );
    }
  }
  group.add(mesh(THREE, mergeParts(THREE, stones), stoneMat));
  group.add(mesh(THREE, new THREE.CylinderGeometry(ringR - stoneD / 2, ringR - stoneD / 2, 0.04, 20).translate(0, 0.02, 0), ashMat));

  const logTop = course * 1.9;
  const logs = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const foot = ringR * 0.55;
    return rodGeometry(THREE, [Math.cos(a) * foot, 0.06, Math.sin(a) * foot], [Math.cos(a) * 0.03, logTop, Math.sin(a) * 0.03], 0.035, 7);
  });
  group.add(mesh(THREE, mergeParts(THREE, logs), logMat));

  const embers = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4;
    const r = (ringR - stoneD) * (0.2 + 0.08 * (i % 4));
    return new THREE.SphereGeometry(0.03 + 0.01 * (i % 2), 6, 4).scale(1, 0.6, 1).translate(Math.cos(a) * r, 0.05, Math.sin(a) * r);
  });
  const emberMesh = mesh(THREE, mergeParts(THREE, embers), emberMat);
  emberMesh.castShadow = false;
  group.add(emberMesh);

  const flames = [
    [0, 0, 0.11, h - 0.08],
    [0.06, 0.03, 0.07, h * 0.62],
    [-0.05, -0.04, 0.07, h * 0.55],
    [0.01, -0.07, 0.06, h * 0.48],
  ].map(([x, z, r, tall]) => new THREE.ConeGeometry(r!, tall! - 0.08, 7).translate(x!, 0.08 + (tall! - 0.08) / 2, z!));
  const flame = mesh(THREE, mergeParts(THREE, flames), flameMat);
  flame.castShadow = false;
  flame.receiveShadow = false;
  flame.renderOrder = 1;
  group.add(flame);
  return group;
}
