import type { FacePose } from '../lib/face-motion';
import type * as ThreeNS from 'three';

/**
 * A person's face moved by its bones (#1196): the Rocketbox rig carries a
 * face rig (jaw, eyelids, lip corners) the skin follows, so blinks, a
 * talking jaw and a smile cost no bytes; of the face shapes (morph
 * targets) the files keep only three, for the walkers' expressions
 * (three/person-expression.ts, #1209). No clip moves these bones (the
 * build holds the face still), so what is written here stays until the
 * next write. The poses (lib/face-motion) are 0 to 1; these are the bone
 * moves at 1, found on the reference rigs, in the bones' own units (the
 * rigs are in metres).
 */

/** The upper lid comes down this far (along its local x) to shut. */
const LID_TOP = -0.013;
/** The lower lid comes up this far to meet it. */
const LID_BOTTOM = 0.003;
/** For smiling eyes (#1209) the lower lids and the cheeks rise this far (local x). */
const LID_SQUINT = 0.005;
const CHEEK_UP = 0.004;
/** The jaw opens this far round its local z (radians): a wide syllable. */
const JAW_OPEN = (8 * Math.PI) / 180;
/** The lip corners rise (local x) and draw out (local z, mirrored) this far for a smile. */
const SMILE_UP = 0.008;
const SMILE_OUT = 0.005;
/** And draw in this far for a rounded vowel. */
const ROUND_IN = 0.003;

interface Moved {
  bone: ThreeNS.Object3D;
  rest: ThreeNS.Vector3;
}

/** The face bones of one person, with their rest pose. */
export interface PersonFace {
  lids: { top: Moved[]; bottom: Moved[] };
  jaw: { bone: ThreeNS.Object3D; rest: ThreeNS.Quaternion } | null;
  /** Left then right. */
  corners: Moved[];
  cheeks: Moved[];
  /** The pose last written, so an unchanged face writes nothing. */
  last: FacePose;
  /** A scratch quaternion for the jaw. */
  turn: ThreeNS.Quaternion;
  axis: ThreeNS.Vector3;
}

/**
 * The face of a person (`clonePerson`'s root), or null for a body without
 * a face rig. Read once, after the clone, while the face is at rest.
 */
export function createPersonFace(THREE: typeof import('./three-runtime'), root: ThreeNS.Object3D): PersonFace | null {
  const find = (name: string): ThreeNS.Object3D | null => root.getObjectByName(name) ?? null;
  const moved = (name: string): Moved | null => {
    const bone = find(name);
    return bone ? { bone, rest: bone.position.clone() } : null;
  };
  const present = (list: Array<Moved | null>): Moved[] => list.filter((entry): entry is Moved => entry !== null);
  const jaw = find('Bip01_MJaw');
  const face: PersonFace = {
    lids: {
      top: present([moved('Bip01_LEyeBlinkTop'), moved('Bip01_REyeBlinkTop')]),
      bottom: present([moved('Bip01_LEyeBlinkBottom'), moved('Bip01_REyeBlinkBottom')]),
    },
    jaw: jaw ? { bone: jaw, rest: jaw.quaternion.clone() } : null,
    corners: present([moved('Bip01_LMouthCorner'), moved('Bip01_RMouthCorner')]),
    cheeks: present([moved('Bip01_LCheek'), moved('Bip01_RCheek')]),
    last: { blink: 0, jaw: 0, round: 0, smile: 0, squint: 0 },
    turn: new THREE.Quaternion(),
    axis: new THREE.Vector3(0, 0, 1),
  };
  if (!face.jaw && face.lids.top.length === 0 && face.corners.length < 2) return null;
  return face;
}

/** Whether two poses look the same (within a hair). */
function samePose(a: Readonly<FacePose>, b: Readonly<FacePose>): boolean {
  return (
    Math.abs(a.blink - b.blink) < 1e-3 &&
    Math.abs(a.jaw - b.jaw) < 1e-3 &&
    Math.abs(a.round - b.round) < 1e-3 &&
    Math.abs(a.smile - b.smile) < 1e-3 &&
    Math.abs(a.squint - b.squint) < 1e-3
  );
}

/** Puts the face in `pose`; true when anything moved (a repaint). Allocation-free. */
export function poseFace(face: PersonFace, pose: Readonly<FacePose>): boolean {
  if (samePose(face.last, pose)) return false;
  face.last.blink = pose.blink;
  face.last.jaw = pose.jaw;
  face.last.round = pose.round;
  face.last.smile = pose.smile;
  face.last.squint = pose.squint;
  for (const lid of face.lids.top) lid.bone.position.set(lid.rest.x + LID_TOP * pose.blink, lid.rest.y, lid.rest.z);
  for (const lid of face.lids.bottom) lid.bone.position.set(lid.rest.x + LID_BOTTOM * pose.blink + LID_SQUINT * pose.squint, lid.rest.y, lid.rest.z);
  for (const cheek of face.cheeks) cheek.bone.position.set(cheek.rest.x + CHEEK_UP * pose.squint, cheek.rest.y, cheek.rest.z);
  if (face.jaw) {
    face.turn.setFromAxisAngle(face.axis, JAW_OPEN * pose.jaw);
    face.jaw.bone.quaternion.copy(face.jaw.rest).multiply(face.turn);
  }
  // The rigs mirror the corners: out is +z on the left, −z on the right.
  const out = SMILE_OUT * pose.smile - ROUND_IN * pose.round;
  face.corners.forEach((corner, i) => {
    const side = i === 0 ? 1 : -1;
    corner.bone.position.set(corner.rest.x + SMILE_UP * pose.smile, corner.rest.y, corner.rest.z + side * out);
  });
  return true;
}
