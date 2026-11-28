import { fitHungDecor, mountBand } from '../../lib/mount-band';
import { arcLampBase, arcLampShade } from '../../lib/night-lights';
import { FLOOR_HEIGHT_METERS } from '../../lib/types';
import { type BuilderContext, type ThreeModule, EDGE, material, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/*
 * Catalogue II (#1035): decor and lighting. Every item faces its local +z
 * and stays inside its catalogue box; the hung ones inside `mountBand`.
 * Bulbs sit where lib/night-lights.ts puts their pooled light.
 */

type Point = readonly [number, number, number];

/**
 * A round rod from `from` to `to`, as an indexed cylinder (so `mergeParts`
 * takes it). Shared with builders-garden-ii.ts.
 */
export function rodGeometry(THREE: ThreeModule, from: Point, to: Point, radius: number, segments = 8): ThreeNS.BufferGeometry {
  const [ax, ay, az] = from;
  const [bx, by, bz] = to;
  const length = Math.hypot(bx - ax, by - ay, bz - az);
  // Along +z first, then turned to face the far end.
  const rod = new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(Math.PI / 2);
  const dir = new THREE.Vector3(bx - ax, by - ay, bz - az).normalize();
  const up = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Matrix4().lookAt(new THREE.Vector3(bx, by, bz), new THREE.Vector3(ax, ay, az), up);
  rod.applyMatrix4(turn);
  return rod.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
}

/** A ring of round section (a torus) lying flat, from a lathe: the runtime has no TorusGeometry. */
export function ringGeometry(THREE: ThreeModule, radius: number, tube: number, segments = 32): ThreeNS.BufferGeometry {
  const profile = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return new THREE.Vector2(radius + Math.cos(a) * tube, Math.sin(a) * tube);
  });
  return new THREE.LatheGeometry(profile, segments);
}

// Clear of the walkthrough ceiling plate and the upper floor's plane, as the pendant's canopy (#359).
const CANOPY_GAP = 0.015;
const CHANDELIER_ARMS = 6;
/** Below this drop the chandelier is drawn at it and squashed to fit, so no part pokes below its band. */
const CHANDELIER_MIN_MODEL_DROP = 0.8;

/**
 * A candle chandelier hung from the storey's ceiling on a chain (#1035): a
 * turned brass stem, six arms with candle cups and flame bulbs, glass drops
 * under the arms. The bulbs sit 30 % up the drop, where night-lights puts
 * the pooled light.
 */
