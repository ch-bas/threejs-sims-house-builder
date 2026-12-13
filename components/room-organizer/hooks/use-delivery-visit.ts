import { useEffect, useRef, type MutableRefObject } from 'react';
import { subscribeDeliveries } from '../lib/delivery-request';
import { type NpcHandOff, createNpcBody, moveNpcBody, setVisitorBody } from '../lib/npc-bodies';
import { DELIVERY_BODY } from '../lib/person-measures';
import { floorElevation } from '../lib/storeys';
import { disposeObject } from '../three/builder-utils';
import { createFigureContacts } from '../three/contact-shadow';
import { bodyNamed, loadWorkPeople } from '../three/extra-people';
import { PEOPLE_CLIPS, clonePerson, findClip, getPeopleModel } from '../three/people-model';
import type { AmbienceDoorSound } from './use-ambience';
import type { DeliveryPhase } from '../lib/delivery-visit';
import type { NpcBuilding } from '../lib/npc-garden';
import type { DecorativeStep } from '../three/frame-budget';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('../three/three-runtime');

/** A request older than this (s) when the work clothes come in is dropped: the moment has passed. */
const STALE_REQUEST_MS = 10_000;
/** The cross-fade between walking and knocking (s). */
const FADE = 0.35;
/** The parcel (m): a small cardboard box, carried in the right hand. */
const PARCEL = { width: 0.32, height: 0.22, depth: 0.24 } as const;
const PARCEL_COLOUR = 0xb48a5c;
/** Where the parcel hangs from the hand: its top this far under the hand's bone (m). */
const PARCEL_GRIP = 0.04;
const HAND = 'Bip01_R_Hand';

export interface UseDeliveryVisitOptions {
  /** The walkers are on, the 3D view shows, no reduced motion, no move-in playing, the first people file is in. */
  enabled: boolean;
  /** An upper storey is active: the visitor is hidden, like the garden walkers outside it (it keeps walking). */
  hidden: boolean;
  building: NpcBuilding;
  threeModuleRef: MutableRefObject<ThreeModule | null>;
  sceneRef: MutableRefObject<ThreeNS.Scene | null>;
  addDecorativeStep: (step: DecorativeStep) => () => void;
  invalidate: () => void;
  /** The visitor is a body for the player and the walkers while it is shown (`setVisitorBody`). */
  handOff: NpcHandOff;
  /** The doors' sound (silent while the ambience is off): the knocks. */
  knockSound?: AmbienceDoorSound;
}

interface Visit {
  /** The site the route was planned on (`deliverySiteKey`). */
  key: string;
  siteKey: (building: NpcBuilding) => string;
  stop: () => void;
  setHidden: (hidden: boolean) => void;
}

/**
 * #1207: the delivery (lib/delivery-visit) drawn: on a request, while
 * `enabled`, the people in work clothes are fetched (once), and the
 * delivery person walks the route on the frame budget with a parcel in the
 * right hand, sets it down by the door, knocks three times at chest height
 * (heard through the doors' sound), waits and walks back out; then it and
 * the parcel are gone. One at a time; a request while one is on its way is
 * dropped. Switching off (walkers off, the plan, reduced motion, a move-in)
 * takes it away at once, and so does any change to what its route crossed
 * (a whole-house load, an undo, a resize, a door or a fence moved:
 * `deliverySiteKey`). While it shows it is a body the player and the
 * walkers don't pass through. It casts no shadow, like the walkers, and
 * stands on a soft disc of its own.
 */
