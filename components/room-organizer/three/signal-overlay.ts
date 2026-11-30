import { SIGNAL_RING_COUNT, signalRingRadius } from '../lib/plan-export/plan-geometry';
import { markOcclusionOverlay } from './occlusion-overlays';
import { ROOM_OBJECT_TAGS } from './room-builder';
import type { FurnitureItem } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

const WIFI_RING_COLORS = [0x00ff00, 0xffff00, 0xff6600] as const;
const CCTV_RING_COLORS = [0x0088ff, 0x00ddff, 0x8800ff] as const;

export function addSignalOverlays(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  items: readonly FurnitureItem[],
  yOffset = 0
): void {
  for (const item of items) {
    if (!item.position || !item.signalRange) continue;
    if (item.isWiFiAccessPoint) {
      addRings(THREE, scene, item.position, item.signalRange, WIFI_RING_COLORS, 0.3, 0.08, yOffset);
    } else if (item.isCCTV) {
      addRings(THREE, scene, item.position, item.signalRange, CCTV_RING_COLORS, 0.25, 0.06, yOffset);
    }
  }
}

function addRings(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  position: { x: number; z: number },
  range: number,
  colors: readonly number[],
  startOpacity: number,
  opacityFalloff: number,
  yOffset: number
): void {
  // The same rings as the plan and the exports (#559).
  for (let i = 1; i <= SIGNAL_RING_COUNT; i++) {
    const radius = signalRingRadius(range, i);
    const geometry = new THREE.RingGeometry(radius - 0.05, radius + 0.05, 64);
    const material = new THREE.MeshBasicMaterial({
      color: colors[i - 1]!,
      transparent: true,
      opacity: startOpacity - (i - 1) * opacityFalloff,
      side: THREE.DoubleSide,
      // UI overlay: bypass tone mapping so the range-ring colour coding
      // hits its exact hex, and don't write depth so concentric/overlapping
      // rings from nearby sources don't punch holes in each other.
      toneMapped: false,
      depthWrite: false,
    });
    const mesh = markOcclusionOverlay(new THREE.Mesh(geometry, material));
    mesh.position.set(position.x, yOffset + 0.01, position.z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 980;
    mesh.userData.type = ROOM_OBJECT_TAGS.Signal;
    scene.add(mesh);
  }
}
