import { markSharedGeometry } from './builder-utils';
import type { ExpressionFace } from '../lib/npc-expression';
import type * as ThreeNS from 'three';

/**
 * A person's expression on its face shapes (#1209; what it shows, in
 * lib/npc-expression.ts): the bodies keep three shapes each, `smile`,
 * `frown` and `browsUp` (scripts/build-people-rocketbox.mjs), on the head
 * and its cut-outs (lashes, hair). The eyelids are the face bones'
 * (three/person-face.ts). The weights live on the meshes, so a swap to the
 * sharp body (three/sharp-people.ts), which carries the same shapes, keeps
 * them.
 */

/** The face shapes the files carry, by name. */
export const FACE_SHAPE_NAMES = ['smile', 'frown', 'browsUp'] as const;
type ShapeName = (typeof FACE_SHAPE_NAMES)[number];

/** One mesh's shape slots, by name (-1 for one it lacks). */
interface ShapedMesh {
  influences: number[];
  slots: Readonly<Record<ShapeName, number>>;
}

/** The shaped meshes of a person, and the weights last written. */
export interface FaceShapes {
  meshes: readonly ShapedMesh[];
  last: Record<ShapeName, number>;
}

/**
 * The face shapes of a person (`clonePerson`'s root), or null for a body
 * without them (a file from before #1209, or the procedural figure).
 */
export function findFaceShapes(root: ThreeNS.Object3D): FaceShapes | null {
  const meshes: ShapedMesh[] = [];
  root.traverse((node) => {
    const mesh = node as ThreeNS.Mesh;
    const dictionary = mesh.morphTargetDictionary;
    const influences = mesh.morphTargetInfluences;
    if (!mesh.isMesh || !dictionary || !influences) return;
    const slot = (name: ShapeName) => (Object.hasOwn(dictionary, name) ? dictionary[name]! : -1);
    const slots = { smile: slot('smile'), frown: slot('frown'), browsUp: slot('browsUp') };
    if (slots.smile >= 0 || slots.frown >= 0 || slots.browsUp >= 0) meshes.push({ influences, slots });
  });
  return meshes.length > 0 ? { meshes, last: { smile: 0, frown: 0, browsUp: 0 } } : null;
}

/** Writes the shapes' weights from `face`; true when any changed (a repaint). Allocation-free. */
export function poseFaceShapes(shapes: FaceShapes, face: Readonly<ExpressionFace>): boolean {
  let changed = false;
  for (const name of FACE_SHAPE_NAMES) {
    const weight = face[name];
    if (Math.abs(shapes.last[name] - weight) < 1e-3) continue;
    shapes.last[name] = weight;
    changed = true;
    for (const mesh of shapes.meshes) {
      const slot = mesh.slots[name];
      if (slot >= 0) mesh.influences[slot] = weight;
    }
  }
  return changed;
}

/**
 * The export graph's people without their face shapes (#1209): the shapes
 * are for the walkers' expressions in the view, and a placed person stands
 * with none, so a GLB carries none. Each shaped mesh draws a copy of its
 * geometry without the shape attributes (the other attributes shared, the
 * copy marked shared so the export's disposal leaves them). In place;
 * returns how many meshes lost their shapes.
 */
export function stripFaceShapes(root: ThreeNS.Object3D): number {
  let stripped = 0;
  root.traverse((node) => {
    const mesh = node as ThreeNS.Mesh;
    if (!mesh.isMesh || Object.keys(mesh.geometry.morphAttributes).length === 0) return;
    const source = mesh.geometry;
    const copy = new (source.constructor as new () => ThreeNS.BufferGeometry)();
    copy.name = source.name;
    for (const [name, attribute] of Object.entries(source.attributes)) copy.setAttribute(name, attribute);
    copy.setIndex(source.index);
    for (const group of source.groups) copy.addGroup(group.start, group.count, group.materialIndex);
    if (source.boundingBox) copy.boundingBox = source.boundingBox.clone();
    if (source.boundingSphere) copy.boundingSphere = source.boundingSphere.clone();
    markSharedGeometry(copy);
    mesh.geometry = copy;
    delete mesh.morphTargetInfluences;
    delete mesh.morphTargetDictionary;
    stripped += 1;
  });
  return stripped;
}
