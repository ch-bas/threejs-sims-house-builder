import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../../lib/__testfixtures__/fixtures';
import { CUSTOM_FURNITURE_TYPE, CUSTOM_SHAPES } from '../../lib/custom-furniture';
import { disposeObject } from '../builder-utils';
import { buildExportBuilding } from '../building-export';
import { createFurnitureModel } from '../furniture-builders';
import type { CustomShape } from '../../lib/types';

const piece = (customShape: CustomShape, width = 1.8, depth = 1.2, height = 0.9) =>
  makeItem({ id: `mine-${customShape}`, type: CUSTOM_FURNITURE_TYPE, name: 'Mine', customShape, width, depth, height, color: '#336699' });

const SLACK = 1e-6;

describe('the player’s own furniture builds inside its box (#1110)', () => {
  it.each(CUSTOM_SHAPES)('%s fills its width, depth and height and no more', (shape) => {
    const item = piece(shape);
    const group = createFurnitureModel(THREE, item, false);
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    expect(box.min.x).toBeGreaterThanOrEqual(-item.width / 2 - SLACK);
    expect(box.max.x).toBeLessThanOrEqual(item.width / 2 + SLACK);
    expect(box.min.z).toBeGreaterThanOrEqual(-item.depth / 2 - SLACK);
    expect(box.max.z).toBeLessThanOrEqual(item.depth / 2 + SLACK);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.max.y).toBeCloseTo(item.height, 6);
    // It reaches its box too: the plan outline and the collision box are the mesh's.
    expect(box.max.x - box.min.x).toBeCloseTo(item.width, 2);
    expect(box.max.z - box.min.z).toBeCloseTo(item.depth, 2);
    disposeObject(group);
  });

  it('wears its colour, and the collision tint when it collides', () => {
    const material = (collides: boolean) => {
      const group = createFurnitureModel(THREE, piece('box'), collides);
      let found: THREE.MeshStandardMaterial | null = null;
      group.traverse((node) => {
        if (node instanceof THREE.Mesh) found = node.material as THREE.MeshStandardMaterial;
      });
      return found as unknown as THREE.MeshStandardMaterial;
    };
    expect(material(false).color.getHexString()).toBe('336699');
    expect(material(true).color.getHexString()).toBe('ff0000');
  });

  it('leaves the L-shape’s corner open: nothing stands at the front right', () => {
    const group = createFurnitureModel(THREE, piece('l-shape', 2, 2, 1), false);
    group.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(0.6, 5, 0.6), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObject(group, true)).toHaveLength(0);
    const back = new THREE.Raycaster(new THREE.Vector3(0.6, 5, -0.6), new THREE.Vector3(0, -1, 0));
    expect(back.intersectObject(group, true).length).toBeGreaterThan(0);
  });
});

describe('the player’s own furniture in the GLB (#1110)', () => {
  it('is exported as a node named as typed, with its body', () => {
    const layout = makeLayout({
      floors: [makeFloor({ items: [{ ...piece('l-shape'), name: 'Gran’s <desk>', position: { x: 0, z: 0 } }] })],
    });
    const root = buildExportBuilding(THREE, layout);
    const node = root.getObjectByName('Gran’s <desk>');
    expect(node).toBeDefined();
    let meshes = 0;
    node!.traverse((child) => {
      if (child instanceof THREE.Mesh) meshes += 1;
    });
    expect(meshes).toBeGreaterThan(0);
    disposeObject(root);
  });
});
