import { sunHoursColour } from '../lib/sun-hours';
import { removeAndDispose } from './builder-utils';
import { markOcclusionOverlay } from './occlusion-overlays';
import type { Vec2 } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/** One room's floor and its hours: what the tint needs of `RoomSunHours`. */
export interface SunTint {
  outline: readonly Vec2[];
  holes: readonly (readonly Vec2[])[];
  hours: number;
}

/** The tag on the overlay's group, the one top-level object it adds. */
export const SUN_HOURS_TAG = 'sun-hours';

/** Over the floor, its zone patches and the snap grid (#276: a coplanar tint z-fights). */
const FLOOR_GAP = 0.012;
const OPACITY = 0.42;

/** A ring as a shape in the XY plane: (x, −z), so a −90° turn about X lays it on the floor at (x, z). */
function ringPoints<T extends ThreeNS.Path>(target: T, ring: readonly Vec2[]): T {
  ring.forEach((point, index) => {
    if (index === 0) target.moveTo(point.x, -point.z);
    else target.lineTo(point.x, -point.z);
  });
  return target;
}

/**
 * The sun-hours overlay in 3D (#1106): each room's floor tinted by its
 * approximate hours of direct sun, the plan's colours. One group, one mesh
 * per room; nothing in it casts or takes a shadow, and it is drawn over the
 * world like the Wi-Fi rings (no ambient occlusion, no depth write).
 */
export function buildSunHoursOverlay(THREE: ThreeModule, rooms: readonly SunTint[], floorY: number): ThreeNS.Group {
  const group = markOcclusionOverlay(new THREE.Group());
  group.userData.type = SUN_HOURS_TAG;
  for (const { outline, holes, hours } of rooms) {
    const shape = ringPoints(new THREE.Shape(), outline);
    for (const hole of holes) shape.holes.push(ringPoints(new THREE.Path(), hole));
    const [r, g, b] = sunHoursColour(hours);
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(`rgb(${r}, ${g}, ${b})`),
      transparent: true,
      opacity: OPACITY,
      // The Wi-Fi rings' own settings, so the tint shares their shader program.
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = floorY + FLOOR_GAP;
    mesh.renderOrder = 975;
    mesh.raycast = () => {};
    group.add(mesh);
  }
  return group;
}

/** Take the overlay out of the scene and free its geometry and materials. */
export function removeSunHoursOverlay(scene: ThreeNS.Scene): void {
  for (const child of scene.children.filter((obj) => obj.userData.type === SUN_HOURS_TAG)) removeAndDispose(scene, child);
}