export function buildChandelier(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity, storeyHeight } = ctx;
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  const candleMat = material(THREE, 0xf7f1e1, hasCollision, opacity, { roughness: 0.6 });
  const flameMat = material(THREE, 0xfff4c2, hasCollision, opacity, { roughness: 0.2, emissive: 0xffd27a, emissiveIntensity: 0.7 });
  const glassMat = material(THREE, 0xe8f3ff, hasCollision, opacity, { roughness: 0.05, metalness: 0, emissive: 0xfff1d0, emissiveIntensity: 0.12 });

  const ceiling = storeyHeight ?? FLOOR_HEIGHT_METERS;
  const band = mountBand(item, ceiling);
  // Modelled at a drop its glass and arms fit in, then squashed into a short band.
  const drop = Math.max(band.top - band.bottom, CHANDELIER_MIN_MODEL_DROP);
  const hung = new THREE.Group();
  hung.position.y = band.bottom;
  hung.scale.y = Math.max(band.top - band.bottom, 1e-3) / drop;
  group.add(hung);

  const reach = Math.min(item.width, item.depth) / 2 - 0.04;
  const bulbY = drop * 0.3;
  const cupTop = bulbY - Math.min(0.1, drop * 0.11);
  const armY = cupTop - Math.min(0.035, drop * 0.04);
  const canopyHeight = Math.min(0.04, drop * 0.06);
  const canopyGap = Math.min(CANOPY_GAP, drop * 0.03);
  const stemTop = drop * 0.55;

  // The turned stem: a lathe profile from the finial up to the chain's ring.
  const stem = new THREE.LatheGeometry(
    [
      [0, 0], [0.025, drop * 0.02], [0.04, drop * 0.07], [0.02, drop * 0.12], [0.03, armY - 0.02],
      [0.07, armY], [0.03, armY + 0.03], [0.045, drop * 0.42], [0.02, stemTop - 0.02], [0, stemTop],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    12
  );
  const frame: ThreeNS.BufferGeometry[] = [stem];
  frame.push(
    new THREE.CylinderGeometry(0.07, 0.06, canopyHeight, 16).translate(0, drop - canopyGap - canopyHeight / 2, 0),
    rodGeometry(THREE, [0, stemTop, 0], [0, drop - canopyGap - canopyHeight, 0], 0.008, 6),
    ringGeometry(THREE, reach * 0.55, 0.008, 24).translate(0, armY + 0.02, 0)
  );
  const cups: ThreeNS.BufferGeometry[] = [];
  const candles: ThreeNS.BufferGeometry[] = [];
  const flames: ThreeNS.BufferGeometry[] = [];
  const drops: ThreeNS.BufferGeometry[] = [];
  for (let i = 0; i < CHANDELIER_ARMS; i++) {
    const a = (i / CHANDELIER_ARMS) * Math.PI * 2;
    const at = (r: number, y: number): Point => [Math.cos(a) * r, y, Math.sin(a) * r];
    const tip = reach - 0.03;
    // An S-arm: out and down from the stem, then up into the cup.
    frame.push(rodGeometry(THREE, at(0.05, armY + 0.03), at(tip * 0.6, armY - 0.03), 0.009, 6));
    frame.push(rodGeometry(THREE, at(tip * 0.6, armY - 0.03), at(tip, armY), 0.009, 6));
    const [cx, , cz] = at(tip, 0);
    cups.push(new THREE.CylinderGeometry(0.03, 0.018, cupTop - armY, 10).translate(cx, (armY + cupTop) / 2, cz));
    const candleTop = bulbY - 0.02;
    candles.push(new THREE.CylinderGeometry(0.012, 0.012, candleTop - cupTop, 8).translate(cx, (cupTop + candleTop) / 2, cz));
    flames.push(new THREE.SphereGeometry(0.018, 8, 6).scale(1, 1.5, 1).translate(cx, bulbY, cz));
    // A glass drop under each arm's bend.
    const [dx, , dz] = at(tip * 0.6, 0);
    drops.push(new THREE.ConeGeometry(0.018, 0.06, 6).rotateX(Math.PI).translate(dx, armY - 0.08, dz));
    drops.push(new THREE.SphereGeometry(0.01, 6, 4).translate(dx, armY - 0.045, dz));
  }
  hung.add(mesh(THREE, mergeParts(THREE, [...frame, ...cups]), frameMat));
  hung.add(mesh(THREE, mergeParts(THREE, candles), candleMat));
  const flame = mesh(THREE, mergeParts(THREE, flames), flameMat);
  flame.castShadow = false;
  hung.add(flame);
  hung.add(mesh(THREE, mergeParts(THREE, drops), glassMat));
  return group;
}

/**
 * A wall light (#1035): a round backplate on the wall, a curved arm and an
 * upturned glass shade with its bulb 60 % up, hung where `fitHungDecor`
 * says, like the wall clock.
 */
