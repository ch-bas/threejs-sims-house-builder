import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { arItemFor } from '../lib/webxr-ar';
import { disposeObject, markSharedGeometry, markSharedTexture } from './builder-utils';
import { buildExportBuilding } from './building-export';
import { AR_MODEL_NAME, buildArLights, buildArModel, buildReticle, ownSharedResources, standOnOrigin } from './webxr-model';

function worldBox(object: THREE.Object3D): THREE.Box3 {
  object.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(object, true);
}

function houseLayout() {
  return makeLayout({
    name: 'Villa',
    width: 10,
    height: 6,
    floors: [
      makeFloor({
        items: [
          makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', width: 2, depth: 0.9, height: 0.85, position: { x: -1, z: 0 }, rotation: Math.PI / 2 }),
          makeItem({ id: 'lamp', type: 'lamp', name: 'Lamp', width: 0.3, depth: 0.3, height: 1.5, position: { x: 2, z: 1 } }),
        ],
      }),
      makeFloor({ id: 'upper', name: 'First Floor' }),
    ],
    roof: { style: 'gable', color: '#7a4b3a' },
  });
}

describe('standOnOrigin', () => {
  it('centres the object over the origin with its base on y = 0, at the scale, hidden', () => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4));
    box.position.set(5, 3, -7);
    const model = standOnOrigin(THREE, box, 0.5);
    expect(model.name).toBe(AR_MODEL_NAME);
    expect(model.visible).toBe(false);
    const bounds = worldBox(model);
    expect(bounds.min.y).toBeCloseTo(0, 10);
    expect(bounds.max.y).toBeCloseTo(0.5, 10);
    expect(bounds.min.x).toBeCloseTo(-0.5, 10);
    expect(bounds.max.z).toBeCloseTo(1, 10);
    disposeObject(model);
  });
});

describe('buildArModel', () => {
  it('builds the whole house at 1:50, standing on its base and centred', async () => {
    const layout = houseLayout();
    const model = await buildArModel(THREE, layout, 'house', null);
    expect(model.scale.x).toBeCloseTo(1 / 50, 12);
    const bounds = worldBox(model);
    expect(bounds.min.y).toBeCloseTo(0, 6);
    expect((bounds.min.x + bounds.max.x) / 2).toBeCloseTo(0, 6);
    expect((bounds.min.z + bounds.max.z) / 2).toBeCloseTo(0, 6);
    // The same building as the GLB's, scaled down.
    const full = buildExportBuilding(THREE, layout);
    const fullBounds = worldBox(full);
    expect(bounds.max.x - bounds.min.x).toBeCloseTo((fullBounds.max.x - fullBounds.min.x) / 50, 6);
    expect(bounds.max.y - bounds.min.y).toBeCloseTo((fullBounds.max.y - fullBounds.min.y) / 50, 6);
    expect(model.getObjectByName('Sofa')).toBeDefined();
    disposeObject(full);
    disposeObject(model);
  });

  it('builds one item at 1:1, its catalogue size, standing on y = 0', async () => {
    const layout = houseLayout();
    const pick = arItemFor(layout, 0, new Set(['sofa']))!;
    const model = await buildArModel(THREE, layout, 'item', pick);
    expect(model.scale.x).toBe(1);
    // Only the item: no walls, no roof, no other furniture.
    expect(model.getObjectByName('Lamp')).toBeUndefined();
    expect(model.children).toHaveLength(1);
    expect(model.children[0]!.name).toBe('Sofa');
    const bounds = worldBox(model);
    expect(bounds.min.y).toBeCloseTo(0, 6);
    // Unturned (the placement turns it): its own width along x and depth along z.
    const size = bounds.getSize(new THREE.Vector3());
    expect(size.x).toBeLessThanOrEqual(2 + 1e-6);
    expect(size.x).toBeGreaterThan(1.5);
    expect(size.z).toBeLessThanOrEqual(0.9 + 1e-6);
    expect(size.y).toBeLessThanOrEqual(0.85 + 1e-6);
    disposeObject(model);
  });

  it('keeps a mirrored item mirrored', async () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', width: 2, depth: 0.9, height: 0.85, mirrored: true })] })] });
    const model = await buildArModel(THREE, layout, 'item', arItemFor(layout, 0, new Set(['sofa'])));
    expect(model.children[0]!.scale.x).toBe(-1);
    disposeObject(model);
  });
});

describe('session parts', () => {
  it('builds a hidden reticle the session moves by matrix', () => {
    const reticle = buildReticle(THREE);
    expect(reticle.visible).toBe(false);
    expect(reticle.matrixAutoUpdate).toBe(false);
    disposeObject(reticle);
  });

  it('lights the model with a sky and a sun that cast no shadows', () => {
    const lights = buildArLights(THREE);
    expect(lights).toHaveLength(2);
    for (const light of lights) expect(light.castShadow).toBe(false);
  });
});

describe('ownSharedResources', () => {
  it('gives the model its own copies of shared geometry and textures, so the AR renderer never holds the originals', () => {
    const sharedGeometry = new THREE.BoxGeometry(1, 1, 1);
    markSharedGeometry(sharedGeometry);
    const sharedMap = markSharedTexture(new THREE.Texture());
    const ownMap = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ map: sharedMap, normalMap: ownMap });
    const root = new THREE.Group();
    const a = new THREE.Mesh(sharedGeometry, material);
    const b = new THREE.Mesh(sharedGeometry, [material]);
    root.add(a, b);
    ownSharedResources(root);
    expect(a.geometry).not.toBe(sharedGeometry);
    // One copy per shared resource, however many users.
    expect(b.geometry).toBe(a.geometry);
    expect(material.map).not.toBe(sharedMap);
    expect(material.map!.source).toBe(sharedMap.source);
    expect(material.normalMap).toBe(ownMap);
    // Freeing the model frees the copies, never the editor's originals.
    const disposed: string[] = [];
    sharedGeometry.addEventListener('dispose', () => disposed.push('shared geometry'));
    sharedMap.addEventListener('dispose', () => disposed.push('shared map'));
    a.geometry.addEventListener('dispose', () => disposed.push('copy geometry'));
    material.map!.addEventListener('dispose', () => disposed.push('copy map'));
    disposeObject(root);
    expect([...new Set(disposed)].sort()).toEqual(['copy geometry', 'copy map']);
    sharedGeometry.dispose();
    sharedMap.dispose();
  });
});
