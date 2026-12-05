import { type BuilderContext, EDGE, material, mergeParts, mesh, softBox } from '../builder-utils';
import type * as ThreeNS from 'three';

export function buildFence({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const mat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.9 });

  const railTop = mesh(THREE, new THREE.BoxGeometry(item.width, 0.05, item.depth * 0.4), mat);
  railTop.position.y = item.height * 0.85;
  group.add(railTop);

  const railBottom = mesh(THREE, new THREE.BoxGeometry(item.width, 0.05, item.depth * 0.4), mat);
  railBottom.position.y = item.height * 0.2;
  group.add(railBottom);

  const slatCount = Math.max(4, Math.round(item.width / 0.18));
  const slatGeo = new THREE.BoxGeometry(item.width / slatCount * 0.6, item.height * 0.9, item.depth * 0.3);
  for (let i = 0; i < slatCount; i++) {
    const slat = mesh(THREE, slatGeo, mat);
    slat.position.set(-item.width / 2 + (i + 0.5) * (item.width / slatCount), item.height * 0.5, 0);
    group.add(slat);
  }
  return group;
}

/** Water stands this far below a basin's rim. */
const WATER_BELOW_RIM = 0.01;

/**
 * A hollow rectangular basin — four rim walls round a floor slab — so the
 * water inside is visible from above (#365: a solid box hid it).
 * Returns the inner width and depth.
 */
export function addRectBasin(
  THREE: BuilderContext['THREE'],
  group: ThreeNS.Group,
  item: BuilderContext['item'],
  rim: number,
  floorThickness: number,
  rimMat: ThreeNS.Material,
  floorMat: ThreeNS.Material
): { innerWidth: number; innerDepth: number } {
  const { width, depth, height } = item;
  const innerWidth = Math.max(0, width - rim * 2);
  const innerDepth = Math.max(0, depth - rim * 2);
  const longGeo = new THREE.BoxGeometry(width, height, rim);
  for (const sign of [-1, 1]) {
    const wall = mesh(THREE, longGeo, rimMat);
    wall.position.set(0, height / 2, sign * (depth / 2 - rim / 2));
    group.add(wall);
  }
  const shortGeo = new THREE.BoxGeometry(rim, height, innerDepth);
  for (const sign of [-1, 1]) {
    const wall = mesh(THREE, shortGeo, rimMat);
    wall.position.set(sign * (width / 2 - rim / 2), height / 2, 0);
    group.add(wall);
  }
  const floor = mesh(THREE, new THREE.BoxGeometry(innerWidth, floorThickness, innerDepth), floorMat);
  floor.position.y = floorThickness / 2;
  group.add(floor);
  return { innerWidth, innerDepth };
}

/** Water filling a basin from `floorTop` to just under the rim; null when there's no room. */
export function addBasinWater(
  THREE: BuilderContext['THREE'],
  group: ThreeNS.Group,
  geometryAt: (waterHeight: number) => ThreeNS.BufferGeometry,
  waterMat: ThreeNS.Material,
  floorTop: number,
  rimTop: number
): ThreeNS.Mesh | null {
  const waterHeight = rimTop - WATER_BELOW_RIM - floorTop;
  if (waterHeight <= 0) return null;
  const water = mesh(THREE, geometryAt(waterHeight), waterMat);
  water.position.y = floorTop + waterHeight / 2;
  water.castShadow = false;
  group.add(water);
  return water;
}

