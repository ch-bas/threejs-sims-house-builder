import { itemForStorey, storeyHeight, underRoof } from '../lib/storeys';
import { arModeScale, type ArItemPick, type ArMode } from '../lib/webxr-ar';
import { buildExportBuilding, prepareExportBuilding } from './building-export';
import { createFurnitureModel } from './furniture-builders';
import { stripDetailMaps } from './furniture-materials';
import type { RoomLayout } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/** The name of the node the AR session places. */
export const AR_MODEL_NAME = 'ArModel';

/**
 * `object` inside a new node at `scale`, centred over the node's origin with
 * its lowest point on y = 0: placing the node on a hit puts the model's
 * base on the surface (as the USDZ's table model, #937).
 */
export function standOnOrigin(THREE: ThreeModule, object: ThreeNS.Object3D, scale: number): ThreeNS.Group {
  const model = new THREE.Group();
  model.name = AR_MODEL_NAME;
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  if (!box.isEmpty()) {
    const centre = box.getCenter(new THREE.Vector3());
    object.position.set(object.position.x - centre.x, object.position.y - box.min.y, object.position.z - centre.z);
  }
  model.scale.setScalar(scale);
  model.add(object);
  // Hidden until the player taps a surface.
  model.visible = false;
  return model;
}

/**
 * The model an AR session places (#1119): the whole building at table size
 * (the GLB's layout-built graph, detail and relief maps already stripped),
 * or one item life-size, built as the storey it stands on builds it (its
 * height under a roof), unmirrored only by its own scale. The caller owns
 * the result and frees it with `disposeObject`.
 */
export async function buildArModel(THREE: ThreeModule, layout: RoomLayout, mode: ArMode, pick: ArItemPick | null): Promise<ThreeNS.Group> {
  if (mode === 'house' || !pick) {
    await prepareExportBuilding(THREE, layout);
    return standOnOrigin(THREE, buildExportBuilding(THREE, layout), arModeScale('house'));
  }
  const floor = layout.floors[pick.floorIndex]!;
  const item = itemForStorey(pick.item, floor, underRoof(layout, pick.floorIndex));
  const group = createFurnitureModel(THREE, item, false, storeyHeight(floor));
  stripDetailMaps(group);
  group.name = pick.item.name;
  group.scale.x = pick.item.mirrored ? -1 : 1;
  return standOnOrigin(THREE, group, arModeScale('item'));
}

/** The ring that shows where a tap would place the model; hidden until the hit test finds a surface. */
export function buildReticle(THREE: ThreeModule): ThreeNS.Mesh {
  const geometry = new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2);
  const reticle = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x5eead4 }));
  reticle.name = 'ArReticle';
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  return reticle;
}

/**
 * The session's lights: a sky light and one sun, no shadows. A phone in AR
 * draws the camera feed too; the editor's shadow maps and lamp pool stay out.
 */
export function buildArLights(THREE: ThreeModule): ThreeNS.Object3D[] {
  const sky = new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.4);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(1, 3, 2);
  return [sky, sun];
}
