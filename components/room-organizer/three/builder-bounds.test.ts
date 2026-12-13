import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { FURNITURE_CATALOG, WINDOW_SILL_HEIGHT } from '../lib/constants';
import { isCeilingHung, isWallHung, mountBand, pendantBulbY } from '../lib/mount-band';
import { STAIR_STEP_COUNT } from '../lib/stairs';
import { createFurnitureModel } from './furniture-builders';
import type { FurnitureItem } from '../lib/types';

/** Mesh bounds may exceed the catalog box by a cap's tilt or a finial, no more. */
const SLACK = 0.025;

const catalogItem = (type: string): FurnitureItem => {
  const entry = FURNITURE_CATALOG.find((c) => c.type === type);
  if (!entry) throw new Error(`no catalog entry for ${type}`);
  return makeItem({ ...entry, id: type });
};

const build = (item: FurnitureItem, storeyHeight?: number): THREE.Group => {
  const group = createFurnitureModel(THREE, item, false, storeyHeight);
  group.updateMatrixWorld(true);
  return group;
};

const bounds = (object: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(object);

function expectInsideBox(type: string): void {
  const item = catalogItem(type);
  const box = bounds(build(item));
  const band = mountBand(item);
  expect(box.min.x, `${type} min.x`).toBeGreaterThanOrEqual(-item.width / 2 - SLACK);
  expect(box.max.x, `${type} max.x`).toBeLessThanOrEqual(item.width / 2 + SLACK);
  expect(box.min.z, `${type} min.z`).toBeGreaterThanOrEqual(-item.depth / 2 - SLACK);
  expect(box.max.z, `${type} max.z`).toBeLessThanOrEqual(item.depth / 2 + SLACK);
  expect(box.min.y, `${type} min.y`).toBeGreaterThanOrEqual(band.bottom - SLACK);
  expect(box.max.y, `${type} max.y`).toBeLessThanOrEqual(band.top + SLACK);
}

const meshes = (group: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  group.traverse((node) => {
    if (node instanceof THREE.Mesh) found.push(node);
  });
  return found;
};

const materialOf = (node: THREE.Mesh): THREE.MeshStandardMaterial => node.material as THREE.MeshStandardMaterial;

/** The first mesh a ray straight down from above the item's centre hits. */
function firstHitFromAbove(group: THREE.Group, x = 0, z = 0): THREE.Object3D | undefined {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObject(group, true)[0]?.object;
}

describe('hung items are built where mountBand says (#471, #470)', () => {
  const hung = FURNITURE_CATALOG.filter((c) => isWallHung(c.type)).map((c) => c.type);

  it('covers the pendant light as well as the wall decor', () => {
    expect(hung).toEqual(expect.arrayContaining(['painting', 'mirror', 'wall-shelf', 'wall-clock', 'curtains', 'pendant-light']));
  });

  it.each(hung)('%s: mesh bounds match its mount band', (type) => {
    const item = catalogItem(type);
    const box = bounds(build(item));
    const band = mountBand(item);
    expect(box.min.y).toBeCloseTo(band.bottom, 1);
    expect(Math.abs(box.max.y - band.top)).toBeLessThan(SLACK);
  });

  it.each(hung.filter((type) => !isCeilingHung(type)))('%s: fits under a 1.2 m loft ceiling, where mountBand says (#610)', (type) => {
    const item = catalogItem(type);
    const box = bounds(build(item, 1.2));
    const band = mountBand(item, 1.2);
    expect(box.max.y).toBeLessThanOrEqual(1.2 - 0.05 + SLACK);
    expect(box.min.y).toBeCloseTo(band.bottom, 1);
    expect(Math.abs(box.max.y - band.top)).toBeLessThan(SLACK);
  });

  it('hangs the pendant from the ceiling of a 3 m storey by default', () => {
    const box = bounds(build(catalogItem('pendant-light')));
    // Clear of the walkthrough ceiling plate 1 cm under the storey above (#359).
    expect(box.max.y).toBeLessThan(3 - 0.01);
    expect(box.max.y).toBeGreaterThan(2.98);
    expect(box.min.y).toBeCloseTo(2, 5);
  });

  it.each([2.4, 3, 4.5])('hangs the pendant from a %s m ceiling, its canopy just below it', (ceiling) => {
    const item = catalogItem('pendant-light');
    const box = bounds(build(item, ceiling));
    expect(box.max.y).toBeLessThan(ceiling - 0.01);
    expect(box.max.y).toBeGreaterThan(ceiling - 0.02);
    expect(box.min.y).toBeCloseTo(ceiling - item.height, 5);
  });

  it('draws the bulb at pendantBulbY', () => {
    const item = catalogItem('pendant-light');
    for (const ceiling of [2.4, 3, 4.5]) {
      const bulb = meshes(build(item, ceiling)).find((m) => m.geometry instanceof THREE.SphereGeometry)!;
      const centre = bounds(bulb).getCenter(new THREE.Vector3());
      expect(centre.y).toBeCloseTo(pendantBulbY(item, ceiling), 5);
    }
  });

  it('hangs the pendant from a lower ceiling, and never through the floor', () => {
    const item = catalogItem('pendant-light');
    const low = bounds(build(item, 2.4));
    expect(low.max.y).toBeCloseTo(2.4, 1);
    expect(low.min.y).toBeCloseTo(2.4 - item.height, 5);
    expect(mountBand(item, 2.4)).toEqual({ bottom: 2.4 - item.height, top: 2.4 });
    const tiny = bounds(build({ ...item, height: 1.5 }, 1.2));
    expect(tiny.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(tiny.max.y).toBeCloseTo(1.2, 1);
  });
});

describe('the builders fitted in #388 and #167 stay inside their catalog box', () => {
  it.each(['lamp', 'floor-lamp', 'pendant-light', 'painting', 'bush', 'pet', 'wifi', 'router', 'pool', 'bathtub', 'microwave', 'washer', 'bar-stool', 'ceiling-fan'])(
    '%s',
    (type) => expectInsideBox(type)
  );

  // Measured with expectInsideBox's 2.5 cm slack; these builders predate the
  // fit and still overflow their catalog box.
  it.todo(
    'fit the rest of the catalog: bed / nightstand / wardrobe / dresser / cabinet / fridge / stove / ' +
      'dishwasher backs (z, 3-6 cm), kitchen-sink and bathroom-sink taps (y), tv and computer stands (y), ' +
      'security-camera (x, y), plant (x 0.8 m in a 0.4 m box), curtains (x), candles (y), tree, pine-tree and ' +
      'hedge canopies (x, z, y), tulips (y), bbq (x, z, y; firebox starts 0.19 m up), mailbox (x, y), ' +
      'lamppost (y), picnic-table (y), pond cattails (y 1.0 m in a 0.25 m box), person (x, y), ' +
      'window frame and ledge (x, z)'
  );

  it.each(['painting', 'mirror'])('keeps the %s off the wall plane and inside its depth', (type) => {
    const item = catalogItem(type);
    const box = bounds(build(item));
    // The back (−z) hangs against the wall: nothing may reach or cross it.
    expect(box.min.z).toBeGreaterThan(-item.depth / 2 + 1e-4);
    expect(box.max.z).toBeLessThanOrEqual(item.depth / 2 + 1e-6);
  });

  it('shows the painted canvas in front of the frame', () => {
    const [frame, canvas, ...blobs] = meshes(build(catalogItem('painting')));
    expect(bounds(canvas!).max.z).toBeGreaterThan(bounds(frame!).max.z);
    for (const blob of blobs) expect(bounds(blob).max.z).toBeGreaterThan(bounds(canvas!).max.z);
  });

  it('stands the bush on the floor', () => {
    expect(bounds(build(catalogItem('bush'))).min.y).toBeGreaterThanOrEqual(-1e-6);
  });

  it('renders both faces of the open lamp shades', () => {
    for (const type of ['lamp', 'floor-lamp', 'pendant-light']) {
      const open = meshes(build(catalogItem(type))).filter(
        (m) => m.geometry instanceof THREE.CylinderGeometry && m.geometry.parameters.openEnded
      );
      expect(open.length, type).toBeGreaterThan(0);
      for (const shade of open) expect(materialOf(shade).side, type).toBe(THREE.DoubleSide);
    }
  });
});

describe('straight stairs handrails (#388)', () => {
  it('stop at the floor above and stay inside the stair width', () => {
    const item = catalogItem('stairs');
    const rails = meshes(build(item)).filter((m) => m.geometry instanceof THREE.CylinderGeometry);
    expect(rails.length).toBeGreaterThan(0);
    for (const rail of rails) {
      const box = bounds(rail);
      expect(box.max.y).toBeLessThanOrEqual(item.height + SLACK);
      expect(Math.abs(box.max.x)).toBeLessThanOrEqual(item.width / 2 + 1e-6);
      expect(Math.abs(box.min.x)).toBeLessThanOrEqual(item.width / 2 + 1e-6);
    }
  });
});

describe('TV screen and bezel (#388)', () => {
  it('do not share a back face', () => {
    const [, screen, bezel] = meshes(build(catalogItem('tv')));
    expect(bounds(screen!).min.z - bounds(bezel!).min.z).toBeGreaterThan(0.005);
  });
});

describe('basins are hollow, so their water shows (#365)', () => {
  it.each(['pool', 'bathtub', 'pond'])('%s: water is the first thing seen from above', (type) => {
    const group = build(catalogItem(type));
    const hit = firstHitFromAbove(group) as THREE.Mesh | undefined;
    expect(hit).toBeDefined();
    expect(materialOf(hit!).transparent).toBe(true);
    expect(materialOf(hit!).opacity).toBeLessThan(1);
  });

  it('shows the pool in its own colour', () => {
    const item = catalogItem('pool');
    const hit = firstHitFromAbove(build(item)) as THREE.Mesh;
    expect(materialOf(hit).color.getHexString()).toBe(new THREE.Color(item.color).getHexString());
  });

  it('keeps a hollow bed in a pond narrower than its rim', () => {
    const item = { ...catalogItem('pond'), width: 0.2, depth: 0.2 };
    const hit = firstHitFromAbove(build(item)) as THREE.Mesh | undefined;
    expect(materialOf(hit!).transparent).toBe(true);
    // The water fills the inner 60 %, inside the rim rather than a 5 cm disc past it.
    const water = bounds(hit!);
    expect(water.max.x - water.min.x).toBeCloseTo(item.width * 0.6, 3);
  });

  it('keeps the water just under the rim', () => {
    for (const type of ['pool', 'pond']) {
      const item = catalogItem(type);
      const hit = firstHitFromAbove(build(item))!;
      const top = bounds(hit).max.y;
      expect(top, type).toBeLessThan(item.height);
      expect(top, type).toBeGreaterThan(item.height - 0.02);
    }
  });
});

describe('window (#362)', () => {
  it('builds nothing under the sill ledge: the wall below is the wall', () => {
    const item = catalogItem('window');
    const box = bounds(build(item));
    // The ledge is centred on the sill; nothing reaches the floor.
    expect(box.min.y).toBeGreaterThan(WINDOW_SILL_HEIGHT - 0.05);
    expect(meshes(build(item)).some((m) => materialOf(m).color.getHex() === 0xcccccc)).toBe(false);
  });
});

describe('soft furniture edges and kitchen fronts (#755)', () => {
  it.each(['sofa', 'armchair', 'bed', 'dining-table', 'bookshelf', 'dresser'])('%s: no part is a sharp box', (type) => {
    for (const part of meshes(build(catalogItem(type)))) expect(part.geometry).not.toBeInstanceOf(THREE.BoxGeometry);
  });

  it.each(['counter', 'kitchen-sink'])('%s: shows doors and handles on its front', (type) => {
    const item = catalogItem(type);
    const parts = meshes(build(item));
    const front = parts.filter((part) => bounds(part).max.z > item.depth / 2 - 0.02);
    expect(front.length).toBeGreaterThanOrEqual(2);
    // The handles stand proud of the doors, in the dark trim.
    expect(parts.some((part) => materialOf(part).color.getHex() === 0x2b2b2b && bounds(part).max.z > item.depth / 2 - 0.005)).toBe(true);
  });

  it.each([['counter', 3], ['kitchen-sink', 3], ['bathroom-sink', 3], ['armchair', 2], ['sofa', 5]] as const)('%s: its static parts draw in %i meshes, one per material', (type, count) => {
    expect(meshes(build(catalogItem(type)))).toHaveLength(count);
  });

  it.each([['armchair', undefined], ['sofa', 'standard'], ['sofa', 'L-shape'], ['sofa', 'U-shape'], ['counter', undefined], ['kitchen-sink', undefined], ['bathroom-sink', undefined]] as const)('%s %s: no cushion, back or handle leaves the box', (type, sofaShape) => {
    const item = { ...catalogItem(type), ...(sofaShape ? { sofaShape } : {}) };
    const box = bounds(build(item));
    const EPS = 1e-6;
    expect(box.max.x).toBeLessThanOrEqual(item.width / 2 + (type === 'counter' ? 0.013 : EPS));
    expect(box.max.z).toBeLessThanOrEqual(item.depth / 2 + (type === 'counter' ? 0.007 : EPS));
    expect(box.min.z).toBeGreaterThanOrEqual(-item.depth / 2 - (type === 'counter' ? 0.007 : EPS));
    // A sink's tap rises over its counter; seats stay under their height.
    if (!type.endsWith('sink')) expect(box.max.y).toBeLessThanOrEqual(item.height + EPS);
  });

  it.each([['armchair', undefined], ['sofa', 'standard'], ['sofa', 'L-shape'], ['sofa', 'U-shape']] as const)('%s %s stands on the floor', (type, sofaShape) => {
    const item = { ...catalogItem(type), ...(sofaShape ? { sofaShape } : {}) };
    expect(bounds(build(item)).min.y).toBeCloseTo(0, 5);
  });

  it('keeps a counter inside its catalog box', () => {
    expectInsideBox('counter');
  });
});

// A tilted box hung 0.36 m over the floor at the foot, stopped 0.2 m short
// of the landing and stood 0.22 m proud of the treads: a plank beside the
// stairs. The string is a closed outline now, its top edge on the nosings
// (#658).
describe('straight stairs stringers (#658)', () => {
  const item = catalogItem('stairs');
  const strings = () => meshes(build(item)).filter((m) => m.geometry instanceof THREE.ExtrudeGeometry);
  const going = item.depth / STAIR_STEP_COUNT;
  const rise = item.height / STAIR_STEP_COUNT;

  it('stand on the floor, end under the top nosing, and keep to the stair width', () => {
    const parts = strings();
    expect(parts).toHaveLength(2);
    for (const string of parts) {
      const box = bounds(string);
      expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
      expect(box.max.y).toBeLessThanOrEqual(item.height + 0.05);
      expect(box.min.z).toBeCloseTo(-item.depth / 2, 5);
      expect(box.max.z).toBeCloseTo(item.depth / 2 - going, 5);
      expect(Math.abs(box.max.x)).toBeLessThanOrEqual(item.width / 2 + 1e-6);
      expect(Math.abs(box.min.x)).toBeLessThanOrEqual(item.width / 2 + 1e-6);
    }
  });

  it('follow the nosings: the top edge is a lip above each one, never far from it', () => {
    const group = build(item);
    const string = meshes(group).find((m) => m.geometry instanceof THREE.ExtrudeGeometry);
    const x = string!.position.x;
    for (let i = 0; i < STAIR_STEP_COUNT; i++) {
      // Just past each nosing; the string ends at the last one, so probe inside it there.
      const nosingZ = Math.min(-item.depth / 2 + i * going + 0.005, item.depth / 2 - going - 0.005);
      const nosingY = rise * (i + 1);
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 10, nosingZ), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(group, true).find((h) => h.object === string);
      expect(hit, `nosing ${i}`).toBeDefined();
      expect(hit!.point.y).toBeGreaterThanOrEqual(nosingY - 1e-3);
      expect(hit!.point.y).toBeLessThanOrEqual(nosingY + 0.05);
    }
  });
});

describe('a sofa and an armchair leave room for a sitter’s legs (review of #1194)', () => {
  it('sits the walkers back near the backrest, with nothing solid where their shins hang', async () => {
    const { findNpcSeats } = await import('../lib/npc-seats');
    const { HIPS_FROM_BACKREST, SEAT_FRONT_REACH } = await import('../lib/person-measures');
    const { backrestFace } = await import('../lib/seat-surface');
    for (const type of ['sofa', 'armchair']) {
      const item = { ...catalogItem(type), position: { x: 0, z: 0 }, rotation: 0 };
      const seats = findNpcSeats([item]);
      expect(seats.length, type).toBeGreaterThan(0);
      const group = build(item);
      const point = new THREE.Vector3();
      for (const seat of seats) {
        // Within 10 cm of sitting right back against the backrest.
        expect(seat.z - (backrestFace(item)! + HIPS_FROM_BACKREST), type).toBeLessThan(0.1);
        // The sitter sinks into the cushions, enough for the feet to reach the floor.
        expect(seat.sink ?? 0, type).toBeGreaterThanOrEqual(0.04);
        // Below the thighs, between the knees' outer sides, nothing stands further out than the shins.
        const thighs = seat.seatHeight - (seat.sink ?? 0) - 0.04;
        let front = -Infinity;
        for (const node of meshes(group)) {
          const position = node.geometry.getAttribute('position');
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
            if (point.y > 0.06 && point.y < thighs && Math.abs(point.x - seat.x) < 0.12) front = Math.max(front, point.z);
          }
        }
        expect(front, type).toBeLessThanOrEqual(seat.z + SEAT_FRONT_REACH + 0.005);
      }
    }
  });
});

