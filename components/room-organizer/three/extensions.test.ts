import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { disposeObject } from './builder-utils';
import { buildExportBuilding } from './building-export';
import { buildCovers } from './extensions';
import type { RoomLayout } from '../lib/types';

const house: RoomLayout = makeLayout({
  width: 8,
  height: 6,
  floors: [makeFloor(), makeFloor({ id: 'up', name: 'Upstairs', balconies: [{ id: 'b1', wall: 'south', at: 0, width: 2.4, depth: 1.2 }] })],
  grounds: [
    { id: 'g1', kind: 'deck', x: 4.4, z: -2, w: 3, d: 4, cover: 'pergola' },
    { id: 'g2', kind: 'paving', x: -8.6, z: -3, w: 3.2, d: 5.5, cover: 'carport' },
  ],
});

describe('exterior extensions in 3D (#1117)', () => {
  it('builds a pergola and a carport, nothing without a cover', () => {
    const covers = buildCovers(THREE, [{ id: 'a', kind: 'paving', x: 5, z: 0, w: 2, d: 2, cover: 'carport' }], undefined, 3);
    expect(covers?.children.map((child) => child.name)).toEqual(['Carport']);
    expect(buildCovers(THREE, [{ id: 'a', kind: 'paving', x: 5, z: 0, w: 2, d: 2 }], undefined, 3)).toBeNull();
    disposeObject(covers!);
  });

  it('puts the covers and the balcony in the GLB, the balcony on its storey above the floor below', () => {
    const root = buildExportBuilding(THREE, house);
    const names: string[] = [];
    root.traverse((node) => names.push(node.name));
    expect(names).toEqual(expect.arrayContaining(['Pergola', 'Carport', 'Balcony', 'Balcony slab', 'Balcony rail']));
    const upstairs = root.children.find((child) => child.name === 'Upstairs')!;
    const balcony = upstairs.getObjectByName('Balcony')!;
    const box = new THREE.Box3().setFromObject(balcony);
    expect(box.min.z).toBeGreaterThan(3);
    expect(box.max.z).toBeCloseTo(4.2, 2);
    expect(box.min.y).toBeGreaterThan(2);
    disposeObject(root);
  });
});
