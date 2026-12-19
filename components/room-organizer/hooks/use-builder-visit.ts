import { useEffect, useRef, type MutableRefObject } from 'react';
import { type NpcHandOff, createNpcBody, moveNpcBody, setVisitorBody } from '../lib/npc-bodies';
import { BUILDER_BODY } from '../lib/person-measures';
import { floorElevation } from '../lib/storeys';
import { disposeObject } from '../three/builder-utils';
import { createFigureContacts } from '../three/contact-shadow';
import { bodyNamed, loadWorkPeople } from '../three/extra-people';
import { PEOPLE_CLIPS, clonePerson, findClip, getPeopleModel } from '../three/people-model';
import type { AmbienceDoorSound } from './use-ambience';
import type { BuilderSpot } from '../lib/builder-visit';
import type { NpcBuilding } from '../lib/npc-garden';
import type { InteriorWall } from '../lib/types';
import type { DecorativeStep } from '../three/frame-budget';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('../three/three-runtime');
type BuilderModule = typeof import('../lib/builder-visit');

/** A wall older than this (ms) when the work clothes come in is let go: the moment has passed. */
const STALE_REQUEST_MS = 10_000;
/** The cross-fade from the knock to looking round (s). */
const FADE = 0.4;

export interface UseBuilderVisitOptions {
  /** The wall tool is on, the walkers are on, the 3D view shows, no reduced motion, photo mode, EXPLORE or move-in, the first people file is in. */
  enabled: boolean;
  building: NpcBuilding;
  /** The active storey: the one walls are drawn on. */
  floorIndex: number;
  threeModuleRef: MutableRefObject<ThreeModule | null>;
  sceneRef: MutableRefObject<ThreeNS.Scene | null>;
  /** Where the camera is: the builder stands on the wall's side facing it. */
  cameraRef: MutableRefObject<ThreeNS.Camera | null>;
  addDecorativeStep: (step: DecorativeStep) => () => void;
  invalidate: () => void;
  /** The builder is a body for the walkers while shown, when no other visitor is (`setVisitorBody`). */
  handOff: NpcHandOff;
  /** The doors' sound (silent while the ambience is off): the knocks on the wall. */
  knockSound?: AmbienceDoorSound;
}

interface Visit {
  /** Stand at a newly drawn wall (or stay, when there is no room by it) and start the stay over. */
  moveTo: (spot: BuilderSpot | null) => void;
  /** Gone when the wall it stands at was moved, undone or removed. */
  check: (building: NpcBuilding) => void;
  stop: () => void;
}

/**
 * #1207: the builder (lib/builder-visit) drawn. While `enabled`, each wall
 * the wall tool adds to the active storey brings a builder in work clothes
 * (fetched once, with the delivery's file) to stand beside it, knock on it
 * three times with their own skeleton's take, and look round. The next wall
 * moves them there; they go `BUILDER_LINGER` seconds after the last one,
 * and at once when the tool closes, the storey changes, the plan shows,
 * photo mode or EXPLORE starts, or their wall is moved or undone. Walls
 * there before the tool opened, or on another storey, bring no one. Like
 * the delivery: no shadow cast, a soft disc of its own, nothing kept.
 */
