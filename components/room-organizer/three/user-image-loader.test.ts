import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from '../lib/constants';
import { createFurnitureModel } from './furniture-builders';
import { coverCrop, photoPlane } from './user-image-loader';
import { photoSurfaceOf } from './user-image-textures';

const REF = `sha256-${'c'.repeat(64)}`;

describe('photo cover crop (#1111)', () => {
  it('fills the surface, cropping the long side of the image, centred', () => {
    // A 3:2 photo on a square frame shows two thirds of its width.
    expect(coverCrop(1.5, 1)).toEqual({ x: 1 / 1.5, y: 1 });
    // A portrait photo on a wide TV shows a band of its height.
    expect(coverCrop(0.5, 2)).toEqual({ x: 1, y: 0.25 });
    expect(coverCrop(1, 1)).toEqual({ x: 1, y: 1 });
  });
});

/** The item built with a photo, its plane added as the scene adds it, and the plane apart from every other visible part. */
function dressed(type: string): { plane: THREE.Box3; parts: THREE.Box3[] } {
  const entry = FURNITURE_CATALOG.find((candidate) => candidate.type === type)!;
  const group = createFurnitureModel(THREE, makeItem({ ...entry, id: type, photoRef: REF }), false);
  const surface = photoSurfaceOf(group)!;
  expect(surface).toBeDefined();
  const texture = new THREE.Texture({ width: 300, height: 200 } as never);
  const mesh = photoPlane(THREE, texture, surface);
  group.add(mesh);
  for (const cover of surface.covers ?? []) cover.visible = false;
  group.updateMatrixWorld(true);
  const parts: THREE.Box3[] = [];
  group.traverse((node) => {
    if (node !== mesh && node.visible && (node as THREE.Mesh).isMesh) parts.push(new THREE.Box3().setFromObject(node));
  });
  return { plane: new THREE.Box3().setFromObject(mesh), parts };
}

describe('photo planes (#1111)', () => {
  it("puts a TV's photo in front of the screen and the bezel", () => {
    const { plane, parts } = dressed('tv');
    // The screen looks along −z: the plane is nearer the viewer than every
    // part at its height (the stand below reaches further forward).
    const level = parts.filter((part) => part.max.y > plane.min.y + 1e-6 && part.min.y < plane.max.y - 1e-6);
    expect(level.length).toBeGreaterThanOrEqual(2);
    for (const part of level) expect(plane.max.z).toBeLessThan(part.min.z);
  });

  it("puts a frame's photo in front of the frame and the canvas", () => {
    const { plane, parts } = dressed('painting');
    for (const part of parts) expect(plane.min.z).toBeGreaterThan(part.max.z);
  });

  it("lays a rug's photo on top of the rug", () => {
    const { plane, parts } = dressed('rug');
    for (const part of parts) expect(plane.min.y).toBeGreaterThan(part.max.y);
  });
});
