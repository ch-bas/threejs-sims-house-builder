import { fitHungDecor, mountBand } from '../../lib/mount-band';
import { type BuilderContext, material, mergeParts, mesh, softBox } from '../builder-utils';
import type * as ThreeNS from 'three';

/**
 * The electrical fittings (#1112). Sockets and the switch are a plate on a
 * wall at the height `fitHungDecor` gives them, with the plate's back on the
 * item's −z face (the wall, `seatWallFitting`); the ceiling light point is a
 * flush disc with a glowing diffuser under the ceiling. Each stays inside its
 * catalogue box (builder-bounds.test.ts).
 */

/** A plate's size inside its box: a real 86 mm square (146 mm double), and its thickness. */
const PLATE = 0.086;
const DOUBLE_PLATE = 0.146;
const PLATE_DEPTH = 0.009;

/** The plate and its face, lifted to the fitting's height; `face` adds the outlets or the rocker. */
function wallPlate(
  ctx: BuilderContext,
  plateWidth: number,
  face: (front: number, centreY: number) => ThreeNS.BufferGeometry[]
): ThreeNS.Group {
  const { THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight } = ctx;
  const { mount, height } = fitHungDecor(authored, storeyHeight);
  const group = new THREE.Group();
  const hung = new THREE.Group();
  hung.position.y = mount;
  group.add(hung);
  const plateMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.35 });
  const detailMat = material(THREE, 0x3a3a3a, hasCollision, opacity, { roughness: 0.6 });
  const w = Math.min(plateWidth, authored.width);
  const h = Math.min(PLATE, height);
  const d = Math.min(PLATE_DEPTH, authored.depth / 2);
  const back = -authored.depth / 2;
  const centreY = height / 2;
  const plate = mesh(THREE, softBox(THREE, w, h, d, 0.003).translate(0, centreY, back + d / 2), plateMat);
  plate.castShadow = false;
  hung.add(plate);
  const details = face(back + d, centreY);
  if (details.length > 0) {
    const detail = mesh(THREE, mergeParts(THREE, details), detailMat);
    detail.castShadow = false;
    hung.add(detail);
  }
  return group;
}

/** One outlet's face at (x, y): two round pin holes and a switch slot, standing just proud of the plate. */
function outlet(THREE: BuilderContext['THREE'], x: number, y: number, front: number): ThreeNS.BufferGeometry[] {
  const pin = (px: number) => new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 10).rotateX(Math.PI / 2).translate(x + px, y, front + 0.001);
  return [pin(-0.01), pin(0.01), new THREE.BoxGeometry(0.008, 0.012, 0.002).translate(x, y + 0.02, front + 0.001)];
}

export function buildSocket(ctx: BuilderContext): ThreeNS.Group {
  return wallPlate(ctx, PLATE, (front, y) => outlet(ctx.THREE, 0, y, front));
}

export function buildDoubleSocket(ctx: BuilderContext): ThreeNS.Group {
  const spacing = DOUBLE_PLATE / 4;
  return wallPlate(ctx, DOUBLE_PLATE, (front, y) => [...outlet(ctx.THREE, -spacing, y, front), ...outlet(ctx.THREE, spacing, y, front)]);
}

export function buildLightSwitch(ctx: BuilderContext): ThreeNS.Group {
  // The rocker's outline: a dark frame round a square, and the line across its middle.
  const { THREE } = ctx;
  const half = 0.022;
  const bar = (w: number, h: number, x: number, y: number, front: number) => new THREE.BoxGeometry(w, h, 0.002).translate(x, y, front + 0.001);
  return wallPlate(ctx, PLATE, (front, y) => [
    bar(half * 2, 0.002, 0, y + half, front),
    bar(half * 2, 0.002, 0, y - half, front),
    bar(0.002, half * 2, -half, y, front),
    bar(0.002, half * 2, half, y, front),
    bar(half * 2, 0.0015, 0, y, front),
  ]);
}

/**
 * A ceiling light point: a shallow round base on the ceiling and a glowing
 * diffuser under it. Its emissive diffuser is what night-glow brightens, and
 * the bulb's pooled light sits just under it (lib/night-lights).
 */
export function buildCeilingLight({ THREE, item, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  const band = mountBand(item, storeyHeight);
  const drop = band.top - band.bottom;
  const radius = Math.min(item.width, item.depth) / 2;
  const group = new THREE.Group();
  const baseMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.4 });
  const diffuserMat = material(THREE, 0xfffaf0, hasCollision, opacity, { roughness: 0.3, emissive: 0xfff2d0, emissiveIntensity: 0.35 });
  // A hair under the ceiling, so the base never z-fights it.
  const top = band.top - 0.002;
  const baseH = Math.min(0.03, drop * 0.3);
  const base = mesh(THREE, new THREE.CylinderGeometry(radius * 0.92, radius, baseH, 28).translate(0, top - baseH / 2, 0), baseMat);
  base.castShadow = false;
  group.add(base);
  const domeH = Math.max(0.005, drop - baseH - 0.002);
  const dome = mesh(
    THREE,
    new THREE.SphereGeometry(radius * 0.88, 28, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, domeH / (radius * 0.88), 1).translate(0, top - baseH, 0),
    diffuserMat
  );
  dome.castShadow = false;
  group.add(dome);
  return group;
}
