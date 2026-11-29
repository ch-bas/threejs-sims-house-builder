import { type BuilderContext, EDGE, material, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/**
 * The hearth and structure pieces of Catalogue II (#1034): a fireplace, a
 * wood-burning stove, a column and a folding room divider. The fire in the
 * fireplace and the stove is an emissive material only; the light it gives
 * at night comes from the shared lamp pool (`lib/night-lights.ts`), which
 * also dims the flames when the walker puts the fire out in EXPLORE
 * (`three/night-glow.ts` glows every emissive part of a lit item).
 */

type ThreeModule = BuilderContext['THREE'];

/** A soft-edged box `w` × `h` × `d` moved to (x, y, z): one part for `mergeParts`. */
function part(THREE: ThreeModule, w: number, h: number, d: number, x: number, y: number, z: number, edge: number = EDGE.wood): ThreeNS.BufferGeometry {
  const geo = softBox(THREE, w, h, d, edge);
  geo.translate(x, y, z);
  return geo;
}

/** The flames' glow by day; at night `three/night-glow.ts` raises it with the lamps. */
const FIRE_GLOW = 1.4;

function fireMaterial(THREE: ThreeModule, hasCollision: boolean, opacity: number): ThreeNS.MeshStandardMaterial {
  return material(THREE, 0xffa040, hasCollision, opacity, { emissive: 0xff6a10, emissiveIntensity: FIRE_GLOW, roughness: 1 });
}

/** A low-poly fire: three flame cones of different heights over two crossed logs, centred on (x, z), on y = `base`. */
function addFire(THREE: ThreeModule, group: ThreeNS.Group, ctx: BuilderContext, x: number, base: number, z: number, scale: number): void {
  const { hasCollision, opacity } = ctx;
  const logMat = material(THREE, 0x5a3a22, hasCollision, opacity, { roughness: 0.95 });
  const logs: ThreeNS.BufferGeometry[] = [];
  for (const turn of [0.35, -0.35]) {
    const log = new THREE.CylinderGeometry(0.035 * scale, 0.04 * scale, 0.36 * scale, 7);
    log.rotateZ(Math.PI / 2);
    log.rotateY(turn);
    log.translate(x, base + 0.04 * scale, z);
    logs.push(log);
  }
  group.add(mesh(THREE, mergeParts(THREE, logs), logMat));
  const flames: ThreeNS.BufferGeometry[] = [];
  for (const [dx, h, r] of [[-0.07, 0.2, 0.05], [0.0, 0.3, 0.065], [0.08, 0.17, 0.045]] as const) {
    const flame = new THREE.ConeGeometry(r * scale, h * scale, 6);
    flame.translate(x + dx * scale, base + 0.06 * scale + (h * scale) / 2, z);
    flames.push(flame);
  }
  const fire = mesh(THREE, mergeParts(THREE, flames), fireMaterial(THREE, hasCollision, opacity));
  // Light, not a solid: no shadow from the flames.
  fire.castShadow = false;
  group.add(fire);
}

/**
 * A fireplace against a wall (#1034): a stone surround with a raised hearth
 * slab, a dark firebox with a fire in it, and a timber mantel shelf. Its back
 * (−z) stands on the wall.
 */
export function buildFireplace(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, opacity, baseColor } = ctx;
  const group = new THREE.Group();
  const stoneMat = surfaceMaterial(ctx, baseColor, 'painted');
  const sootMat = material(THREE, 0x1f1b18, hasCollision, opacity, { roughness: 1 });
  const mantelMat = surfaceMaterial(ctx, 0x6d4c41, 'woodOiled', { detailed: true });
  const { width: w, depth: d, height: h } = item;
  const hearthH = 0.08;
  const mantelH = 0.07;
  const bodyH = h - mantelH;
  const bodyD = d * 0.72;
  const bodyZ = -d / 2 + bodyD / 2;
  const openW = Math.min(w * 0.5, w - 0.4);
  const openH = Math.min(bodyH * 0.58, bodyH - 0.25);
  const pier = (w - openW) / 2;
  // The hearth slab, out in front, and the surround: two piers and a lintel.
  const stone = [
    part(THREE, w, hearthH, d, 0, hearthH / 2, 0),
    part(THREE, pier, bodyH - hearthH, bodyD, -w / 2 + pier / 2, hearthH + (bodyH - hearthH) / 2, bodyZ),
    part(THREE, pier, bodyH - hearthH, bodyD, w / 2 - pier / 2, hearthH + (bodyH - hearthH) / 2, bodyZ),
    part(THREE, openW + 0.002, bodyH - hearthH - openH, bodyD, 0, hearthH + openH + (bodyH - hearthH - openH) / 2, bodyZ),
  ];
  group.add(mesh(THREE, mergeParts(THREE, stone), stoneMat));
  // The firebox: back and sides in soot, set into the surround.
  const boxD = bodyD * 0.8;
  const soot = [
    part(THREE, openW, openH, 0.03, 0, hearthH + openH / 2, -d / 2 + 0.03),
    part(THREE, openW, 0.02, boxD, 0, hearthH + 0.01, -d / 2 + boxD / 2),
  ];
  group.add(mesh(THREE, mergeParts(THREE, soot), sootMat));
  // The mantel shelf, overhanging the surround a little.
  const mantel = mesh(THREE, part(THREE, w, mantelH, Math.min(d, bodyD + 0.06), 0, bodyH + mantelH / 2, -d / 2 + Math.min(d, bodyD + 0.06) / 2), mantelMat);
  group.add(mantel);
  addFire(THREE, group, ctx, 0, hearthH + 0.02, -d / 2 + boxD * 0.55, Math.min(1, openW / 0.6));
  return group;
}

