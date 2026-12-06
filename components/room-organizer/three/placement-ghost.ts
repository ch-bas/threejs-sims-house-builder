import { disposeObject, type ThreeModule } from './builder-utils';
import { addDoorHeadTrim } from './builders/builders-structure';
import { fadeGroup } from './collision-tint';
import { createFurnitureModel } from './furniture-builders';
import { markOcclusionOverlay } from './occlusion-overlays';
import { placeWallFaceParts, setBackOpening } from './reveals';
import { revealsEnabled } from './texture-settings';
import type { GardenLook } from '../lib/seasons';
import type { FurnitureItem } from '../lib/types';
import type * as ThreeNS from 'three';

/** userData.type of the ghost group; furniture raycasts and rebuilds ignore it. */
export const PLACEMENT_GHOST_TAG = 'placement-ghost';

/** How see-through the ghost is. */
const GHOST_OPACITY = 0.7;
/** Emissive glow of a ghost that fits, and of one that collides. */
const GHOST_GLOW = 0x13707f;
const GHOST_BLOCKED = 0x9b1c1c;
/** The footprint pad under it: cyan where it fits, red where it collides. */
const PAD_FREE = 0x7ff3ff;
const PAD_BLOCKED = 0xe45248;
const PAD_OPACITY = 0.45;
/** How far the pad reaches past the footprint, so it shows around the item (m). */
const PAD_MARGIN = 0.08;
/** Pad height over the floor: clear of the floor plane (coplanar faces z-fight, #276). */
const PAD_LIFT = 0.012;

export interface PlacementGhostMesh {
  group: ThreeNS.Group;
  /** Recolour for a colliding spot or a free one. Allocation-free. */
  setColliding(colliding: boolean): void;
  /**
   * Stand the item where it will be built: a door or window back in its
   * reveal (#758), a barn door's leaf or a window's shutters on the face
   * the wall gives them (`outsideSide`, #1034).
   */
  setSetback(setback: number, outsideSide?: -1 | 0 | 1, shutters?: readonly [boolean, boolean]): void;
  /** Detach and free it, all but the shared pad material. */
  dispose(): void;
}

/**
 * The pad's material, made once and kept: freeing it with each ghost let the
 * renderer drop its shader program, so every pick compiled it again. One
 * ghost is held at a time, so sharing its colour is safe.
 */
let padMaterial: ThreeNS.MeshBasicMaterial | null = null;

function sharedPadMaterial(THREE: ThreeModule): ThreeNS.MeshBasicMaterial {
  padMaterial ??= new THREE.MeshBasicMaterial({ color: PAD_FREE, transparent: true, opacity: PAD_OPACITY, depthWrite: false });
  return padMaterial;
}

/**
 * The placement ghost's 3D preview (#463 d): the item's own mesh, faded and
 * glowing, casting no shadow (the shadow map is static between edits). The
 * builders make fresh materials per item, so the fade touches nothing else;
 * remove it with `removeAndDispose`.
 */
export function buildPlacementGhost(THREE: ThreeModule, item: FurnitureItem, storeyHeight: number, look?: GardenLook): PlacementGhostMesh {
  // A tree or hedge in the scene's season (#1121), as it will be built.
  const model = createFurnitureModel(THREE, item, false, storeyHeight, 0, undefined, undefined, look);
  // The ghost is set back as it moves over an outer wall: a door carries
  // its head trim hidden, for `setSetback` to show (#758).
  if (revealsEnabled()) addDoorHeadTrim({ THREE, item, hasCollision: false, baseColor: item.color, opacity: 1, storeyHeight }, model);
  fadeGroup(model, GHOST_OPACITY);
  const glowing: ThreeNS.MeshStandardMaterial[] = [];
  model.traverse((node) => {
    node.castShadow = false;
    node.receiveShadow = false;
    const material = (node as ThreeNS.Mesh).material as ThreeNS.Material | ThreeNS.Material[] | undefined;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      // Drawn over the floor and the furniture it passes through.
      m.depthWrite = false;
      const standard = m as ThreeNS.MeshStandardMaterial;
      if (standard.emissive) glowing.push(standard);
    }
  });
  // The footprint, so the spot reads from any camera angle.
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(item.width + 2 * PAD_MARGIN, item.depth + 2 * PAD_MARGIN), sharedPadMaterial(THREE));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = PAD_LIFT;
  // The model and its pad side by side: a set-back moves the model alone.
  const group = new THREE.Group();
  group.add(model, pad);
  group.userData.type = PLACEMENT_GHOST_TAG;
  markOcclusionOverlay(group);
  group.visible = false;
  let current: boolean | null = null;
  const setColliding = (colliding: boolean): void => {
    if (current === colliding) return;
    current = colliding;
    for (const m of glowing) m.emissive.setHex(colliding ? GHOST_BLOCKED : GHOST_GLOW);
    pad.material.color.setHex(colliding ? PAD_BLOCKED : PAD_FREE);
  };
  setColliding(false);
  const setSetback = (setback: number, outsideSide?: -1 | 0 | 1, shutters?: readonly [boolean, boolean]): void => {
    setBackOpening(model, setback);
    if (outsideSide !== undefined) placeWallFaceParts(model, outsideSide, item.depth, shutters);
  };
  const dispose = (): void => {
    group.removeFromParent();
    group.remove(pad);
    pad.geometry.dispose();
    disposeObject(group);
  };
  return { group, setColliding, setSetback, dispose };
}
