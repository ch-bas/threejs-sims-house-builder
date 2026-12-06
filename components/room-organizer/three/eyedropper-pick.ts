import { STOREY_KEY } from './room-builder';
import type { ThreeModule } from './builder-utils';
import type { ScenePick } from '../lib/eyedropper';
import type { WallId } from '../lib/types';
import type * as ThreeNS from 'three';

/**
 * What the eyedropper's tap hit in the 3D scene (#1116), by raycast: the
 * first shown, opaque surface under the pointer, read back to the part of the
 * house it belongs to. No pixels are read; lib/eyedropper.ts turns the pick
 * into the colour the house stores.
 */

/** Scene helpers a tap goes through: outlines, Wi-Fi rings, camera cones. */
const SEE_THROUGH: ReadonlySet<string> = new Set(['selection-outline', 'wall-selection', 'wifi-signal', 'camera-vision']);
/** How far off the hit face the probe point sits: it says which side of a wall the viewer is on. */
const PROBE = 0.15;
const WALL_SIDES: ReadonlySet<string> = new Set<WallId>(['north', 'south', 'east', 'west']);

function shown(node: ThreeNS.Object3D): boolean {
  for (let current: ThreeNS.Object3D | null = node; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

function solid(node: ThreeNS.Object3D): boolean {
  const mesh = node as ThreeNS.Mesh;
  if (!mesh.isMesh) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.some((material) => material.visible && !(material.transparent && material.opacity < 0.5));
}

export function pickSceneSurface(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  camera: ThreeNS.Camera,
  ndc: { x: number; y: number }
): ScenePick | null {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
  for (const hit of raycaster.intersectObjects(scene.children, true)) {
    if (!shown(hit.object)) continue;
    let furniture: ThreeNS.Object3D | null = null;
    let tagged: ThreeNS.Object3D | null = null;
    let top: ThreeNS.Object3D = hit.object;
    let skip = false;
    for (let current: ThreeNS.Object3D | null = hit.object; current && current !== scene; current = current.parent) {
      const type = current.userData.type as string | undefined;
      if (type !== undefined && SEE_THROUGH.has(type)) skip = true;
      if (type === 'furniture') furniture ??= current;
      if (type === 'wall' || type === 'interior-wall' || type === 'floor') tagged ??= current;
      top = current;
    }
    if (skip) continue;
    // A furniture group's glass (a shower screen) still picks the piece.
    if (furniture && typeof furniture.userData.id === 'string') return { kind: 'item', itemId: furniture.userData.id };
    if (!solid(hit.object)) continue;
    const storey = typeof top.userData[STOREY_KEY] === 'number' ? (top.userData[STOREY_KEY] as number) : null;
    const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3();
    const probe = { x: hit.point.x + normal.x * PROBE, z: hit.point.z + normal.z * PROBE };
    const type = tagged?.userData.type as string | undefined;
    const wallId = tagged?.userData.wallId as string | undefined;
    if (type === 'interior-wall' && wallId) return { kind: 'partition', wallId, probe, normal: { x: normal.x, z: normal.z }, storey };
    if (type === 'wall' && wallId && WALL_SIDES.has(wallId)) return { kind: 'shell', side: wallId as WallId, probe, storey };
    if (type === 'floor') return { kind: 'floor', storey };
    // The first solid thing hit stores no colour (the roof, the ground): nothing to take.
    return null;
  }
  return null;
}