/**
 * A wood-burning stove (#1034): a cast-iron box on four short legs, a door
 * with a glowing glass window, a top plate, and a flue pipe rising to the
 * item's height at the back.
 */
export function buildWoodStove(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, opacity, baseColor } = ctx;
  const group = new THREE.Group();
  const ironMat = surfaceMaterial(ctx, baseColor, 'brushedMetal');
  const trimMat = material(THREE, 0x1a1a1a, hasCollision, opacity, { roughness: 0.6, metalness: 1 });
  const { width: w, depth: d, height: h } = item;
  const legH = 0.12;
  const bodyH = Math.min(0.62, h * 0.45);
  const bodyD = d * 0.82;
  // The front stands back far enough for the door frame and handle.
  const bodyZ = d / 2 - 0.04 - bodyD / 2;
  const iron = [
    part(THREE, w * 0.92, bodyH, bodyD, 0, legH + bodyH / 2, bodyZ, 0.01),
    part(THREE, w, 0.03, d * 0.9, 0, legH + bodyH + 0.015, d / 2 - (d * 0.9) / 2, 0.006),
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) iron.push(part(THREE, 0.05, legH, 0.05, sx * (w * 0.46 - 0.04), legH / 2, bodyZ + sz * (bodyD / 2 - 0.04), 0.008));
  }
  group.add(mesh(THREE, mergeParts(THREE, iron), ironMat));
  // The flue: up from the top plate at the back to the item's height.
  const flueBase = legH + bodyH + 0.03;
  const flueH = Math.max(0.05, h - flueBase);
  const flue = new THREE.CylinderGeometry(0.065, 0.065, flueH, 14);
  flue.translate(0, flueBase + flueH / 2, -d / 2 + 0.1);
  const collar = new THREE.CylinderGeometry(0.085, 0.085, 0.05, 14);
  collar.translate(0, flueBase + 0.025, -d / 2 + 0.1);
  // The door frame and handle on the front.
  const doorW = w * 0.62;
  const doorH = bodyH * 0.62;
  const doorY = legH + bodyH * 0.46;
  const frontZ = bodyZ + bodyD / 2;
  const fittings = [
    flue,
    collar,
    part(THREE, doorW, 0.04, 0.02, 0, doorY + doorH / 2, frontZ + 0.01, 0.004),
    part(THREE, doorW, 0.04, 0.02, 0, doorY - doorH / 2, frontZ + 0.01, 0.004),
    part(THREE, 0.04, doorH, 0.02, -doorW / 2, doorY, frontZ + 0.01, 0.004),
    part(THREE, 0.04, doorH, 0.02, doorW / 2, doorY, frontZ + 0.01, 0.004),
    part(THREE, 0.03, 0.12, 0.03, doorW / 2 + 0.035, doorY, frontZ + 0.02, 0.004),
  ];
  group.add(mesh(THREE, mergeParts(THREE, fittings), trimMat));
  // The fire seen through the glass: a warm pane, and the flames behind it.
  const glow = mesh(THREE, new THREE.PlaneGeometry(doorW - 0.04, doorH - 0.04), fireMaterial(THREE, hasCollision, opacity));
  glow.position.set(0, doorY, frontZ + 0.002);
  glow.castShadow = false;
  group.add(glow);
  return group;
}