export function useBuilderVisit({
  enabled,
  building,
  floorIndex,
  threeModuleRef,
  sceneRef,
  cameraRef,
  addDecorativeStep,
  invalidate,
  handOff,
  knockSound,
}: UseBuilderVisitOptions): void {
  const buildingRef = useRef(building);
  buildingRef.current = building;
  const floorIndexRef = useRef(floorIndex);
  floorIndexRef.current = floorIndex;
  const knockRef = useRef(knockSound);
  knockRef.current = knockSound;
  const visitRef = useRef<Visit | null>(null);
  /** The storey's wall ids as last seen while enabled; null while off. */
  const seenRef = useRef<{ floorId: string; ids: Set<string> } | null>(null);
  const requestRef = useRef<((wall: InteriorWall) => void) | null>(null);

  const floor = building.floors[floorIndex];
  const floorId = floor?.id ?? '';
  const walls = floor?.interiorWalls;

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    let loading = false;
    let pending: { wall: InteriorWall; at: number } | null = null;

    const start = (THREE: ThreeModule, scene: ThreeNS.Scene, visit: BuilderModule, spot: BuilderSpot) => {
      const model = getPeopleModel();
      if (!model) return;
      const body = bodyNamed(model, BUILDER_BODY, 0);
      // Only in their own clothes: an everyday body by the wall would be a stranger.
      if (body.name !== BUILDER_BODY) return;
      const knock = visit.wallKnock(body.skeleton);
      const knockClip = findClip(body, PEOPLE_CLIPS.interact);
      const lookClip = findClip(body, PEOPLE_CLIPS.idleLook) ?? findClip(body, PEOPLE_CLIPS.idle);
      if (!knockClip || !lookClip) return;
      const root = new THREE.Group();
      const person = clonePerson(body);
      person.scale.setScalar(1.75 / body.height);
      person.traverse((node) => {
        node.castShadow = false;
      });
      root.add(person);
      const contacts = createFigureContacts(THREE);
      contacts.attach(root);
      const mixer = new THREE.AnimationMixer(person);
      const knocking = mixer.clipAction(knockClip);
      const looking = mixer.clipAction(lookClip);
      const storeyIndex = floorIndexRef.current;
      const storeyY = floorElevation(buildingRef.current.floors, storeyIndex);
      const visitorBody = createNpcBody(spot.x, spot.z, storeyY, storeyIndex);
      let at = spot;
      /** Since it came to this wall, and since the last wall was drawn (s). */
      let time = 0;
      let since = 0;
      let heard = 0;
      let knockingNow = true;

      const stand = (next: BuilderSpot) => {
        at = next;
        root.position.set(next.x, storeyY, next.z);
        root.rotation.y = next.facing;
        moveNpcBody(visitorBody, next.x, next.z, storeyY, storeyIndex);
        time = 0;
        heard = 0;
        knockingNow = true;
        looking.stop();
        // Driven by `clipTime`, never played on: each take's knock is a stretch of it.
        knocking.reset();
        knocking.paused = true;
        knocking.time = knock.clipTime(0);
        knocking.setEffectiveWeight(1);
        knocking.play();
      };

      stand(spot);
      mixer.update(0);
      scene.add(root);
      // The walkers wait for the builder unless the delivery holds the place.
      if (!handOff.visitor) setVisitorBody(handOff, visitorBody);

      const remove = () => {
        removeStep();
        if (handOff.visitor === visitorBody) setVisitorBody(handOff, null);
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
        since += delta;
        if (since > visit.BUILDER_LINGER) {
          remove();
          return true;
        }
        if (knockingNow) {
          knocking.time = knock.clipTime(Math.min(time, knock.duration));
          while (heard < knock.hits.length && time >= knock.hits[heard]!) {
            // The knuckles land on the wall straight ahead, to the right hand's side.
            const ahead = visit.wallStep(body.skeleton);
            const right = visit.KNOCK_HAND_SIDE;
            knockRef.current?.(
              'shut',
              at.x + Math.sin(at.facing) * ahead - Math.cos(at.facing) * right,
              at.z + Math.cos(at.facing) * ahead + Math.sin(at.facing) * right,
              storeyIndex
            );
            heard++;
          }
          if (visit.builderPhase(time, knock) === 'look') {
            knockingNow = false;
            looking.reset().play();
            knocking.crossFadeTo(looking, FADE, false);
          }
        }
        mixer.update(delta);
        return true;
      });
      const entry: Visit = {
        moveTo: (next) => {
          since = 0;
          if (next) stand(next);
          invalidate();
        },
        check: (now) => {
          if (visit.wallKeyOn(now, storeyIndex, at.wallId) !== at.key) remove();
        },
        stop: remove,
      };
      visitRef.current = entry;
      invalidate();
    };

    const arrive = (THREE: ThreeModule, visit: BuilderModule) => {
      const asked = pending;
      pending = null;
      const scene = sceneRef.current;
      const model = getPeopleModel();
      if (!asked || !alive || !scene || !model || performance.now() - asked.at > STALE_REQUEST_MS) return;
      const current = buildingRef.current;
      const storey = floorIndexRef.current;
      // Still there as drawn: an undo meanwhile brings no one.
      if (visit.wallKeyOn(current, storey, asked.wall.id) !== visit.wallKey(asked.wall)) return;
      const camera = cameraRef.current;
      const viewer = camera ? { x: camera.position.x, z: camera.position.z } : undefined;
      const spot = visit.builderSpot(current, storey, asked.wall, bodyNamed(model, BUILDER_BODY, 0).skeleton, viewer);
      if (visitRef.current) visitRef.current.moveTo(spot);
      else if (spot) start(THREE, scene, visit, spot);
    };

    requestRef.current = (wall) => {
      const THREE = threeModuleRef.current;
      if (!THREE) return;
      // The newest wall wins; one fetch at a time.
      pending = { wall, at: performance.now() };
      if (loading) return;
      loading = true;
      // The spot's module loads with the first builder.
      void Promise.all([loadWorkPeople(THREE), import('../lib/builder-visit')]).then(
        ([ready, visit]) => {
          loading = false;
          if (ready) arrive(THREE, visit);
          else pending = null;
        },
        () => {
          loading = false;
          pending = null;
        }
      );
    };
    return () => {
      alive = false;
      requestRef.current = null;
      seenRef.current = null;
      visitRef.current?.stop();
    };
  }, [enabled, threeModuleRef, sceneRef, cameraRef, addDecorativeStep, invalidate, handOff]);

  // A wall the tool adds brings the builder; walls already there when it opened, or on another storey, don't.
  useEffect(() => {
    if (!enabled) return;
    const list = walls ?? [];
    const seen = seenRef.current;
    seenRef.current = { floorId, ids: new Set(list.map((wall) => wall.id)) };
    if (!seen || seen.floorId !== floorId) {
      visitRef.current?.stop();
      return;
    }
    for (let i = list.length - 1; i >= 0; i--) {
      if (!seen.ids.has(list[i]!.id)) {
        requestRef.current?.(list[i]!);
        return;
      }
    }
  }, [enabled, walls, floorId]);

  // Its wall moved, undone or the house replaced: gone.
  useEffect(() => {
    visitRef.current?.check(building);
  }, [building]);
}
