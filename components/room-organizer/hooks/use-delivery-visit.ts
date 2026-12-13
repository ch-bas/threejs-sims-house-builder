import { useEffect, useRef, type MutableRefObject } from 'react';
import { subscribeDeliveries } from '../lib/delivery-request';
import { DELIVERY_BODY } from '../lib/person-measures';
import { floorElevation } from '../lib/storeys';
import { disposeObject } from '../three/builder-utils';
import { createFigureContacts } from '../three/contact-shadow';
import { bodyNamed, loadWorkPeople } from '../three/extra-people';
import { PEOPLE_CLIPS, clonePerson, findClip, getPeopleModel } from '../three/people-model';
import type { DeliveryPhase } from '../lib/delivery-visit';
import type { NpcBuilding } from '../lib/npc-garden';
import type { DecorativeStep } from '../three/frame-budget';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('../three/three-runtime');

/** A request older than this (s) when the work clothes come in is dropped: the moment has passed. */
const STALE_REQUEST_MS = 10_000;
/** The cross-fade between walking and knocking (s). */
const FADE = 0.35;

export interface UseDeliveryVisitOptions {
  /** The walkers are on, the 3D view shows, no reduced motion, no move-in playing, the first people file is in. */
  enabled: boolean;
  building: NpcBuilding;
  threeModuleRef: MutableRefObject<ThreeModule | null>;
  sceneRef: MutableRefObject<ThreeNS.Scene | null>;
  addDecorativeStep: (step: DecorativeStep) => () => void;
  invalidate: () => void;
}

/**
 * #1207: the delivery (lib/delivery-visit) drawn: on a request, while
 * `enabled`, the people in work clothes are fetched (once), and the
 * delivery person walks the route on the frame budget, knocks, and walks
 * back out; then it is gone. One at a time; a request while one is on its
 * way is dropped. Switching off (walkers off, the plan, reduced motion, a
 * move-in) takes it away at once. It casts no shadow, like the walkers,
 * and stands on a soft disc of its own.
 */
export function useDeliveryVisit({ enabled, building, threeModuleRef, sceneRef, addDecorativeStep, invalidate }: UseDeliveryVisitOptions): void {
  const buildingRef = useRef(building);
  buildingRef.current = building;
  useEffect(() => {
    if (!enabled) return undefined;
    let stopVisit: (() => void) | null = null;
    let waiting = false;
    let alive = true;

    const start = (THREE: ThreeModule, scene: ThreeNS.Scene, visit: typeof import('../lib/delivery-visit')) => {
      const { DELIVERY_SPEED, deliveryPose, deliveryRoute } = visit;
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
      const group = new THREE.Group();
      const person = clonePerson(body);
      person.scale.setScalar(1.75 / body.height);
      person.traverse((node) => {
        node.castShadow = false;
      });
      group.add(person);
      const contacts = createFigureContacts(THREE);
      contacts.attach(group);
      const mixer = new THREE.AnimationMixer(person);
      const walk = mixer.clipAction(walkClip);
      walk.timeScale = DELIVERY_SPEED / body.walkClipSpeed;
      const knock = mixer.clipAction(knockClip);
      knock.setLoop(THREE.LoopOnce, 1);
      knock.clampWhenFinished = true;
      walk.play();
      const storeyY = floorElevation(current.floors, 0);
      let time = 0;
      let phase: DeliveryPhase = 'in';
      const place = () => {
        const pose = deliveryPose(route, time);
        group.position.set(pose.x, storeyY + route.groundAt(pose.x, pose.z), pose.z);
        group.rotation.y = pose.heading;
        if (pose.phase !== phase) {
          if (pose.phase === 'door') {
            knock.reset().play();
            walk.crossFadeTo(knock, FADE, false);
          } else if (pose.phase === 'out') {
            walk.reset().play();
            knock.crossFadeTo(walk, FADE, false);
          }
          phase = pose.phase;
        }
      };
      place();
      mixer.update(0);
      scene.add(group);
      const remove = () => {
        removeStep();
        mixer.stopAllAction();
        mixer.uncacheRoot(person);
        scene.remove(group);
        disposeObject(group);
        contacts.dispose();
        stopVisit = null;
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
        return true;
      });
      stopVisit = remove;
      invalidate();
    };

    const stopRequests = subscribeDeliveries(() => {
      if (stopVisit || waiting) return;
      const THREE = threeModuleRef.current;
      if (!THREE || !sceneRef.current) return;
      const asked = performance.now();
      waiting = true;
      // The route module (and the career's front door) loads with the first delivery.
      void Promise.all([loadWorkPeople(THREE), import('../lib/delivery-visit')]).then(([ready, visit]) => {
        waiting = false;
        const scene = sceneRef.current;
        if (!ready || !alive || stopVisit || !scene || performance.now() - asked > STALE_REQUEST_MS) return;
        start(THREE, scene, visit);
      }, () => {
        waiting = false;
      });
    });
    return () => {
      alive = false;
      stopRequests();
      stopVisit?.();
    };
  }, [enabled, threeModuleRef, sceneRef, addDecorativeStep, invalidate]);
}
