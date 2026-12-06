import { fitHungDecor } from '../../lib/mount-band';
import { type BuilderContext, material, mergeParts, mesh } from '../builder-utils';
import { ringGeometry } from './builders-decor-ii';
import type * as ThreeNS from 'three';

/*
 * The seasonal pieces (#1121): neutral, tied to no holiday, listed in the
 * catalogue in their season (lib/seasons). Each faces its local +z and stays
 * inside its catalogue box. The string lights glow by their emissive only:
 * no light of their own (the lamp pool stays at eight).
 */

/** Spring flowers: a low trough of daffodils and crocuses in the item's colour. */
export function buildSpringFlowers({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const trough = h * 0.4;
  group.add(mesh(THREE, new THREE.BoxGeometry(w, trough, d).translate(0, trough / 2, 0), material(THREE, 0x8d6e63, hasCollision, opacity, { roughness: 0.9 })));
  const stems: ThreeNS.BufferGeometry[] = [];
  const heads: ThreeNS.BufferGeometry[] = [];
  const cups: ThreeNS.BufferGeometry[] = [];
  const cols = Math.max(2, Math.round(w / 0.12));
  for (let i = 0; i < cols; i += 1) {
    for (const row of [-1, 1]) {
      const x = ((i + 0.5) / cols - 0.5) * (w - 0.08);
      const z = row * d * 0.2;
      const top = h - 0.045 - ((i + (row > 0 ? 1 : 0)) % 2) * h * 0.15;
      stems.push(new THREE.CylinderGeometry(0.006, 0.008, top - trough, 4).translate(x, (top + trough) / 2, z));
      heads.push(new THREE.SphereGeometry(0.035, 7, 5).scale(1, 0.45, 1).translate(x, top, z));
      cups.push(new THREE.CylinderGeometry(0.015, 0.012, 0.03, 6).translate(x, top + 0.02, z));
    }
  }
  group.add(mesh(THREE, mergeParts(THREE, stems), material(THREE, 0x4f8a2f, hasCollision, opacity, { roughness: 0.85 })));
  group.add(mesh(THREE, mergeParts(THREE, heads), material(THREE, baseColor, hasCollision, opacity, { roughness: 0.7 })));
  group.add(mesh(THREE, mergeParts(THREE, cups), material(THREE, 0xf57f17, hasCollision, opacity, { roughness: 0.7 })));
  return group;
}

/** String lights: a festoon of warm bulbs sagging between two posts. */
export function buildStringLights({ THREE, item, hasCollision, opacity, baseColor }: BuilderContext): ThreeNS.Group {
  const { width: w, height: h } = item;
  const group = new THREE.Group();
  const post = 0.05;
  const posts = [-1, 1].map((s) => new THREE.BoxGeometry(post, h, post).translate(s * (w / 2 - post / 2), h / 2, 0));
  group.add(mesh(THREE, mergeParts(THREE, posts), material(THREE, 0x5d4037, hasCollision, opacity, { roughness: 0.9 })));
  const span = w - post;
  const sag = h * 0.12;
  const wire: ThreeNS.BufferGeometry[] = [];
  const bulbs: ThreeNS.BufferGeometry[] = [];
  const count = Math.max(4, Math.round(span / 0.3));
  const yAt = (t: number) => h - 0.06 - sag * 4 * t * (1 - t);
  for (let i = 0; i < count; i += 1) {
    const t0 = i / count;
    const t1 = (i + 1) / count;
    const x0 = -span / 2 + span * t0;
    const x1 = -span / 2 + span * t1;
    const length = Math.hypot(x1 - x0, yAt(t1) - yAt(t0));
    wire.push(
      new THREE.CylinderGeometry(0.004, 0.004, length, 3)
        .rotateZ(Math.PI / 2 - Math.atan2(yAt(t1) - yAt(t0), x1 - x0))
        .translate((x0 + x1) / 2, (yAt(t0) + yAt(t1)) / 2, 0)
    );
    const tm = (i + 0.5) / count;
    bulbs.push(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1.3, 1).translate(-span / 2 + span * tm, yAt(tm) - 0.04, 0));
  }
  group.add(mesh(THREE, mergeParts(THREE, wire), material(THREE, 0x263238, hasCollision, opacity, { roughness: 0.6 })));
  group.add(mesh(THREE, mergeParts(THREE, bulbs), material(THREE, baseColor, hasCollision, opacity, { roughness: 0.3, emissive: 0xffc45a, emissiveIntensity: 0.9 })));
  return group;
}