export function buildPool({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const tileMat = material(THREE, 0xeceff1, hasCollision, opacity, { roughness: 0.7 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.15,
    metalness: 0,
    transparent: true,
    opacity: 0.7,
  });

  // Coping round the edge; the item colour is the water inside it.
  const rim = Math.min(0.25, item.width * 0.08, item.depth * 0.08);
  const floorThickness = item.height * 0.15;
  const { innerWidth, innerDepth } = addRectBasin(THREE, group, item, rim, floorThickness, tileMat, tileMat);
  addBasinWater(
    THREE,
    group,
    (h) => new THREE.BoxGeometry(innerWidth, h, innerDepth),
    waterMat,
    floorThickness,
    item.height
  );
  return group;
}

export function buildBbq({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const bodyMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.5, metalness: 1 });
  const handleMat = material(THREE, 0x212121, hasCollision, opacity, { roughness: 0.6 });

  // Base on wheels
  const cart = mesh(
    THREE,
    new THREE.BoxGeometry(item.width, item.height * 0.35, item.depth),
    bodyMat
  );
  cart.position.y = item.height * 0.35;
  group.add(cart);
  // Dome lid
  const lid = mesh(
    THREE,
    new THREE.SphereGeometry(item.width * 0.55, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    bodyMat
  );
  lid.position.y = item.height * 0.5;
  group.add(lid);
  // Handle
  const handle = mesh(
    THREE,
    new THREE.CylinderGeometry(0.04, 0.04, item.width * 0.3, 8),
    handleMat
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, item.height * 0.95, item.depth * 0.45);
  group.add(handle);
  // Chimney
  const chimney = mesh(
    THREE,
    new THREE.CylinderGeometry(0.05, 0.05, item.height * 0.2, 8),
    bodyMat
  );
  chimney.position.set(0, item.height * 1.05, 0);
  group.add(chimney);
  return group;
}

export function buildMailbox({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const postMat = material(THREE, 0x5d4037, hasCollision, opacity, { roughness: 0.85 });
  const boxMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.5, metalness: 0 });
  const flagMat = material(THREE, 0xd32f2f, hasCollision, opacity, { roughness: 0.6 });

  const post = mesh(THREE, new THREE.BoxGeometry(0.08, item.height * 0.7, 0.08), postMat);
  post.position.y = item.height * 0.35;
  group.add(post);
  const box = mesh(THREE, new THREE.BoxGeometry(item.width, item.height * 0.28, item.depth), boxMat);
  box.position.y = item.height * 0.83;
  group.add(box);
  // Dome top
  const dome = mesh(
    THREE,
    new THREE.CylinderGeometry(item.depth / 2, item.depth / 2, item.width, 12, 1, false, 0, Math.PI),
    boxMat
  );
  dome.rotation.z = Math.PI / 2;
  dome.position.y = item.height * 0.98;
  group.add(dome);
  const flag = mesh(THREE, new THREE.BoxGeometry(0.04, 0.18, 0.18), flagMat);
  flag.position.set(item.width / 2 + 0.05, item.height * 0.92, 0);
  group.add(flag);
  return group;
}

export function buildBirdbath({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const stoneMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.85 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x4fc3f7, roughness: 0.2, metalness: 0, transparent: true, opacity: 0.85 });

  const base = mesh(THREE, new THREE.CylinderGeometry(item.width * 0.35, item.width * 0.5, item.height * 0.18, 16), stoneMat);
  base.position.y = item.height * 0.09;
  group.add(base);
  const post = mesh(THREE, new THREE.CylinderGeometry(item.width * 0.13, item.width * 0.16, item.height * 0.6, 14), stoneMat);
  post.position.y = item.height * 0.48;
  group.add(post);
  const bowl = mesh(THREE, new THREE.CylinderGeometry(item.width * 0.5, item.width * 0.42, item.height * 0.14, 16), stoneMat);
  bowl.position.y = item.height * 0.85;
  group.add(bowl);
  const water = mesh(THREE, new THREE.CylinderGeometry(item.width * 0.44, item.width * 0.38, 0.02, 16), waterMat);
  water.position.y = item.height * 0.93;
  group.add(water);
  return group;
}

export function buildSteppingStone({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const stoneMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.95 });
  const stone = mesh(
    THREE,
    new THREE.CylinderGeometry(item.width * 0.5, item.width * 0.48, item.height, 14),
    stoneMat
  );
  stone.position.y = item.height / 2;
  group.add(stone);
  return group;
}

export function buildGardenBench({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const woodMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.85 });
  const metalMat = material(THREE, 0x37474f, hasCollision, opacity, { roughness: 0.5, metalness: 1 });

  const seat = mesh(THREE, new THREE.BoxGeometry(item.width, 0.06, item.depth * 0.65), woodMat);
  seat.position.y = item.height * 0.5;
  group.add(seat);
  const back = mesh(THREE, new THREE.BoxGeometry(item.width, item.height * 0.45, 0.06), woodMat);
  back.position.set(0, item.height * 0.72, -item.depth * 0.3);
  group.add(back);
  // Cast-iron legs at both ends.
  for (const sign of [-1, 1] as const) {
    const leg = mesh(THREE, new THREE.BoxGeometry(0.06, item.height * 0.5, item.depth * 0.7), metalMat);
    leg.position.set(sign * (item.width / 2 - 0.05), item.height * 0.25, 0);
    group.add(leg);
  }
  return group;
}

