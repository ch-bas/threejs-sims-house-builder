import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { isOcclusionOverlay } from './occlusion-overlays';
import { WALKER_MOODS_CAPACITY, createWalkerMoods } from './walker-moods';

describe('walker mood diamonds (#617)', () => {
  it('is one mesh for every walker: one draw call, no light, no shadow', () => {
    const scene = new THREE.Scene();
    const moods = createWalkerMoods(THREE, scene);
    moods.begin();
    for (let i = 0; i < 5; i++) moods.put(i, 2, 0, 0x43d15a, 1);
    expect(moods.end()).toBe(true);
    const meshes: THREE.Object3D[] = [];
    let lights = 0;
    scene.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) meshes.push(node);
      if ((node as THREE.Light).isLight) lights += 1;
    });
    expect(meshes).toEqual([moods.mesh]);
    expect(moods.mesh.count).toBe(5);
    expect(lights).toBe(0);
    expect(moods.mesh.castShadow).toBe(false);
    expect(isOcclusionOverlay(moods.mesh)).toBe(true);
    expect((moods.mesh.material as THREE.Material).type).toBe('MeshBasicMaterial');
  });

  it('places and colours each diamond, the colour in the working space', () => {
    const scene = new THREE.Scene();
    const moods = createWalkerMoods(THREE, scene);
    moods.begin();
    moods.put(1, 2, 3, 0xff0000, 1.5);
    moods.end();
    const matrix = new THREE.Matrix4();
    moods.mesh.getMatrixAt(0, matrix);
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    matrix.decompose(position, new THREE.Quaternion(), scale);
    expect(position.toArray()).toEqual([1, 2, 3]);
    expect(scale.x).toBeCloseTo(1.5);
    const colour = new THREE.Color();
    moods.mesh.getColorAt(0, colour);
    expect(colour.getHex()).toBe(0xff0000);
  });

  it('uploads nothing when nothing moved or changed colour', () => {
    const scene = new THREE.Scene();
    const moods = createWalkerMoods(THREE, scene);
    const frame = (x: number, colour: number) => {
      moods.begin();
      moods.put(x, 2.02, 0.3, colour, 1);
      moods.put(-0.7, 1.62, 1.1, 0xffb300, 1.35);
      return moods.end();
    };
    expect(frame(0.1, 0x43d15a)).toBe(true);
    const matrixVersion = moods.mesh.instanceMatrix.version;
    const colourVersion = moods.mesh.instanceColor!.version;
    expect(frame(0.1, 0x43d15a)).toBe(false);
    expect(moods.mesh.instanceMatrix.version).toBe(matrixVersion);
    expect(moods.mesh.instanceColor!.version).toBe(colourVersion);
    expect(frame(0.2, 0x43d15a)).toBe(true);
    expect(moods.mesh.instanceColor!.version).toBe(colourVersion);
    expect(frame(0.2, 0xe53935)).toBe(true);
  });

  it('draws none when none is put, and ignores any past its capacity', () => {
    const scene = new THREE.Scene();
    const moods = createWalkerMoods(THREE, scene);
    moods.begin();
    for (let i = 0; i < WALKER_MOODS_CAPACITY + 5; i++) moods.put(i, 0, 0, 0xffffff, 1);
    moods.end();
    expect(moods.mesh.count).toBe(WALKER_MOODS_CAPACITY);
    moods.begin();
    expect(moods.end()).toBe(true);
    expect(moods.mesh.count).toBe(0);
    moods.begin();
    expect(moods.end()).toBe(false);
  });

  it('leaves the scene when disposed', () => {
    const scene = new THREE.Scene();
    const moods = createWalkerMoods(THREE, scene);
    moods.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