/**
 * A column (#1034): a square plinth, a round base moulding, a slightly
 * tapered shaft and a square capital. It reaches the item's height, or the
 * storey's ceiling when that is lower.
 */
export function buildColumn(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, storeyHeight } = ctx;
  const group = new THREE.Group();
  const stoneMat = surfaceMaterial(ctx, ctx.baseColor, 'painted');
  const h = storeyHeight !== undefined ? Math.min(item.height, storeyHeight - 0.005) : item.height;
  const side = Math.min(item.width, item.depth);
  const plinthH = Math.min(0.12, h * 0.05);
  const capH = Math.min(0.12, h * 0.05);
  const r = side * 0.36;
  const parts = [
    part(THREE, side, plinthH, side, 0, plinthH / 2, 0, 0.006),
    part(THREE, side, capH, side, 0, h - capH / 2, 0, 0.006),
    part(THREE, side * 0.86, capH * 0.5, side * 0.86, 0, h - capH - capH * 0.25, 0, 0.006),
  ];
  const torus = new THREE.CylinderGeometry(r * 1.18, r * 1.25, plinthH * 0.6, 20);
  torus.translate(0, plinthH + plinthH * 0.3, 0);
  const shaftH = Math.max(0.05, h - plinthH * 1.6 - capH * 1.5);
  const shaft = new THREE.CylinderGeometry(r * 0.92, r, shaftH, 20);
  shaft.translate(0, plinthH * 1.6 + shaftH / 2, 0);
  parts.push(torus, shaft);
  group.add(mesh(THREE, mergeParts(THREE, parts), stoneMat));
  return group;
}

/** A room divider's panels, and how far each turns from the line of the screen. */
const DIVIDER_PANELS = 4;

/**
 * A folding room divider (#1034): four framed panels of pale cloth in a
 * zig-zag, as wide and deep as the item, on short feet.
 */
export function buildRoomDivider(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const frameMat = surfaceMaterial(ctx, baseColor, 'woodOiled', { detailed: true });
  const clothMat = surfaceMaterial(ctx, 0xf1e8d6, 'fabric');
  const frame = 0.035;
  const t = 0.025;
  // Each panel runs `step` along the screen and `rise` across it, in turn.
  // A hair inside the width: the panels' thickness shows past their ends where they turn.
  const step = (item.width - 0.03) / DIVIDER_PANELS;
  const rise = Math.max(0, item.depth - t * 1.6);
  const length = Math.hypot(step, rise);
  const angle = Math.atan2(rise, step);
  const foot = 0.04;
  const panelH = item.height - foot;
  const frames: ThreeNS.BufferGeometry[] = [];
  const cloth: ThreeNS.BufferGeometry[] = [];
  for (let i = 0; i < DIVIDER_PANELS; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const cx = -(step * DIVIDER_PANELS) / 2 + step * (i + 0.5);
    const turn = sign * angle;
    const place = (geo: ThreeNS.BufferGeometry, y: number) => {
      geo.rotateY(turn);
      geo.translate(cx, y, 0);
      return geo;
    };
    const inner = length - 2 * frame;
    frames.push(
      place(softBox(THREE, frame, panelH, t, 0.004).translate(-length / 2 + frame / 2, 0, 0), foot + panelH / 2),
      place(softBox(THREE, frame, panelH, t, 0.004).translate(length / 2 - frame / 2, 0, 0), foot + panelH / 2),
      place(softBox(THREE, inner, frame, t, 0.004), item.height - frame / 2),
      place(softBox(THREE, inner, frame, t, 0.004), foot + frame / 2 + 0.12),
      place(softBox(THREE, frame * 0.8, foot, t * 1.4, 0.004).translate(-length / 2 + frame, 0, 0), foot / 2),
      place(softBox(THREE, frame * 0.8, foot, t * 1.4, 0.004).translate(length / 2 - frame, 0, 0), foot / 2)
    );
    cloth.push(place(softBox(THREE, inner, panelH - 2 * frame - 0.12, t * 0.3, 0.002), foot + 0.12 + frame + (panelH - 2 * frame - 0.12) / 2));
  }
  group.add(mesh(THREE, mergeParts(THREE, frames), frameMat));
  group.add(mesh(THREE, mergeParts(THREE, cloth), clothMat));
  return group;
}