export function buildPicnicTable({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const woodMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.9 });

  const top = mesh(THREE, new THREE.BoxGeometry(item.width, 0.08, item.depth * 0.5), woodMat);
  top.position.y = item.height;
  group.add(top);
  for (const sign of [-1, 1] as const) {
    const bench = mesh(THREE, new THREE.BoxGeometry(item.width, 0.06, item.depth * 0.2), woodMat);
    bench.position.set(0, item.height * 0.55, sign * (item.depth / 2 - item.depth * 0.1));
    group.add(bench);
    const leg = mesh(THREE, new THREE.BoxGeometry(item.width * 0.85, 0.06, 0.06), woodMat);
    leg.position.set(0, item.height * 0.1, sign * (item.depth / 2 - item.depth * 0.1));
    leg.rotation.x = Math.PI / 2;
    group.add(leg);
  }
  // A-frame supports
  for (const sign of [-1, 1] as const) {
    const support = mesh(THREE, new THREE.BoxGeometry(0.08, item.height, item.depth * 0.6), woodMat);
    support.position.set(sign * (item.width / 2 - 0.1), item.height / 2, 0);
    group.add(support);
  }
  return group;
}

export function buildPond({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const rockMat = material(THREE, 0x6d4c41, hasCollision, opacity, { roughness: 0.95 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.15,
    metalness: 0,
    transparent: true,
    opacity: 0.85,
  });

  // A ring of rocks round a shallow bed, hollow so the water shows (#365).
  // Built round, then stretched to the item's depth.
  const outerRadius = item.width / 2;
  // A 12 cm rock rim, but never more than 40 % of a small pond's radius.
  const innerRadius = outerRadius - Math.min(0.12, outerRadius * 0.4);
  const ringShape = new THREE.Shape();
  ringShape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
  ringShape.holes.push(hole);
  const ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: item.height, bevelEnabled: false, curveSegments: 24 });
  ringGeo.rotateX(-Math.PI / 2);
  const ring = mesh(THREE, ringGeo, rockMat);
  ring.scale.z = item.depth / item.width;
  group.add(ring);

  const bedThickness = item.height * 0.2;
  const bed = mesh(THREE, new THREE.CylinderGeometry(innerRadius, innerRadius, bedThickness, 24), rockMat);
  bed.position.y = bedThickness / 2;
  bed.scale.z = item.depth / item.width;
  group.add(bed);

  const water = addBasinWater(
    THREE,
    group,
    (h) => new THREE.CylinderGeometry(innerRadius, innerRadius, h, 24),
    waterMat,
    bedThickness,
    item.height
  );
  if (water) water.scale.z = item.depth / item.width;
  // A handful of cattails poking out
  const stemMat = material(THREE, 0x33691e, hasCollision, opacity, { roughness: 0.9 });
  const bulbMat = material(THREE, 0x4e342e, hasCollision, opacity, { roughness: 0.9 });
  const cattails: ReadonlyArray<readonly [number, number]> = [[0.30, 0.25], [-0.32, -0.20], [0.05, -0.30]];
  for (const [px, pz] of cattails) {
    const stem = mesh(THREE, new THREE.CylinderGeometry(0.015, 0.020, 0.7, 6), stemMat);
    stem.position.set(item.width * px, item.height + 0.35, item.depth * pz);
    group.add(stem);
    const bulb = mesh(THREE, new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), bulbMat);
    bulb.position.set(item.width * px, item.height + 0.7, item.depth * pz);
    group.add(bulb);
  }
  return group;
}

// ---------------------------------------------------------------------------
// Hot tub and car (#621)
// ---------------------------------------------------------------------------

/** The hot tub's acrylic shell and lip, whatever its cladding. */
const SPA_SHELL = 0xe8eef0;
/** Its water, fixed like the pool's tiles: the item's colour is the cladding. */
const SPA_WATER = 0x4fc3d9;
/** Its cladding walls' thickness, and the lip on top of them, metres. */
const SPA_WALL = 0.2;
const SPA_LIP = 0.06;
/** How far the shell lining stands in from the cladding's inner faces: no shared face to z-fight (#276). */
const SPA_LINING_GAP = 0.005;

/**
 * A hot tub (#621): timber-clad walls in the item's colour round a well
 * lined with a pale shell, a lip on top, water a little under it, and four
 * dark headrests in the corners.
 */