export function buildWallLight({ THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  const { mount, height } = fitHungDecor(authored, storeyHeight);
  const group = new THREE.Group();
  const metalMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  const shadeMat = material(THREE, 0xfff6e0, hasCollision, opacity, {
    roughness: 0.5,
    emissive: 0xffe2a8,
    emissiveIntensity: 0.3,
    side: THREE.DoubleSide,
  });
  const bulbMat = material(THREE, 0xfff8c0, hasCollision, opacity, { roughness: 0.1, emissive: 0xfff066, emissiveIntensity: 0.6 });

  const hung = new THREE.Group();
  hung.position.y = mount;
  group.add(hung);

  const back = -authored.depth / 2;
  const plateR = Math.min(authored.width * 0.3, height * 0.2);
  const shadeH = height * 0.45;
  // The shade stands off the wall on its arm.
  const shadeTop = Math.min(authored.width / 2 - 0.005, authored.depth * 0.32);
  const shadeZ = authored.depth / 2 - shadeTop - 0.005;
  const bulbY = height * 0.6;
  const shadeBottom = height - shadeH;
  const metal = [
    new THREE.CylinderGeometry(plateR, plateR, 0.02, 20).rotateX(Math.PI / 2).translate(0, plateR, back + 0.01),
    rodGeometry(THREE, [0, plateR, back + 0.02], [0, shadeBottom * 0.85, shadeZ * 0.4], 0.01, 6),
    rodGeometry(THREE, [0, shadeBottom * 0.85, shadeZ * 0.4], [0, shadeBottom, shadeZ], 0.01, 6),
    new THREE.CylinderGeometry(0.03, 0.02, 0.03, 12).translate(0, shadeBottom + 0.015, shadeZ),
  ];
  hung.add(mesh(THREE, mergeParts(THREE, metal), metalMat));
  const shade = mesh(THREE, new THREE.CylinderGeometry(shadeTop, shadeTop * 0.45, shadeH, 16, 1, true), shadeMat);
  shade.position.set(0, height - shadeH / 2, shadeZ);
  hung.add(shade);
  const bulb = mesh(THREE, new THREE.SphereGeometry(Math.min(0.035, shadeTop * 0.5), 10, 8), bulbMat);
  bulb.position.set(0, bulbY, shadeZ);
  bulb.castShadow = false;
  hung.add(bulb);
  return group;
}

/** Points along a curve, for a bent tube drawn as straight rods. */
function rodsAlong(THREE: ThreeModule, points: readonly Point[], radius: number): ThreeNS.BufferGeometry[] {
  return points.slice(1).map((point, index) => rodGeometry(THREE, points[index]!, point, radius, 8));
}

/**
 * An arc floor lamp (#1035): a marble base at one end of the box, a steel
 * arc over to a dome shade hanging at the other. The bulb is 90 % up, where
 * night-lights puts the pooled light (under the shade, `arcLampShade`).
 */
export function buildArcFloorLamp(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const group = new THREE.Group();
  const steelMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.25, metalness: 1 });
  const marbleMat = surfaceMaterial(ctx, 0xeceae4, 'ceramic');
  const shadeMat = material(THREE, 0xf2f2f2, hasCollision, opacity, {
    roughness: 0.4,
    metalness: 0,
    emissive: 0xfff2c8,
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  const bulbMat = material(THREE, 0xfff8c0, hasCollision, opacity, { roughness: 0.1, emissive: 0xfff066, emissiveIntensity: 0.6 });

  // Shared with lib/night-lights, which puts the pooled light under the shade.
  const { radius: baseR, x: baseX } = arcLampBase(item);
  const { radius: shadeR, x: shadeX } = arcLampShade(item);
  const baseH = item.height * 0.03;
  const top = item.height - 0.02;
  const shadeH = item.height * 0.09;
  const shadeTop = top - 0.05;

  const base = mesh(THREE, new THREE.CylinderGeometry(baseR * 0.92, baseR, baseH, 24), marbleMat);
  base.position.set(baseX, baseH / 2, 0);
  group.add(base);

  // A quarter ellipse from the base up and over, then a short drop to the shade.
  const steps = 14;
  const arc: Point[] = Array.from({ length: steps + 1 }, (_, i) => {
    const t = ((i / steps) * Math.PI) / 2;
    return [baseX + (shadeX - baseX) * (1 - Math.cos(t)), baseH + (top - baseH) * Math.sin(t), 0];
  });
  arc.push([shadeX, shadeTop, 0]);
  group.add(mesh(THREE, mergeParts(THREE, rodsAlong(THREE, arc, 0.014)), steelMat));

  const shade = mesh(THREE, new THREE.SphereGeometry(shadeR, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), shadeMat);
  shade.scale.y = shadeH / shadeR;
  shade.position.set(shadeX, shadeTop - shadeH, 0);
  group.add(shade);
  const bulb = mesh(THREE, new THREE.SphereGeometry(0.04, 10, 8), bulbMat);
  bulb.position.set(shadeX, item.height * 0.9, 0);
  bulb.castShadow = false;
  group.add(bulb);
  return group;
}

/** White keys on an 88-key piano, and where the black ones fall in each octave from A. */
const WHITE_KEYS = 52;
const BLACK_AFTER = [true, false, true, true, false, true, true];

/**
 * An upright piano (#1035): lacquered case, cheeks to the floor, a keybed
 * with 52 white and 36 black keys, a music desk with a sheet on it and
 * three brass pedals. Keyboard on +z.
 */
export function buildUprightPiano(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const caseMat = surfaceMaterial(ctx, baseColor, 'woodLacquered', { detailed: true });
  const ivoryMat = material(THREE, 0xf7f4ec, hasCollision, opacity, { roughness: 0.35 });
  const ebonyMat = material(THREE, 0x151515, hasCollision, opacity, { roughness: 0.3 });
  const brassMat = material(THREE, 0xc9a227, hasCollision, opacity, { roughness: 0.3, metalness: 1 });

  const back = -d / 2;
  const caseDepth = d * 0.56;
  const keyY = h * 0.58;
  const inner = w - 0.12;
  const lid = 0.03;
  const body = [
    // Upper case and lid.
    softBox(THREE, w, h - lid, caseDepth, EDGE.wood).translate(0, (h - lid) / 2, back + caseDepth / 2),
    softBox(THREE, w, lid, caseDepth + 0.02, EDGE.wood).translate(0, h - lid / 2, back + caseDepth / 2),
    // Lower front, set back under the keys.
    softBox(THREE, inner, keyY - 0.04, d * 0.74, EDGE.wood).translate(0, (keyY - 0.04) / 2, back + (d * 0.74) / 2),
    // Cheeks either side of the keys, down to the floor.
    ...[-1, 1].map((s) => softBox(THREE, 0.06, keyY + 0.08, d, EDGE.wood).translate(s * (w / 2 - 0.03), (keyY + 0.08) / 2, 0)),
    // Keybed and the fallboard housing behind the keys.
    softBox(THREE, inner, 0.04, d - caseDepth, EDGE.wood).translate(0, keyY - 0.02, d / 2 - (d - caseDepth) / 2),
    softBox(THREE, inner, 0.09, 0.09, EDGE.wood).translate(0, keyY + 0.075, back + caseDepth + 0.045),
    // Music desk ledge.
    softBox(THREE, inner * 0.7, 0.02, 0.05, EDGE.wood).translate(0, keyY + 0.2, back + caseDepth + 0.025),
  ];
  group.add(mesh(THREE, mergeParts(THREE, body), caseMat));

  const keyDepth = d - caseDepth - 0.1;
  const keyZ = d / 2 - 0.005 - keyDepth / 2;
  const keyW = inner / WHITE_KEYS;
  const whites = Array.from({ length: WHITE_KEYS }, (_, i) =>
    new THREE.BoxGeometry(keyW * 0.92, 0.022, keyDepth).translate(-inner / 2 + (i + 0.5) * keyW, keyY + 0.011, keyZ)
  );
  // The sheet on the desk, leaning back against the case.
  whites.push(new THREE.BoxGeometry(0.42, 0.28, 0.004).rotateX(-0.12).translate(0, keyY + 0.35, back + caseDepth + 0.03));
  group.add(mesh(THREE, mergeParts(THREE, whites), ivoryMat));
  const blacks: ThreeNS.BufferGeometry[] = [];
  for (let i = 0; i < WHITE_KEYS - 1; i++) {
    if (!BLACK_AFTER[i % 7]) continue;
    blacks.push(new THREE.BoxGeometry(keyW * 0.55, 0.02, keyDepth * 0.6).translate(-inner / 2 + (i + 1) * keyW, keyY + 0.032, keyZ - keyDepth * 0.2));
  }
  group.add(mesh(THREE, mergeParts(THREE, blacks), ebonyMat));

  const pedalZ = back + d * 0.74 + 0.04;
  const pedals = [-0.08, 0, 0.08].map((x) => softBox(THREE, 0.035, 0.015, 0.09, 0.004).translate(x, 0.06, pedalZ));
  group.add(mesh(THREE, mergeParts(THREE, pedals), brassMat));
  return group;
}

/**
 * An aquarium on its cabinet (#1035): the tank's water glows faintly blue
 * through its emissive (never a light of its own), with gravel, weed, a
 * rock and three fish inside. Still: nothing runs per frame.
 */
export function buildAquarium(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const woodMat = surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true });
  const trimMat = material(THREE, 0x1f1f1f, hasCollision, opacity, { roughness: 0.4 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: hasCollision ? 0xff0000 : 0x5cc3f0,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: hasCollision ? 0.5 : 0.45,
    emissive: 0x1e88e5,
    emissiveIntensity: 0.6,
    depthWrite: false,
  });
  const gravelMat = material(THREE, 0xd6c29a, hasCollision, opacity, { roughness: 0.95 });
  const weedMat = material(THREE, 0x3f9b4a, hasCollision, opacity, { roughness: 0.8 });
  const rockMat = material(THREE, 0x7a7266, hasCollision, opacity, { roughness: 0.9 });
  const fishMat = material(THREE, 0xff7a00, hasCollision, opacity, { roughness: 0.5, emissive: 0xff6a00, emissiveIntensity: 0.35 });

  const standH = h * 0.55;
  const tankH = h - standH - 0.03;
  const tankBase = standH + 0.02;
  const stand = [
    softBox(THREE, w, standH, d - 0.02, EDGE.wood).translate(0, standH / 2, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, stand), woodMat));

  // Two doors and a top rim and lid in black trim; the doors stand proud of the front.
  const trims = [
    ...[-1, 1].map((s) => softBox(THREE, w / 2 - 0.05, standH - 0.1, 0.012, 0.003).translate(s * (w / 4), standH / 2, d / 2 - 0.006)),
    new THREE.BoxGeometry(w, 0.02, d).translate(0, standH + 0.01, 0),
    new THREE.BoxGeometry(w, 0.03, d).translate(0, h - 0.015, 0),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.BoxGeometry(0.015, tankH, 0.015).translate(sx * (w / 2 - 0.0075), tankBase + tankH / 2, sz * (d / 2 - 0.0075)))),
  ];
  group.add(mesh(THREE, mergeParts(THREE, trims), trimMat));

  const gravelH = 0.04;
  group.add(mesh(THREE, new THREE.BoxGeometry(w - 0.03, gravelH, d - 0.03).translate(0, tankBase + gravelH / 2, 0), gravelMat));
  const rock = mesh(THREE, new THREE.SphereGeometry(0.07, 7, 5).scale(1.4, 0.8, 1).translate(w * 0.22, tankBase + gravelH + 0.03, -d * 0.1), rockMat);
  group.add(rock);
  const weed = [-0.36, -0.28, -0.2, 0.32].map((x, i) => {
    const tall = tankH * (0.55 + 0.1 * (i % 3));
    return new THREE.ConeGeometry(0.025, tall, 5).translate(x * w, tankBase + gravelH + tall / 2, (i % 2 ? 1 : -1) * d * 0.15);
  });
  group.add(mesh(THREE, mergeParts(THREE, weed), weedMat));
  const fish = (
    [
      [-0.1, 0.55, 0.05, 0.4],
      [0.12, 0.35, -0.06, -0.5],
      [0.02, 0.72, 0.08, 2.9],
    ] as const
  ).flatMap(([x, y, z, yaw]) => {
    const at = (gx: number) => new THREE.Vector3(x * w + Math.cos(yaw) * gx, tankBase + tankH * y, z * d - Math.sin(yaw) * gx);
    const body = at(0);
    const tail = at(-0.045);
    return [
      new THREE.SphereGeometry(0.03, 8, 6).scale(1.4, 0.8, 0.45).rotateY(yaw).translate(body.x, body.y, body.z),
      new THREE.ConeGeometry(0.02, 0.03, 4).rotateZ(Math.PI / 2).scale(1, 1, 0.3).rotateY(yaw).translate(tail.x, tail.y, tail.z),
    ];
  });
  const fishMesh = mesh(THREE, mergeParts(THREE, fish), fishMat);
  fishMesh.castShadow = false;
  group.add(fishMesh);

  // Its top stays clear of the lid's underside.
  const water = mesh(THREE, new THREE.BoxGeometry(w - 0.02, tankH - 0.03, d - 0.02), waterMat);
  water.position.y = tankBase + (tankH - 0.03) / 2;
  water.castShadow = false;
  // After the fish and the weed, so they show through it.
  water.renderOrder = 1;
  group.add(water);
  return group;
}