export function useDeliveryVisit({ enabled, hidden, building, threeModuleRef, sceneRef, addDecorativeStep, invalidate, handOff, knockSound }: UseDeliveryVisitOptions): void {
  const buildingRef = useRef(building);
  buildingRef.current = building;
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const knockRef = useRef(knockSound);
  knockRef.current = knockSound;
  const visitRef = useRef<Visit | null>(null);

  // A change to the site under the route ends the visit.
  useEffect(() => {
    const visit = visitRef.current;
    if (visit && visit.siteKey(building) !== visit.key) visit.stop();
  }, [building]);

  useEffect(() => {
    visitRef.current?.setHidden(hidden);
  }, [hidden]);

  useEffect(() => {
    if (!enabled) return undefined;
    let waiting = false;
    let alive = true;

    const start = (THREE: ThreeModule, scene: ThreeNS.Scene, visit: typeof import('../lib/delivery-visit')) => {
      const { DELIVERY_KNOCK, DELIVERY_SPEED, DOOR_STEP, deliveryPose, deliveryRoute, deliverySiteKey, knockClipTime, knockHits } = visit;
      const current = buildingRef.current;
      const route = deliveryRoute(current);
      const model = getPeopleModel();
      if (!route || !model) return;
      const body = bodyNamed(model, DELIVERY_BODY, 0);
      // Only in its own clothes: an everyday body at the door would be a stranger.
      if (body.name !== DELIVERY_BODY) return;
      const walkClip = findClip(body, PEOPLE_CLIPS.walk);
      const knockClip = findClip(body, PEOPLE_CLIPS.interact);
      if (!walkClip || !knockClip) return;
      const root = new THREE.Group();
      const group = new THREE.Group();
      const person = clonePerson(body);
      person.scale.setScalar(1.75 / body.height);
      person.traverse((node) => {
        node.castShadow = false;
      });
      group.add(person);
      root.add(group);
      const contacts = createFigureContacts(THREE);
      contacts.attach(group);
      // The parcel: its own geometry and material, freed with the visitor.
      const parcel = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.width, PARCEL.height, PARCEL.depth), new THREE.MeshStandardMaterial({ color: PARCEL_COLOUR, roughness: 0.9 }));
      parcel.castShadow = false;
      root.add(parcel);
      const hand = person.getObjectByName(HAND) ?? null;
      const handAt = new THREE.Vector3();
      const mixer = new THREE.AnimationMixer(person);
      const walk = mixer.clipAction(walkClip);
      walk.timeScale = DELIVERY_SPEED / body.walkClipSpeed;
      const knock = mixer.clipAction(knockClip);
      // Driven by `knockClipTime`, never played on: the clip's end reaches overhead.
      knock.paused = true;
      walk.play();
      const storeyY = floorElevation(current.floors, 0);
      const knockAt = route.points[route.points.length - 1]!;
      const door = { x: knockAt.x + Math.sin(route.facing) * DOOR_STEP, z: knockAt.z + Math.cos(route.facing) * DOOR_STEP };
      const hits = knockHits();
      const visitorBody = createNpcBody(knockAt.x, knockAt.z, storeyY, 0);
      let time = 0;
      let phase: DeliveryPhase = 'in';
      let knockStart = 0;
      let heard = 0;
      let shown = !hiddenRef.current;

      const carry = () => {
        if (phase !== 'in' || !hand) return;
        root.updateMatrixWorld(true);
        hand.getWorldPosition(handAt);
        parcel.position.set(handAt.x, handAt.y - PARCEL_GRIP - PARCEL.height / 2, handAt.z);
        parcel.rotation.y = group.rotation.y;
      };
      const place = () => {
        const pose = deliveryPose(route, time);
        const y = storeyY + route.groundAt(pose.x, pose.z);
        group.position.set(pose.x, y, pose.z);
        group.rotation.y = pose.heading;
        moveNpcBody(visitorBody, pose.x, pose.z, storeyY, 0);
        if (pose.phase !== phase) {
          if (pose.phase === 'door') {
            // Set down by the door, then the knock.
            parcel.position.set(route.parcel.x, storeyY + route.groundAt(route.parcel.x, route.parcel.z) + PARCEL.height / 2, route.parcel.z);
            parcel.rotation.y = route.facing;
            knockStart = time;
            knock.reset();
            knock.paused = true;
            knock.time = knockClipTime(0);
            knock.play();
            walk.crossFadeTo(knock, FADE, false);
          } else if (pose.phase === 'out') {
            walk.reset().play();
            knock.crossFadeTo(walk, FADE, false);
          }
          phase = pose.phase;
        }
        if (phase === 'door') {
          const t = time - knockStart;
          knock.time = knockClipTime(Math.min(t, DELIVERY_KNOCK));
          while (heard < hits.length && t >= hits[heard]!) {
            if (shown) knockRef.current?.('shut', door.x, door.z, 0);
            heard++;
          }
        }
      };
      const show = (on: boolean) => {
        shown = on;
        root.visible = on;
        setVisitorBody(handOff, on ? visitorBody : null);
      };

      place();
      mixer.update(0);
      carry();
      scene.add(root);
      show(shown);
      const remove = () => {
        removeStep();
        setVisitorBody(handOff, null);
        mixer.stopAllAction();
        mixer.uncacheRoot(person);
        scene.remove(root);
        disposeObject(root);
        contacts.dispose();
        if (visitRef.current === entry) visitRef.current = null;
        invalidate();
      };
      const removeStep = addDecorativeStep((delta) => {
        time += delta;
        place();
        if (phase === 'done') {
          remove();
          return true;
        }
        mixer.update(delta);
        carry();
        return shown;
      });
      const entry: Visit = {
        key: deliverySiteKey(current),
        siteKey: deliverySiteKey,
        stop: remove,
        setHidden: (on) => {
          show(!on);
          invalidate();
        },
      };
      visitRef.current = entry;
      invalidate();
    };

    const stopRequests = subscribeDeliveries(() => {
      if (visitRef.current || waiting) return;
      const THREE = threeModuleRef.current;
      if (!THREE || !sceneRef.current) return;
      const asked = performance.now();
      waiting = true;
      // The route module loads with the first delivery.
      void Promise.all([loadWorkPeople(THREE), import('../lib/delivery-visit')]).then(([ready, visit]) => {
        waiting = false;
        const scene = sceneRef.current;
        if (!ready || !alive || visitRef.current || !scene || performance.now() - asked > STALE_REQUEST_MS) return;
        start(THREE, scene, visit);
      }, () => {
        waiting = false;
      });
    });
    return () => {
      alive = false;
      stopRequests();
      visitRef.current?.stop();
    };
  }, [enabled, threeModuleRef, sceneRef, addDecorativeStep, invalidate, handOff]);
}
