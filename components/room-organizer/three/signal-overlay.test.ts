import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { coverageRings } from '../lib/plan-export/plan-geometry';
import { addSignalOverlays } from './signal-overlay';

describe('addSignalOverlays (#559)', () => {
  it('draws the rings the plan and the exports draw', () => {
    const items = [
      makeItem({ id: 'ap', type: 'wifi', isWiFiAccessPoint: true, signalRange: 10, position: { x: 1, z: 2 } }),
      makeItem({ id: 'cam', type: 'cctv', isCCTV: true, signalRange: 8, position: { x: -1, z: 0 } }),
    ];
    const scene = new THREE.Scene();
    addSignalOverlays(THREE, scene, items);
    const radii = scene.children
      .filter((child): child is THREE.Mesh<THREE.RingGeometry> => (child as THREE.Mesh).geometry instanceof THREE.RingGeometry)
      .map((ring) => (ring.geometry.parameters.innerRadius + ring.geometry.parameters.outerRadius) / 2);
    const plan = coverageRings(items).flatMap((rings) => rings.radii);
    expect(radii.sort((a, b) => a - b)).toEqual(plan.sort((a, b) => a - b).map((r) => expect.closeTo(r, 9)));
  });
});
