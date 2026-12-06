import { PLACEMENT_GHOST_TAG } from './placement-ghost';
import { isShellWallFace, STOREY_KEY } from './room-builder';
import type { ThreeModule } from './builder-utils';
import type { ScenePick } from '../lib/eyedropper';
import type { WallId } from '../lib/types';
import type * as ThreeNS from 'three';

/**
 * What the eyedropper's tap hit in the 3D scene (#1116), by raycast: the
 * first shown, solid surface under the pointer, read back to the part of the
 * house it belongs to. No pixels are read; lib/eyedropper.ts turns the pick
 * into the colour the house stores.
 *
 * Only surfaces that wear a stored colour answer: a piece, a partition's or
 * an outer wall's face, the floor and its zone patches. A baseboard, a reveal
 * lining, the plinth or the slab's underside stores none, so a tap on one
 * takes nothing rather than a colour that isn't what it shows.
 */

/** Scene helpers a tap goes through: outlines, previews, the placement ghost, labels, walkers, shadows. */
const SEE_THROUGH: ReadonlySet<string> = new Set([
  'selection-outline',
  'wall-selection',
  'wifi-signal',
  'camera-vision',
  PLACEMENT_GHOST_TAG,
  'interior-wall-preview',
  'interior-wall-ghost',
  'interior-wall-handle',
  'measurement',
  'item-label',
  'npc',
  'contact-shadow',
]);
/** How far off the hit face the probe point sits: it says which side of a wall the viewer is on. */
const PROBE = 0.15;
const WALL_SIDES: ReadonlySet<string> = new Set<WallId>(['north', 'south', 'east', 'west']);

function shown(node: ThreeNS.Object3D): boolean {
  for (let current: ThreeNS.Object3D | null = node; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

function materialsOf(node: ThreeNS.Object3D): ThreeNS.Material[] {
  const mesh = node as ThreeNS.Mesh;
  if (!mesh.isMesh) return [];
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/** A face drawn solid: not hidden, not a ghosted storey's see-through copy. */
function solid(node: ThreeNS.Object3D): boolean {
  return materialsOf(node).some((material) => material.visible && !(material.transparent && material.opacity < 1));
}

/** The storey's floor or one of its zone patches (`Floor <zone id>`): not the slab under it, the plinth or the entrance steps. */
function isFloorSurface(node: ThreeNS.Object3D): boolean {
  return node.name === 'Floor' || (node.name.startsWith('Floor ') && node.name !== 'Floor slab');
}

export function pickSceneSurface(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  camera: ThreeNS.Camera,
  ndc: { x: number; y: number },
  /** Which meshes are shell wall faces (room-builder's own record; tests pass their own). */
  isWallFace: (node: ThreeNS.Object3D) => boolean = isShellWallFace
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
    if (furniture) {
      // Another storey's ghosted piece is see-through; a piece's own glass (a shower screen) still picks it.
      if (furniture.userData.ghostFloor === true) continue;
      return typeof furniture.userData.id === 'string' ? { kind: 'item', itemId: furniture.userData.id } : null;
    }
    if (!solid(hit.object)) continue;
    // Only the tagged mesh itself wears the stored colour: a part hung on it doesn't.
    if (tagged !== hit.object) return null;
    const storey = typeof top.userData[STOREY_KEY] === 'number' ? (top.userData[STOREY_KEY] as number) : null;
    const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3();
    const probe = { x: hit.point.x + normal.x * PROBE, z: hit.point.z + normal.z * PROBE };
    const type = tagged.userData.type as string;
    const wallId = tagged.userData.wallId as string | undefined;
    if (type === 'interior-wall') {
      if (!wallId || tagged.name.startsWith('Baseboard')) return null;
      return { kind: 'partition', wallId, probe, normal: { x: normal.x, z: normal.z }, storey };
    }
    if (type === 'wall') {
      if (!wallId || !WALL_SIDES.has(wallId) || !isWallFace(tagged)) return null;
      return { kind: 'shell', side: wallId as WallId, probe, storey };
    }
    if (isFloorSurface(tagged)) return { kind: 'floor', at: { x: hit.point.x, z: hit.point.z }, storey };
    return null;
  }
  return null;
}