export function buildHotTub({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const cladMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.8 });
  const shellMat = material(THREE, hasCollision ? 0xff0000 : SPA_SHELL, hasCollision, opacity, { roughness: 0.3 });
  const padMat = material(THREE, hasCollision ? 0xff0000 : 0x37474f, hasCollision, opacity, { roughness: 0.7 });
  const waterMat = new THREE.MeshStandardMaterial({ color: SPA_WATER, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.75 });

  const t = Math.min(SPA_WALL, w / 4, d / 4);
  const wallH = h - SPA_LIP;
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const floorY = Math.max(0.05, h - 0.7);
  // The cladding: four walls with a batten groove every 15 cm along each face.
  const clad: ThreeNS.BufferGeometry[] = [
    softBox(THREE, w, wallH, t, EDGE.wood).translate(0, wallH / 2, -d / 2 + t / 2),
    softBox(THREE, w, wallH, t, EDGE.wood).translate(0, wallH / 2, d / 2 - t / 2),
    softBox(THREE, t, wallH, innerD, EDGE.wood).translate(-w / 2 + t / 2, wallH / 2, 0),
    softBox(THREE, t, wallH, innerD, EDGE.wood).translate(w / 2 - t / 2, wallH / 2, 0),
    // A plinth under the well, so it has a bottom.
    softBox(THREE, innerW, floorY, innerD, EDGE.wood).translate(0, floorY / 2, 0),
  ];
  group.add(mesh(THREE, mergeParts(THREE, clad), cladMat));

  // The lip round the top, the well's lining and its floor, all in the shell.
  const lineW = innerW - 2 * SPA_LINING_GAP;
  const lineD = innerD - 2 * SPA_LINING_GAP;
  const liningH = wallH - floorY;
  const shell: ThreeNS.BufferGeometry[] = [
    softBox(THREE, w, SPA_LIP, t, 0.015).translate(0, h - SPA_LIP / 2, -d / 2 + t / 2),
    softBox(THREE, w, SPA_LIP, t, 0.015).translate(0, h - SPA_LIP / 2, d / 2 - t / 2),
    softBox(THREE, t, SPA_LIP, innerD, 0.015).translate(-w / 2 + t / 2, h - SPA_LIP / 2, 0),
    softBox(THREE, t, SPA_LIP, innerD, 0.015).translate(w / 2 - t / 2, h - SPA_LIP / 2, 0),
    softBox(THREE, lineW, 0.02, lineD, 0.005).translate(0, floorY + 0.01 + SPA_LINING_GAP, 0),
    ...[-1, 1].map((s) => softBox(THREE, lineW, liningH, 0.01, 0.003).translate(0, floorY + liningH / 2, s * (lineD / 2 - 0.005))),
    ...[-1, 1].map((s) => softBox(THREE, 0.01, liningH, lineD - 0.02, 0.003).translate(s * (lineW / 2 - 0.005), floorY + liningH / 2, 0)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, shell), shellMat));

  // The water, filling the well to 10 cm under the lip.
  const waterTop = h - SPA_LIP - 0.1;
  const water = mesh(THREE, new THREE.BoxGeometry(lineW - 0.02, waterTop - floorY - 0.03, lineD - 0.02), waterMat);
  water.position.y = (waterTop + floorY + 0.03) / 2;
  water.castShadow = false;
  group.add(water);

  // A headrest in each corner, on the lip's inner edge.
  const pads = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => softBox(THREE, 0.24, 0.1, 0.1, 0.03).translate(sx * (innerW / 2 - 0.2), h - SPA_LIP - 0.02, sz * (innerD / 2 - 0.05)))
  );
  group.add(mesh(THREE, mergeParts(THREE, pads), padMat));
  return group;
}

/** A car's tyres, its glass, its bumpers and grille, and the hubcaps. */
const TYRE = 0x1b1b1b;
const CAR_GLASS = 0x22303a;
const CAR_TRIM = 0x2e2e2e;
const HUBCAP = 0xc0c6ca;
/** A car's wheel radius, metres, and its tyre's width. */
const WHEEL_RADIUS = 0.32;
const TYRE_WIDTH = 0.22;
/**
 * A parked car's lamps are off: just enough glow to read as glass by day.
 * They are not lamps (`lib/night-lights`), so the night doesn't light them.
 */
const CAR_LAMP_GLOW = 0.04;

/**
 * A small family car (#621), its length along the item's depth and its
 * bonnet at the front (+z): a body in the item's colour on four wheels, a
 * glasshouse with a roof panel and a pillar each side, bumpers, a grille,
 * headlights and tail lights. Built inside its catalogue box.
 */
