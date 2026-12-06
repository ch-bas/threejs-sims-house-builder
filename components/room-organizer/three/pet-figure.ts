import type * as ThreeNS from 'three';

/**
 * The pet that walks in EXPLORE (#1123): a small four-legged figure built
 * from a handful of primitives, its legs, head and tail on pivots so a trot,
 * a nap curled up and eating with the head down are rotations, not a rig.
 * Loaded with the pet's runtime (`hooks/pet-runtime.ts`), never up front.
 *
 * The root's origin is at the feet, facing +z, and the root carries
 * `PET_SCALE`: the walkers' ground disc (three/contact-shadow) is sized for a
 * person and shrinks with the root's scale, so the model is built that much
 * larger and the root brings it back to a pet's size.
 */

type ThreeModule = typeof import('./three-runtime');

/** The root's scale; the model is built at 1 / PET_SCALE. */
export const PET_SCALE = 0.55;
/** The pet's size, in metres: nose to tail, shoulder height. */
const LENGTH = 0.6;
const SHOULDER = 0.3;
/** The body's resting height over the feet (in model units): the legs' length. */
const LEG_LENGTH = (SHOULDER * 0.55) / PET_SCALE;

export interface PetRig {
  /** The body's pivot over the legs: lowered for a nap. */
  body: ThreeNS.Object3D;
  head: ThreeNS.Object3D;
  tail: ThreeNS.Object3D;
  /** Front left, front right, back left, back right: hip pivots. */
  legs: readonly ThreeNS.Object3D[];
}

export interface PetFigure {
  group: ThreeNS.Group;
  rig: PetRig;
}

/** The pet's figure in `colour` (the placed item's), one material for the fur and one for the nose. */
export function buildPetFigure(THREE: ThreeModule, colour: ThreeNS.ColorRepresentation): PetFigure {
  const k = 1 / PET_SCALE;
  const fur = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.6 });
  const part = (geometry: ThreeNS.BufferGeometry, material: ThreeNS.Material): ThreeNS.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    // Like the walkers (#670): a moving figure casts no shadow; its disc grounds it.
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  };

  const group = new THREE.Group();
  group.scale.setScalar(PET_SCALE);
  const legLength = LEG_LENGTH;
  const body = new THREE.Group();
  body.position.y = legLength;
  group.add(body);

  const bodyRadius = 0.11 * k;
  const torso = part(new THREE.SphereGeometry(bodyRadius, 14, 10), fur);
  torso.scale.set(1, 0.9, (LENGTH * 0.42 * k) / bodyRadius);
  torso.position.y = bodyRadius * 0.6;
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, bodyRadius * 1.2, LENGTH * 0.36 * k);
  body.add(head);
  const headRadius = 0.075 * k;
  const skull = part(new THREE.SphereGeometry(headRadius, 14, 10), fur);
  head.add(skull);
  const snout = part(new THREE.SphereGeometry(headRadius * 0.55, 10, 8), fur);
  snout.scale.set(1, 0.8, 1.2);
  snout.position.set(0, -headRadius * 0.25, headRadius * 0.85);
  head.add(snout);
  const nose = part(new THREE.SphereGeometry(headRadius * 0.18, 8, 6), dark);
  nose.position.set(0, -headRadius * 0.12, headRadius * 1.45);
  head.add(nose);
  const earGeometry = new THREE.ConeGeometry(headRadius * 0.38, headRadius * 0.8, 8);
  for (const side of [-1, 1]) {
    const ear = part(earGeometry, fur);
    ear.position.set(side * headRadius * 0.55, headRadius * 0.85, -headRadius * 0.1);
    ear.rotation.z = -side * 0.25;
    head.add(ear);
    const eye = part(new THREE.SphereGeometry(headRadius * 0.12, 6, 6), dark);
    eye.position.set(side * headRadius * 0.4, headRadius * 0.2, headRadius * 0.82);
    head.add(eye);
  }

  const tail = new THREE.Group();
  tail.position.set(0, bodyRadius * 0.9, -LENGTH * 0.38 * k);
  body.add(tail);
  const tailLength = LENGTH * 0.4 * k;
  const tailMesh = part(new THREE.CylinderGeometry(0.012 * k, 0.025 * k, tailLength, 8), fur);
  tailMesh.position.y = tailLength / 2;
  tail.add(tailMesh);
  tail.rotation.x = -0.9;

  const legGeometry = new THREE.CylinderGeometry(0.022 * k, 0.018 * k, legLength, 8);
  legGeometry.translate(0, -legLength / 2, 0);
  const pawGeometry = new THREE.SphereGeometry(0.027 * k, 8, 6);
  const legs: ThreeNS.Object3D[] = [];
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const hip = new THREE.Group();
    hip.position.set(x * 0.06 * k, 0, z * LENGTH * 0.26 * k);
    body.add(hip);
    hip.add(part(legGeometry, fur));
    const paw = part(pawGeometry, fur);
    paw.position.set(0, -legLength + 0.01 * k, 0.01 * k);
    paw.scale.set(1, 0.6, 1.3);
    hip.add(paw);
    legs.push(hip);
  }
  return { group, rig: { body, head, tail, legs } };
}


/** A trot: diagonal legs together, a small bob, the tail up and wagging. `phase` advances with the stride. */
export function poseTrot(rig: PetRig, phase: number): void {
  const swing = Math.sin(phase) * 0.55;
  rig.legs.forEach((leg, index) => {
    // Front left with back right, front right with back left.
    leg.rotation.x = index === 0 || index === 3 ? swing : -swing;
    leg.rotation.z = 0;
  });
  rig.body.position.y = LEG_LENGTH * (1 + Math.abs(Math.cos(phase)) * 0.04);
  rig.body.rotation.x = 0;
  rig.head.rotation.x = Math.sin(phase * 2) * 0.05;
  rig.tail.rotation.x = -0.7;
  rig.tail.rotation.z = Math.sin(phase * 0.5) * 0.4;
}

/** Standing: legs straight, head up; `wag` (radians) swings the tail. */
export function poseStand(rig: PetRig, wag = 0): void {
  for (const leg of rig.legs) {
    leg.rotation.x = 0;
    leg.rotation.z = 0;
  }
  rig.body.position.y = LEG_LENGTH;
  rig.body.rotation.x = 0;
  rig.head.rotation.x = 0;
  rig.tail.rotation.x = -0.9;
  rig.tail.rotation.z = wag;
}

/** Eating: standing with the head down in the bowl; `chew` nods it. */
export function poseEat(rig: PetRig, chew: number): void {
  poseStand(rig);
  rig.head.rotation.x = 0.75 + Math.sin(chew) * 0.08;
  rig.body.rotation.x = 0.08;
}

/** Curled up asleep: the legs folded under, the body on the ground, the head down, the tail round. */
export function poseNap(rig: PetRig): void {
  rig.legs.forEach((leg, index) => {
    leg.rotation.x = index < 2 ? -1.35 : 1.35;
    leg.rotation.z = 0;
  });
  rig.body.position.y = LEG_LENGTH * 0.22;
  rig.body.rotation.x = 0;
  rig.head.rotation.x = 0.35;
  rig.tail.rotation.x = -1.45;
  rig.tail.rotation.z = 1.1;
}
