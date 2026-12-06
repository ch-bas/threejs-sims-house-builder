import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pickSceneSurface } from './eyedropper-pick';
import { STOREY_KEY } from './room-builder';

/** A floor, a north wall, a partition and a piece, looked at straight down or from the room. */
function scene(): { scene: THREE.Scene; top: THREE.PerspectiveCamera; side: THREE.PerspectiveCamera } {
  const root = new THREE.Scene();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial());
  floor.userData.type = 'floor';
  floor.userData[STOREY_KEY] = 1;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 0.1).translate(0, 1.5, -3), new THREE.MeshStandardMaterial());
  wall.userData.type = 'wall';
  wall.userData.wallId = 'north';
  const partition = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 2).translate(-3, 1.25, 0), new THREE.MeshStandardMaterial());
  partition.userData.type = 'interior-wall';
  partition.userData.wallId = 'p1';
  const piece = new THREE.Group();
  piece.userData.type = 'furniture';
  piece.userData.id = 'sofa-1';
  piece.add(new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 0.9).translate(2, 0.4, 0), new THREE.MeshStandardMaterial()));
  // A selection outline over the sofa is see-through.
  const outline = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 1).translate(2, 0.5, 0), new THREE.MeshBasicMaterial());
  outline.userData.type = 'selection-outline';
  root.add(floor, wall, partition, piece, outline);
  root.updateMatrixWorld(true);
  const top = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  top.position.set(0, 20, 0);
  top.lookAt(0, 0, 0);
  top.updateMatrixWorld(true);
  const side = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  side.position.set(0, 1.5, 2);
  side.lookAt(0, 1.5, -3);
  side.updateMatrixWorld(true);
  return { scene: root, top, side };
}

/** Where a world point lands in normalised device coordinates. */
function ndcOf(camera: THREE.Camera, x: number, y: number, z: number): { x: number; y: number } {
  const p = new THREE.Vector3(x, y, z).project(camera);
  return { x: p.x, y: p.y };
}

describe('the eyedropper raycast (#1116)', () => {
  it('picks the piece, through a selection outline', () => {
    const { scene: root, top } = scene();
    expect(pickSceneSurface(THREE, root, top, ndcOf(top, 2, 0.8, 0))).toEqual({ kind: 'item', itemId: 'sofa-1' });
  });

  it('picks the floor with its storey', () => {
    const { scene: root, top } = scene();
    expect(pickSceneSurface(THREE, root, top, ndcOf(top, 0, 0, 2))).toEqual({ kind: 'floor', storey: 1 });
  });

  it('picks a partition and the outer wall, with a probe on the viewer\'s side', () => {
    const { scene: root, top, side } = scene();
    const partition = pickSceneSurface(THREE, root, top, ndcOf(top, -3, 2.5, 0));
    expect(partition).toMatchObject({ kind: 'partition', wallId: 'p1', storey: null });
    const wall = pickSceneSurface(THREE, root, side, ndcOf(side, 0, 1.5, -2.95));
    expect(wall).toMatchObject({ kind: 'shell', side: 'north' });
    // The face looked at faces the room: the probe stands in front of it.
    expect(wall?.kind === 'shell' && wall.probe.z).toBeGreaterThan(-2.95);
  });

  it('passes over hidden things and finds nothing in empty sky', () => {
    const { scene: root, top } = scene();
    root.children.find((child) => child.userData.type === 'furniture')!.visible = false;
    expect(pickSceneSurface(THREE, root, top, ndcOf(top, 2, 0.8, 0))).toEqual({ kind: 'floor', storey: 1 });
    expect(pickSceneSurface(THREE, root, top, { x: 0.99, y: 0.99 })).toBeNull();
  });
});