/** A pumpkin: a ribbed squat sphere with a stalk. */
export function buildPumpkin({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const body = h * 0.82;
  const geometry = new THREE.SphereGeometry(0.5, 24, 12);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const rib = 1 - 0.08 * Math.abs(Math.cos(Math.atan2(z, x) * 4));
    position.setXYZ(i, x * rib, position.getY(i), z * rib);
  }
  geometry.computeVertexNormals();
  geometry.scale(w, body, d).translate(0, body / 2, 0);
  group.add(mesh(THREE, geometry, material(THREE, baseColor, hasCollision, opacity, { roughness: 0.55 })));
  const stalk = new THREE.CylinderGeometry(0.018, 0.028, h - body + 0.02, 6).translate(0, body + (h - body) / 2 - 0.01, 0);
  group.add(mesh(THREE, stalk, material(THREE, 0x5d6b2f, hasCollision, opacity, { roughness: 0.9 })));
  return group;
}

/** A wreath: an evergreen ring hung on a wall at the wall clock's height, with a bow. */
export function buildWreath({ THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  const { mount, height } = fitHungDecor(authored, storeyHeight);
  const group = new THREE.Group();
  const radius = Math.min(authored.width, height) / 2;
  const tube = Math.min(radius * 0.28, authored.depth / 2);
  const ring = ringGeometry(THREE, radius - tube, tube, 24).rotateX(Math.PI / 2).translate(0, mount + height / 2, 0);
  group.add(mesh(THREE, ring, material(THREE, baseColor, hasCollision, opacity, { roughness: 0.9, flatShading: true })));
  const bow = new THREE.SphereGeometry(tube * 0.9, 8, 6).scale(1.6, 1, 0.6).translate(0, mount + tube * 1.4, tube * 0.4);
  group.add(mesh(THREE, bow, material(THREE, 0xb71c1c, hasCollision, opacity, { roughness: 0.6 })));
  return group;
}

/** A snowman: three snowballs, coal eyes and a carrot nose. Built by the walkers in winter (lib/garden-care). */
export function buildSnowman({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const { width: w, height: h } = item;
  const group = new THREE.Group();
  const balls: ThreeNS.BufferGeometry[] = [];
  let y = 0;
  let head = 0;
  for (const share of [0.2, 0.15, 0.11]) {
    const radius = Math.min(w / 2, h * share);
    balls.push(new THREE.SphereGeometry(radius, 16, 12).translate(0, y + radius, 0));
    head = radius;
    y += radius * 1.9;
  }
  group.add(mesh(THREE, mergeParts(THREE, balls), material(THREE, baseColor, hasCollision, opacity, { roughness: 0.95 })));
  const headY = y + head * 0.1 - head;
  const coal = [-1, 1].map((s) => new THREE.SphereGeometry(0.018, 6, 4).translate(s * head * 0.35, headY + head * 0.3, head * 0.85));
  group.add(mesh(THREE, mergeParts(THREE, coal), material(THREE, 0x212121, hasCollision, opacity, { roughness: 0.8 })));
  const nose = new THREE.ConeGeometry(0.018, 0.1, 6).rotateX(Math.PI / 2).translate(0, headY, head + 0.04);
  group.add(mesh(THREE, nose, material(THREE, 0xef6c00, hasCollision, opacity, { roughness: 0.7 })));
  return group;
}