/**
 * A hi-fi (#1035): two tower speakers either side of a low rack carrying
 * an amplifier and a turntable. Drivers face +z.
 */
export function buildHifiSpeakers(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const cabinetMat = surfaceMaterial(ctx, baseColor, 'woodLacquered', { detailed: true });
  const coneMat = material(THREE, 0x161616, hasCollision, opacity, { roughness: 0.75 });
  const silverMat = material(THREE, 0xc7ccd1, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  const vinylMat = material(THREE, 0x0d0d0d, hasCollision, opacity, { roughness: 0.25 });
  const labelMat = material(THREE, 0xc62828, hasCollision, opacity, { roughness: 0.6 });

  const towerW = Math.min(0.26, w * 0.2);
  const towerD = d - 0.04;
  const towerX = w / 2 - towerW / 2;
  const front = towerD / 2;
  const rackW = w - towerW * 2 - 0.1;
  const rackH = h * 0.45;
  const cabinets = [
    ...[-1, 1].map((s) => softBox(THREE, towerW, h - 0.02, towerD, EDGE.wood).translate(s * towerX, (h - 0.02) / 2, 0)),
    softBox(THREE, rackW, rackH, towerD - 0.02, EDGE.wood).translate(0, rackH / 2, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, cabinets), cabinetMat));

  const driver = (x: number, y: number, r: number) =>
    new THREE.CylinderGeometry(r, r * 0.8, 0.02, 20).rotateX(Math.PI / 2).translate(x, y, front + 0.008);
  const cones: ThreeNS.BufferGeometry[] = [];
  const rings: ThreeNS.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * towerX;
    for (const [y, r] of [[h * 0.84, 0.03], [h * 0.6, towerW * 0.33], [h * 0.3, towerW * 0.33]] as const) {
      cones.push(driver(x, y, r));
      rings.push(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.008, 20).rotateX(Math.PI / 2).translate(x, y, front + 0.002));
    }
  }
  group.add(mesh(THREE, mergeParts(THREE, cones), coneMat));

  // The amplifier's fascia and knobs, and the turntable on the rack.
  const ttW = Math.min(rackW - 0.04, 0.44);
  const ttD = towerD - 0.04;
  const ttH = 0.07;
  const silver = [
    ...rings,
    new THREE.BoxGeometry(rackW - 0.06, rackH * 0.28, 0.01).translate(0, rackH * 0.72, (towerD - 0.02) / 2 + 0.004),
    ...[-0.12, 0, 0.12].map((x) =>
      new THREE.CylinderGeometry(0.018, 0.018, 0.02, 12).rotateX(Math.PI / 2).translate(x * (rackW / 0.6), rackH * 0.72, (towerD - 0.02) / 2 + 0.015)
    ),
    softBox(THREE, ttW, ttH, ttD, 0.006).translate(0, rackH + ttH / 2, 0),
    rodGeometry(THREE, [ttW / 2 - 0.05, rackH + ttH + 0.03, -ttD / 2 + 0.06], [ttW * 0.12, rackH + ttH + 0.025, ttD * 0.15], 0.005, 6),
    new THREE.CylinderGeometry(0.015, 0.015, 0.03, 10).translate(ttW / 2 - 0.05, rackH + ttH + 0.015, -ttD / 2 + 0.06),
  ];
  group.add(mesh(THREE, mergeParts(THREE, silver), silverMat));
  const platterR = Math.min(ttD / 2 - 0.02, ttW / 2 - 0.08);
  const record = mesh(THREE, new THREE.CylinderGeometry(platterR, platterR, 0.012, 32).translate(-0.04, rackH + ttH + 0.006, 0), vinylMat);
  group.add(record);
  group.add(mesh(THREE, new THREE.CylinderGeometry(platterR * 0.33, platterR * 0.33, 0.002, 20).translate(-0.04, rackH + ttH + 0.013, 0), labelMat));
  return group;
}

