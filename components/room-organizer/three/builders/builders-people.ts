import { hashedPose, isPersonPose, personBodyIndex, personBodyOf } from '../../lib/person-look';
import { sitLift } from '../../lib/seat-surface';
import { type BuilderContext, cornerPositions, material, mesh } from '../builder-utils';
import { PEOPLE_CLIPS, clonePerson, findClip, getPeopleModel, hashSeed, pickBody, pickByBox, upperBodyOver, type PersonBody } from '../people-model';
import { FIGURE_HEIGHT, buildHumanFigure } from './human-figure';
import type { PersonSeatPose } from '../../lib/person-seat';
import type { FurnitureItem, PersonPose } from '../../lib/types';
import type * as ThreeNS from 'three';

export function buildPerson(ctx: BuilderContext): ThreeNS.Group {
  return buildRiggedPerson(ctx) ?? buildProceduralPerson(ctx);
}

/**
 * The clip each pose of a placed person samples (#1194, #1202). A clip
 * that isn't loaded yet (the everyday clips come with the second file)
 * falls back to the idle; the scene rebuilds placed people when it arrives.
 * Sampled once: no frame cost.
 */
const POSE_CLIPS: Readonly<Record<PersonPose, string>> = {
  standing: PEOPLE_CLIPS.idle,
  looking: PEOPLE_CLIPS.idleLook,
  talking: PEOPLE_CLIPS.talk,
  listening: PEOPLE_CLIPS.listen,
  phone: PEOPLE_CLIPS.phoneText,
  waving: PEOPLE_CLIPS.wave,
};

/**
 * How far into its clip (0 to 1) a chosen pose is held (#1202): a moment
 * that reads as the pose, the wave with the hand up.
 */
const CHOSEN_AT: Readonly<Record<PersonPose, number>> = {
  standing: 0.22,
  looking: 0.35,
  talking: 0.3,
  listening: 0.4,
  phone: 0.5,
  waving: 0.4,
};

/** The clip and how far into it (0 to 1) an unchosen placed person is posed, from its id's hash. */
export function placedPose(seed: number): { clip: string; at: number } {
  const { pose, at } = hashedPose(seed);
  return { clip: POSE_CLIPS[pose], at };
}

/** The clip and the moment a placed person is held in: its chosen pose (#1202), else its id's (`placedPose`). */
export function personPoseClip(item: Pick<FurnitureItem, 'id' | 'personPose'>): { clip: string; at: number } {
  if (isPersonPose(item.personPose)) return { clip: POSE_CLIPS[item.personPose], at: CHOSEN_AT[item.personPose] };
  return placedPose(hashSeed(item.id));
}

/**
 * A rigged person, the body chosen for it (#1201) or else the one its id's
 * hash picks (`personBodyOf`), held in its chosen still pose or else its
 * id's (`personPoseClip`, #1202), in its own clothes. Null until
 * people-rb.glb has loaded — the scene rebuilds furniture once it has (see
 * usePeopleModel).
 */
function buildRiggedPerson({ THREE, item, hasCollision, opacity, seat }: BuilderContext): ThreeNS.Group | null {
  const model = getPeopleModel();
  const people = model && pickBody(model, personBodyIndex(personBodyOf(item)));
  const idle = people && findClip(people, PEOPLE_CLIPS.idle);
  if (!people || !idle) return null;
  const person = clonePerson(people, { opacity, collision: hasCollision });
  const sitIdle = seat ? findClip(people, PEOPLE_CLIPS.sitIdle) : null;
  if (seat && sitIdle) return sitPerson(THREE, item, people, person, sitIdle, seat);
  const pose = personPoseClip(item);
  const clip = findClip(people, pose.clip);
  // Sample the clip once to leave the skeleton in a relaxed stance. The
  // mixer is dropped rather than stopped: stopping restores the bind pose.
  const mixer = new THREE.AnimationMixer(person);
  mixer.clipAction(clip ?? idle).play();
  mixer.update(clip ? clip.duration * pose.at : 0.6);
  person.scale.setScalar(item.height / people.height);
  const group = new THREE.Group();
  group.add(person);
  const halfW = item.width / 2;
  const halfD = item.depth / 2;
  pickByBox(THREE, group, new THREE.Box3(new THREE.Vector3(-halfW, 0, -halfD), new THREE.Vector3(halfW, item.height, halfD)));
  return group;
}

/** How far into the seated clip (0 to 1) a placed sitter is held. */
const SEATED_AT = 0.3;

/**
 * The seated clip a placed sitter is held in (#1216), as a walker on the
 * same seat sits: at a table or a desk the arms on the top (`sitTable`);
 * texting, the seated legs with the phone in the hands; else sitting idle.
 * A clip not loaded yet (the everyday clips come with the third file)
 * falls back to sitting idle; the scene rebuilds people when it arrives.
 */
function seatedClip(THREE: BuilderContext['THREE'], people: PersonBody, sitIdle: ThreeNS.AnimationClip, seat: PersonSeatPose): ThreeNS.AnimationClip {
  if (seat.pose === 'texting') {
    const phone = findClip(people, PEOPLE_CLIPS.phoneText);
    return phone ? upperBodyOver(THREE, sitIdle, phone) : sitIdle;
  }
  return (seat.atTop ? findClip(people, PEOPLE_CLIPS.sitTable) : null) ?? sitIdle;
}

/**
 * A placed person sitting on its seat (#1216). The group stands where the
 * hips go (the item's position, its place on the seat) and faces out of
 * the seat; the body stands where a walker's feet stand once seated, a
 * thigh in front of the hips (`sitHipBack`), so the sitting clip lands the
 * hips on the place, and is lifted (or lowered) to the seat's surface less
 * its sink, within the walkers' own bounds (hooks/use-npcs `sitLift`).
 */