export function buildCar({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const paintMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.25, metalness: 0 });
  const glassMat = material(THREE, hasCollision ? 0xff0000 : CAR_GLASS, hasCollision, opacity, { roughness: 0.08, metalness: 0 });
  const trimMat = material(THREE, hasCollision ? 0xff0000 : CAR_TRIM, hasCollision, opacity, { roughness: 0.7 });
  const tyreMat = material(THREE, hasCollision ? 0xff0000 : TYRE, hasCollision, opacity, { roughness: 0.95 });
  const hubMat = material(THREE, hasCollision ? 0xff0000 : HUBCAP, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  const headMat = material(THREE, hasCollision ? 0xff0000 : 0xf5f5f0, hasCollision, opacity, { roughness: 0.1, emissive: 0xfff4d6, emissiveIntensity: CAR_LAMP_GLOW });
  const tailMat = material(THREE, hasCollision ? 0xff0000 : 0xb71c1c, hasCollision, opacity, { roughness: 0.2, emissive: 0x7f0000, emissiveIntensity: CAR_LAMP_GLOW });

  const r = Math.min(WHEEL_RADIUS, h * 0.24);
  const bodyBottom = r * 0.9;
  const beltY = Math.max(bodyBottom + 0.3, h * 0.47);
  const roofY = h - 0.05;
  const front = d / 2;
  const back = -d / 2;
  // The glasshouse, from the back screen's foot to the windscreen's foot.
  const rearFoot = back + d * 0.11;
  const rearTop = back + d * 0.24;
  const frontTop = front - d * 0.4;
  const frontFoot = front - d * 0.24;
  const cabinW = w - 0.2;

  const paint = [
    softBox(THREE, w - 0.04, beltY - bodyBottom, d - 0.06, 0.08).translate(0, (beltY + bodyBottom) / 2, 0),
    // The roof panel over the glasshouse, and the B pillar each side.
    softBox(THREE, cabinW - 0.04, h - roofY, frontTop - rearTop + 0.06, 0.02).translate(0, (roofY + h) / 2, (rearTop + frontTop) / 2),
    softBox(THREE, cabinW + 0.02, roofY - beltY, 0.08, 0.01).translate(0, (roofY + beltY) / 2, (rearTop + frontTop) / 2 - 0.15),
  ];
  group.add(mesh(THREE, mergeParts(THREE, paint), paintMat));

  // The glasshouse: a side profile in (z, y), extruded across the car.
  const profile = new THREE.Shape();
  profile.moveTo(rearFoot, beltY);
  profile.lineTo(frontFoot, beltY);
  profile.lineTo(frontTop, roofY);
  profile.lineTo(rearTop, roofY);
  profile.lineTo(rearFoot, beltY);
  const glasshouse = new THREE.ExtrudeGeometry(profile, { depth: cabinW, bevelEnabled: false });
  // Shape x is the car's z: turn it so, and centre it across the car.
  glasshouse.rotateY(-Math.PI / 2);
  glasshouse.translate(cabinW / 2, 0, 0);
  group.add(mesh(THREE, glasshouse, glassMat));

  // Four wheels, a hubcap on each.
  const wheelX = w / 2 - TYRE_WIDTH / 2 - 0.006;
  const axleZ = d / 2 - d * 0.17;
  const tyres: ThreeNS.BufferGeometry[] = [];
  const hubs: ThreeNS.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      tyres.push(new THREE.CylinderGeometry(r, r, TYRE_WIDTH, 24).rotateZ(Math.PI / 2).translate(sx * wheelX, r, sz * axleZ));
      hubs.push(new THREE.CylinderGeometry(r * 0.6, r * 0.6, TYRE_WIDTH + 0.01, 16).rotateZ(Math.PI / 2).translate(sx * wheelX, r, sz * axleZ));
    }
  }
  group.add(mesh(THREE, mergeParts(THREE, tyres), tyreMat));
  group.add(mesh(THREE, mergeParts(THREE, hubs), hubMat));

  // Bumpers at both ends and the grille between the headlights.
  const bumperY = bodyBottom + 0.08;
  const trim = [
    softBox(THREE, w - 0.06, 0.14, 0.06, 0.02).translate(0, bumperY, front - 0.03),
    softBox(THREE, w - 0.06, 0.14, 0.06, 0.02).translate(0, bumperY, back + 0.03),
    softBox(THREE, w * 0.36, 0.12, 0.02, 0.005).translate(0, beltY - 0.14, front - 0.035),
  ];
  group.add(mesh(THREE, mergeParts(THREE, trim), trimMat));
  const lampY = beltY - 0.12;
  const heads = [-1, 1].map((s) => softBox(THREE, 0.32, 0.1, 0.02, 0.008).translate(s * (w / 2 - 0.3), lampY, front - 0.035));
  group.add(mesh(THREE, mergeParts(THREE, heads), headMat));
  const tails = [-1, 1].map((s) => softBox(THREE, 0.3, 0.1, 0.02, 0.008).translate(s * (w / 2 - 0.28), lampY, back + 0.035));
  group.add(mesh(THREE, mergeParts(THREE, tails), tailMat));
  return group;
}