/**
 * A potted cactus (#1035): a ribbed column with two arms and a flower on
 * top, in a terracotta pot in the item's colour. The greens are fixed, so
 * a theme recolours the pot and not the plant.
 */
export function buildCactus({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const { width: w, height: h } = item;
  const group = new THREE.Group();
  const potMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.85 });
  const soilMat = material(THREE, 0x4e3b2a, hasCollision, opacity, { roughness: 1 });
  const greenMat = material(THREE, 0x4f8a3c, hasCollision, opacity, { roughness: 0.7 });
  const flowerMat = material(THREE, 0xff6f9c, hasCollision, opacity, { roughness: 0.6 });

  const potR = w * 0.43;
  const potH = h * 0.28;
  const pot = [
    new THREE.CylinderGeometry(potR * 0.95, potR * 0.75, potH * 0.85, 16).translate(0, (potH * 0.85) / 2, 0),
    new THREE.CylinderGeometry(potR, potR, potH * 0.18, 16).translate(0, potH * 0.91, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, pot), potMat));
  group.add(mesh(THREE, new THREE.CylinderGeometry(potR * 0.88, potR * 0.88, 0.01, 16).translate(0, potH * 0.97, 0), soilMat));

  // Eight-sided segments read as ribs at this size.
  const r = w * 0.2;
  const columnTop = h - r;
  const armR = r * 0.62;
  const reach = w / 2 - armR - 0.005;
  const green: ThreeNS.BufferGeometry[] = [
    new THREE.CylinderGeometry(r, r * 1.05, columnTop - potH * 0.9, 8).translate(0, (columnTop + potH * 0.9) / 2, 0),
    new THREE.SphereGeometry(r, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, columnTop, 0),
  ];
  for (const [side, y0, rise] of [[1, 0.45, 0.22], [-1, 0.58, 0.14]] as const) {
    const y = potH + (columnTop - potH) * y0;
    const top = Math.min(columnTop - 0.04, y + h * rise);
    green.push(
      new THREE.CylinderGeometry(armR, armR, reach, 8).rotateZ(Math.PI / 2).translate((side * reach) / 2, y, 0),
      new THREE.CylinderGeometry(armR, armR, top - y, 8).translate(side * reach, (y + top) / 2, 0),
      new THREE.SphereGeometry(armR, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(side * reach, top, 0),
      new THREE.SphereGeometry(armR, 8, 6).translate(side * reach, y, 0)
    );
  }
  group.add(mesh(THREE, mergeParts(THREE, green), greenMat));
  const flower = [0, 1, 2, 3, 4].map((i) => {
    const a = (i / 5) * Math.PI * 2;
    return new THREE.SphereGeometry(r * 0.28, 6, 4).scale(1, 0.5, 1).translate(Math.cos(a) * r * 0.3, h - r * 0.12, Math.sin(a) * r * 0.3);
  });
  group.add(mesh(THREE, mergeParts(THREE, flower), flowerMat));
  return group;
}