function sitPerson(
  THREE: BuilderContext['THREE'],
  item: FurnitureItem,
  people: PersonBody,
  person: ThreeNS.Object3D,
  sitIdle: ThreeNS.AnimationClip,
  seat: PersonSeatPose
): ThreeNS.Group {
  const clip = seatedClip(THREE, people, sitIdle, seat);
  const mixer = new THREE.AnimationMixer(person);
  mixer.clipAction(clip).play();
  mixer.update(clip.duration * SEATED_AT);
  const scale = item.height / PERSON_REFERENCE_HEIGHT;
  person.scale.setScalar(item.height / people.height);
  const hipBack = people.sitHipBack * scale;
  const lift = sitLift(seat.seatHeight, seat.sink, people.sitSurfaceHeight * scale);
  person.position.set(0, lift, hipBack);
  const group = new THREE.Group();
  group.add(person);
  const halfW = item.width / 2;
  pickByBox(
    THREE,
    group,
    new THREE.Box3(new THREE.Vector3(-halfW, 0, -item.depth / 2), new THREE.Vector3(halfW, lift + item.height * SEATED_TOP, hipBack + SEATED_KNEES))
  );
  return group;
}

/** The height (m) the people files' measures are taken at (lib/person-measures). */
const PERSON_REFERENCE_HEIGHT = 1.75;
/** A sitter's head top as a share of its standing height. */
const SEATED_TOP = 0.76;
/** How far (m) in front of where the feet stand the knees and shoes reach. */
const SEATED_KNEES = 0.12;

function buildProceduralPerson({ THREE, item, hasCollision, opacity }: BuilderContext): ThreeNS.Group {
  // Shown until the people load (or if they can't): fixed colours, the item
  // colour ignored, since a person has no colour picker (`takesColour`).
  const { group: figure } = buildHumanFigure(THREE, {
    top: material(THREE, FIGURE_TOP, hasCollision, opacity, { roughness: 0.8 }),
    skin: material(THREE, 0xd9a787, hasCollision, opacity, { roughness: 0.65 }),
    bottom: material(THREE, 0x2f3542, hasCollision, opacity, { roughness: 0.85 }),
    shoes: material(THREE, 0x1c1c1c, hasCollision, opacity, { roughness: 0.6 }),
    hair: material(THREE, 0x3b2a20, hasCollision, opacity, { roughness: 0.9 }),
  });
  // Scale uniformly from height so a resized person stays in proportion.
  figure.scale.setScalar(item.height / FIGURE_HEIGHT);
  const group = new THREE.Group();
  group.add(figure);
  return group;
}

/** The procedural figure's top: one colour for everyone, as a person has no colour to pick. */
const FIGURE_TOP = 0x8fa3bf;

/**
 * A dog laid out nose-to-tail along the item's depth (−z is the nose) and
 * kept inside its width × depth × height box (#167): collision and wall-snap
 * read that box, so a snout past it went through walls and neighbours.
 */
export function buildPet({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const furMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.85 });
  const noseMat = material(THREE, 0x1b1b1b, hasCollision, opacity, { roughness: 0.6 });
  const { width: w, depth: d, height: h } = item;
  const front = -d / 2;

  // Body: an ellipsoid over the middle 60 % of the depth, a touch to the rear.
  const bodyRadius = w * 0.4;
  const body = mesh(THREE, new THREE.SphereGeometry(bodyRadius, 14, 12), furMat);
  body.scale.set(1, Math.min(0.7, (h * 0.42) / bodyRadius), (d * 0.3) / bodyRadius);
  body.position.set(0, h * 0.5, d * 0.05);
  group.add(body);

  // Head just behind the nose, which touches the front of the box.
  const headRadius = Math.min(w * 0.3, d * 0.14, h * 0.25);
  const headY = h * 0.72;
  const headZ = front + headRadius + 0.02;
  const head = mesh(THREE, new THREE.SphereGeometry(headRadius, 14, 12), furMat);
  head.position.set(0, headY, headZ);
  group.add(head);

  const noseRadius = Math.min(w * 0.06, headRadius * 0.35);
  const nose = mesh(THREE, new THREE.SphereGeometry(noseRadius, 8, 8), noseMat);
  nose.position.set(0, headY - headRadius * 0.2, front + noseRadius);
  group.add(nose);

  // Ears, their tips at the top of the box.
  const earHeight = h * 0.18;
  const earGeo = new THREE.ConeGeometry(Math.min(w * 0.1, headRadius * 0.5), earHeight, 10);
  for (const dx of [-1, 1]) {
    const ear = mesh(THREE, earGeo, furMat);
    ear.position.set(dx * headRadius * 0.55, h - earHeight / 2, headZ);
    ear.rotation.z = dx * 0.2;
    group.add(ear);
  }

  // Legs under the body.
  const legGeo = new THREE.CylinderGeometry(0.04, 0.05, h * 0.45, 8);
  for (const [x, y, z] of cornerPositions(w * 0.25, h * 0.225, d * 0.22)) {
    const leg = mesh(THREE, legGeo, furMat);
    leg.position.set(x, y, z + d * 0.05);
    group.add(leg);
  }

  // Tail raised up and back, its tip at the back of the box.
  const tailLength = d * 0.22;
  const tailAngle = Math.PI / 4;
  const tail = mesh(THREE, new THREE.CylinderGeometry(0.03, 0.05, tailLength, 8), furMat);
  tail.rotation.x = tailAngle;
  tail.position.set(0, h * 0.6, d / 2 - 0.05 - (Math.sin(tailAngle) * tailLength) / 2);
  group.add(tail);

  return group;
}