describe('the sofa’s arm bolsters stay clear of a sitter on an end seat (#1212)', () => {
  // A walker on an end seat fills it from the backrest to the arm: the
  // knees reach over the arm's inner edge, the shoulder and a resting elbow
  // lie over the arm's back half (measured on the bodies in the app). The
  // bolsters lie low along the front half of the arm, outside those.
  const PILLOWS = [0xf2d488, 0xeb9d6b];
  it.each([1.5, 2.0, 2.6])('low on the arms’ front halves, inside the box, %s m wide', (width) => {
    const item = { ...catalogItem('sofa'), width, sofaShape: 'standard' as const };
    const group = build(item);
    const pillows = meshes(group).filter((node) => PILLOWS.includes(materialOf(node).color.getHex()));
    expect(pillows).toHaveLength(2);
    const armWidth = item.width * 0.1;
    const armTop = item.height * 0.7;
    for (const pillow of pillows) {
      const box = bounds(pillow);
      expect(Math.min(Math.abs(box.min.x), Math.abs(box.max.x))).toBeGreaterThanOrEqual(item.width / 2 - armWidth * 0.75);
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x))).toBeLessThanOrEqual(item.width / 2);
      expect(box.min.z).toBeGreaterThanOrEqual(0);
      expect(box.max.z).toBeLessThanOrEqual(item.depth * 0.4);
      expect(box.min.y).toBeGreaterThanOrEqual(armTop - 0.015);
      // Lying, not standing: clear of an elbow and shoulder above the arm.
      expect(box.max.y).toBeLessThanOrEqual(armTop + 0.15);
    }
  });
});