const PALM_STEMS: ReadonlyArray<{ x: number; z: number; top: number; fronds: number; turn: number }> = [
  { x: 0.03, z: 0.02, top: 0.9, fronds: 8, turn: 0 },
  { x: -0.05, z: 0.04, top: 0.76, fronds: 7, turn: 0.5 },
  { x: 0.02, z: -0.05, top: 0.62, fronds: 6, turn: 1.1 },
];

/**
 * An indoor palm (#1035): three slim stems out of a ceramic planter in the
 * item's colour, each crowned with arching fronds that taper to a point.
 */
export function buildIndoorPalm({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const { width: w, height: h } = item;
  const group = new THREE.Group();
  const potMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.25 });
  const soilMat = material(THREE, 0x4e3b2a, hasCollision, opacity, { roughness: 1 });
  const stemMat = material(THREE, 0x7d6b3d, hasCollision, opacity, { roughness: 0.9 });
  const leafMat = material(THREE, 0x3d8b3a, hasCollision, opacity, { roughness: 0.75, side: THREE.DoubleSide });

  const potR = w * 0.27;
  const potH = h * 0.22;
  group.add(mesh(THREE, new THREE.CylinderGeometry(potR, potR * 0.8, potH, 20).translate(0, potH / 2, 0), potMat));
  group.add(mesh(THREE, new THREE.CylinderGeometry(potR * 0.92, potR * 0.92, 0.01, 20).translate(0, potH - 0.01, 0), soilMat));

  const stems: ThreeNS.BufferGeometry[] = [];
  const leaves: ThreeNS.BufferGeometry[] = [];
  const reach = w / 2 - 0.02;
  for (const stem of PALM_STEMS) {
    const top = h * stem.top;
    stems.push(rodGeometry(THREE, [stem.x * 0.3, potH - 0.01, stem.z * 0.3], [stem.x, top, stem.z], 0.013, 6));
    const base = Math.hypot(stem.x, stem.z);
    const len1 = (reach - base) * 0.55;
    const len2 = (reach - base) * 0.45;
    for (let i = 0; i < stem.fronds; i++) {
      const yaw = stem.turn + (i / stem.fronds) * Math.PI * 2;
      // Out and up, then over and down to a point: two flat blades along +x, turned to the frond's heading.
      const rise = 0.4 + 0.15 * (i % 2);
      const blade1 = new THREE.BoxGeometry(len1 / Math.cos(rise), 0.006, 0.12)
        .translate(len1 / Math.cos(rise) / 2, 0, 0)
        .rotateZ(rise);
      const tipStartY = len1 * Math.tan(rise);
      const fall = 0.75;
      const blade2 = new THREE.ConeGeometry(0.06, len2 / Math.cos(fall), 4)
        .rotateZ(-Math.PI / 2)
        .scale(1, 0.12, 1)
        .translate(len2 / Math.cos(fall) / 2, 0, 0)
        .rotateZ(-fall)
        .translate(len1, tipStartY, 0);
      for (const blade of [blade1, blade2]) leaves.push(blade.rotateY(yaw).translate(stem.x, top, stem.z));
    }
  }
  group.add(mesh(THREE, mergeParts(THREE, stems), stemMat));
  group.add(mesh(THREE, mergeParts(THREE, leaves), leafMat));
  return group;
}
