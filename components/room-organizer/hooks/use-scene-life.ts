import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { builderVisitWanted } from '../lib/builder-trigger';
import { ROOF_EAVE_OVERHANG } from '../lib/dormers';
import { switchTurnsOn, wiredLamps } from '../lib/electrical';
import { createNpcHandOff } from '../lib/npc-bodies';
import { isChildBody, isWorkBody } from '../lib/person-measures';
import { floorsWithout, livingPetOf } from '../lib/pet-life';
import { streetDryBoxes } from '../lib/street-row';
import { streetSiteOf } from '../lib/walk-collision';
import { modeAfterExplore, rememberModeBeforeExplore } from '../lib/walkthrough-view';
import { type DoorWalker, createDoorSwinger, doorWalkersOf } from '../three/door-leaves';
import { computeSiteSkyProfile } from '../three/lighting';
import { clearTvPlayerOff, togglePlayerTv, tvLit } from '../three/tv-screens';
import { useMoveInArrival } from './move-in-reveal-store';
import { isLoadedLayout } from './use-achievements';
import { useAmbience } from './use-ambience';
import { useBuilderVisit } from './use-builder-visit';
import { useCameraVision } from './use-camera-vision';
import { useDeliveryVisit } from './use-delivery-visit';
import { useExtraPeople } from './use-extra-people';
import { useGardenLife } from './use-garden';
import { layoutStore } from './use-layout-store';
import { useNpcs } from './use-npcs';
import { usePeopleModel } from './use-people-model';
import { usePet } from './use-pet';
import { usePhotoModeActive } from './use-photo-mode';
import { useReducedMotion } from './use-reduced-motion';
import { useSeasonScene } from './use-seasons';
import { useSharpPeople } from './use-sharp-people';
import { useWalkthrough, type UseWalkthroughResult, type WalkSwitches, type WalkthroughBuilding } from './use-walkthrough';
import { useWeather } from './use-weather';
import type { EditorViewStore } from './editor-view-store';
import type { UseThreeSceneResult } from './use-three-scene';
import type { NpcBuilding } from '../lib/npc-garden';
import type { GameMode, RoomLayout, ViewSettings } from '../lib/types';
import type { WalkerCards } from '../lib/walker-card';
import type { PeopleStage } from '../three/people-model';

export interface UseSceneLifeOptions {
  viewStore: EditorViewStore;
  view: Pick<ViewSettings, 'showNpcs' | 'view2D' | 'weather' | 'showCameraVision' | 'soundsEnabled' | 'ambienceEnabled' | 'renderQuality'>;
  walkthroughActive: boolean;
  layout: RoomLayout;
  activeFloorIndex: number;
  onFloorChange: (index: number) => void;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  scene: Pick<
    UseThreeSceneResult,
    'isReady' | 'invalidate' | 'requestShadowUpdate' | 'addDecorativeStep' | 'threeModuleRef' | 'sceneRef' | 'cameraRef' | 'controlsRef' | 'rendererRef'
  >;
  /** The walker card (#906): the walkers publish the tapped one's needs to it. */
  walkerCards?: WalkerCards;
}

export interface SceneLife {
  walk: UseWalkthroughResult;
  exitWalkthrough: () => void;
  /** How far the people files have loaded (`peopleModelStage` in three/people-model). */
  peopleModelStage: PeopleStage;
}

/**
 * What moves in the scene on its own: the first-person walk (#446), the
 * walkers and the people model they share, the weather and the camera
 * cones, all on the frame budget.
 */
export function useSceneLife({
  viewStore,
  view,
  walkthroughActive,
  layout,
  activeFloorIndex,
  onFloorChange,
  canvasRef,
  scene,
  walkerCards,
}: UseSceneLifeOptions): SceneLife {
  const { isReady, invalidate, requestShadowUpdate, addDecorativeStep, threeModuleRef, sceneRef, cameraRef, controlsRef } = scene;
  const { setView, setGameMode } = viewStore.getState().actions;
  const photoActive = usePhotoModeActive();
  const reducedMotion = useReducedMotion();

  // The pet walks in EXPLORE (#1123), in 3D, with motion on and the walkers
  // shown (the same opt-in): the placed pet that walks is left out of what
  // the walkers and the player bump into. Whether its figure shows now (its
  // storey drawn) is the runtime's to say: it sets the store's
  // `walkingPetId`, which the contact shadow reads.
  const exploring = useStore(viewStore, (state) => state.gameMode === 'live');
  const petWalks = isReady && exploring && !view.view2D && !reducedMotion && view.showNpcs;
  const walkingPetId = useMemo(() => (petWalks ? (livingPetOf(layout.floors)?.item.id ?? null) : null), [petWalks, layout.floors]);
  const livedInFloors = useMemo(() => floorsWithout(layout.floors, walkingPetId), [layout.floors, walkingPetId]);
  const setWalkingPetId = useCallback((id: string | null) => viewStore.getState().actions.setWalkingPetId(id), [viewStore]);

  // The mode EXPLORE was entered from, so leaving it goes back there (#454).
  // Read from the store, not rendered: a mode switch needn't re-render this.
  const modeBeforeExploreRef = useRef<GameMode>(viewStore.getState().gameMode);
  useEffect(
    () =>
      viewStore.subscribe((state) => {
        modeBeforeExploreRef.current = rememberModeBeforeExplore(modeBeforeExploreRef.current, state.gameMode);
      }),
    [viewStore]
  );
  const exitWalkthrough = useCallback(() => {
    setView((v) => (v.walkthroughMode ? { ...v, walkthroughMode: false } : v));
    setGameMode((mode) => modeAfterExplore(mode, modeBeforeExploreRef.current));
  }, [setView, setGameMode]);

  // What the walker moves through (#446): every storey (stairs join them),
  // the shell and the street outside. Only read while walking.
  const walkRoofStyle = layout.roof?.style;
  const walkRoofColor = layout.roof?.color;
  const walkBuilding = useMemo<WalkthroughBuilding>(
    () => ({
      width: layout.width,
      depth: layout.height,
      floors: livedInFloors,
      terrain: layout.terrain,
      entrance: layout.entrance,
      frontage: layout.frontage,
      cutout: layout.cutout,
      ...(layout.neighbours ? { neighbours: layout.neighbours } : {}),
      ...(walkRoofStyle ? { roof: { style: walkRoofStyle, ...(walkRoofColor ? { color: walkRoofColor } : {}) } } : {}),
      // A deck is a step up from the lawn (#924).
      ...(layout.grounds ? { grounds: layout.grounds } : {}),
    }),
    [layout.width, layout.height, livedInFloors, layout.terrain, layout.entrance, layout.frontage, layout.cutout, layout.neighbours, layout.grounds, walkRoofStyle, walkRoofColor]
  );

  // The player and the walkers, to each other (#585).
  const [npcHandOff] = useState(createNpcHandOff);

  // Lamps and TVs switched with `E` (#910) are for this walk only: back as
  // they were when EXPLORE ends, and for a whole-house load (marked by `markLayoutLoaded`),
  // since template and copied houses reuse item ids. An item deleted or gone
  // with the house is dropped from the set.
  // The player's override on a TV a walker watches (three/tv-screens) goes with them.
  useEffect(() => {
    if (walkthroughActive) return;
    viewStore.getState().actions.resetSwitches();
    const scene = sceneRef.current;
    if (scene && clearTvPlayerOff(scene)) invalidate();
  }, [walkthroughActive, viewStore, sceneRef, invalidate]);
  useEffect(() => {
    const scene = sceneRef.current;
    if (scene) {
      const loaded = isLoadedLayout(layout);
      const kept = (id: string) => layout.floors.some((floor) => floor.items.some((item) => item.id === id));
      if (clearTvPlayerOff(scene, loaded ? undefined : kept)) invalidate();
    }
    const { lampsOff, tvsOn, actions } = viewStore.getState();
    if (lampsOff.size === 0 && tvsOn.size === 0) return;
    if (isLoadedLayout(layout)) {
      actions.resetSwitches();
      return;
    }
    actions.resetSwitches(new Set(layout.floors.flatMap((floor) => floor.items.map((item) => item.id))));
  }, [layout, viewStore, sceneRef, invalidate]);

  // Lamps and TVs switched with `E` (#910): the store's session sets, read live.
  // A wall switch (#1112) stands for the lamps it controls: off when all of
  // them are, and `E` lights them all when they are, else puts them all out.
  const floorsRef = useRef(layout.floors);
  floorsRef.current = layout.floors;
  const switches = useMemo<WalkSwitches>(
    () => ({
      lit: () => computeSiteSkyProfile(viewStore.getState().view.timeOfDay, 'clear', layoutStore.getState().layout.sunSite ?? null).lamps > 0,
      isOff: (id) => {
        const { lampsOff } = viewStore.getState();
        const wired = wiredLamps(floorsRef.current, id);
        return wired ? wired.every((lamp) => lampsOff.has(lamp)) : lampsOff.has(id);
      },
      toggle: (id) => {
        const { lampsOff, actions } = viewStore.getState();
        const wired = wiredLamps(floorsRef.current, id);
        if (wired) actions.setLampsOff(wired, !switchTurnsOn(wired, (lamp) => lampsOff.has(lamp)));
        else actions.switchLamp(id);
      },
      // A TV is on for the player, or watched by a walker the player didn't switch it off on (#910).
      tvOn: (id) => {
        const scene = sceneRef.current;
        const { tvsOn } = viewStore.getState();
        return scene ? tvLit(scene, id, tvsOn) : tvsOn.has(id);
      },
      toggleTv: (id) => {
        const scene = sceneRef.current;
        const { tvsOn, actions } = viewStore.getState();
        if (!scene) actions.switchTv(id);
        else if (togglePlayerTv(scene, id, tvsOn, actions.switchTv)) invalidate();
      },
    }),
    [viewStore, sceneRef, invalidate]
  );

  const walk = useWalkthrough({
    enabled: isReady && walkthroughActive,
    invalidate,
    canvasRef,
    threeModuleRef,
    cameraRef,
    orbitRef: controlsRef,
    building: walkBuilding,
    activeFloorIndex,
    onFloorChange,
    onExit: exitWalkthrough,
    npcs: npcHandOff,
    switches,
  });

  // Rain on the roof, footsteps, birds and crickets, and the doors, in EXPLORE only (#911).
  const ambienceHour = useCallback(() => viewStore.getState().view.timeOfDay, [viewStore]);
  const ambienceListener = useCallback(() => (npcHandOff.player.present ? npcHandOff.player : null), [npcHandOff]);
  const doorSound = useAmbience({
    enabled: isReady && walkthroughActive && view.soundsEnabled && view.ambienceEnabled && !view.view2D,
    preload: isReady && view.soundsEnabled && view.ambienceEnabled,
    weather: view.weather,
    indoors: !walk.outside,
    walkedDistance: walk.walkedDistance,
    hour: ambienceHour,
    listener: ambienceListener,
    addDecorativeStep,
  });

  // Doors swing for everyone (#605, #908): the player and every walker
  // shown, in the walk and in the orbit view (any mode: the walkers are
  // opt-in), on the frame budget. Only the leaves' rotation.y moves, and
  // the shadow map is redrawn once they stop. The plan and the exports
  // still draw every door shut. Under reduced motion the walkers stand
  // still, so only the player opens doors.
  const doorsReducedMotion = reducedMotion;
  // The pet opens doors too (#1123).
  const doorsWanted = isReady && !view.view2D && (view.showNpcs || walkthroughActive || walkingPetId !== null);
  useEffect(() => {
    const doorScene = sceneRef.current;
    if (!doorsWanted || !doorScene) return undefined;
    const doors = createDoorSwinger(doorScene, requestShadowUpdate, doorSound);
    const people: DoorWalker[] = [];
    const removeStep = addDecorativeStep((delta) => doors.step(doorWalkersOf(npcHandOff, people, !doorsReducedMotion), delta, doorsReducedMotion));
    return () => {
      removeStep();
      if (doors.shutAll()) invalidate();
    };
  }, [doorsWanted, doorsReducedMotion, sceneRef, npcHandOff, addDecorativeStep, requestShadowUpdate, invalidate, doorSound]);

  // The people files are fetched only once a person is placed or the walkers are on.
  const layoutHasPeople = useMemo(
    () => layout.floors.some((floor) => floor.items.some((item) => item.type === 'person')),
    [layout.floors]
  );
  // The household moving in (#1030) walks whether or not walkers are on, with its own faces (#1207).
  const arrival = useMoveInArrival();
  const peopleModelStage = usePeopleModel(threeModuleRef, isReady, layoutHasPeople || view.showNpcs || arrival !== null);
  // #1207, #1197: the people in work clothes and the children, only for a household that has them.
  const workPeople = useExtraPeople(threeModuleRef, 'work', arrival?.bodies?.some(isWorkBody) ?? false, peopleModelStage >= 1);
  const childPeople = useExtraPeople(threeModuleRef, 'children', arrival?.bodies?.some(isChildBody) ?? false, peopleModelStage >= 1);
  // Sharper people in photo mode and face to face in EXPLORE (#1208).
  useSharpPeople({
    ready: isReady && peopleModelStage >= 1,
    photo: photoActive,
    exploring,
    view2D: view.view2D,
    renderQuality: view.renderQuality,
    scene,
  });

  // What the walkers walk around on each storey: its items, partitions and
  // keep-out; on the ground storey the lot, the street and the surfaces (#913).
  const npcBuilding = useMemo<NpcBuilding>(
    () => ({
      width: layout.width,
      height: layout.height,
      terrain: layout.terrain,
      entrance: layout.entrance,
      floors: livedInFloors,
      cutout: layout.cutout,
      frontage: layout.frontage,
      neighbours: layout.neighbours,
      grounds: layout.grounds,
    }),
    [layout.width, layout.height, layout.terrain, layout.entrance, livedInFloors, layout.cutout, layout.frontage, layout.neighbours, layout.grounds]
  );
  // The pet's own house: with the placed pet in it, which it starts from (#1123).
  const petBuilding = useMemo<NpcBuilding>(() => ({ ...npcBuilding, floors: layout.floors }), [npcBuilding, layout.floors]);
  // The storeys whose walkers are shown (#580): the active one, and while
  // walking indoors its neighbours near the stairs, as the scene draws
  // them. From outside the other storeys' rooms are barely seen through
  // the windows, and a phone pays for every figure: theirs stay parked.
  const walkSpan = walkthroughActive && !walk.outside && walk.nearStairs ? 1 : 0;
  // The hour the walkers keep (#907): a ref the store writes, so a clock
  // tick (every 250 ms while the day cycles) re-renders nothing here.
  const clockRef = useRef(viewStore.getState().view.timeOfDay);
  useEffect(() => {
    clockRef.current = viewStore.getState().view.timeOfDay;
    return viewStore.subscribe((state) => {
      clockRef.current = state.view.timeOfDay;
    });
  }, [viewStore]);
  // The walkers' sun streaks (#670) follow the hour even with no walk step.
  const subscribeClock = useCallback(
    (listener: () => void) =>
      viewStore.subscribe((state, previous) => {
        if (state.view.timeOfDay === previous.view.timeOfDay) return;
        clockRef.current = state.view.timeOfDay;
        listener();
      }),
    [viewStore]
  );
  const npcShownFrom = activeFloorIndex - walkSpan;
  const npcShownTo = activeFloorIndex + walkSpan;

  useNpcs({
    enabled: isReady && (view.showNpcs || arrival !== null) && !view.view2D,
    arrival,
    invalidate,
    addDecorativeStep,
    threeModuleRef,
    sceneRef,
    building: npcBuilding,
    shownFrom: npcShownFrom,
    shownTo: npcShownTo,
    // Walkers are dressed as soon as the first file is in (#1211), take
    // their own bodies in place when the second file's come, and the
    // everyday clips when those do (#1194).
    riggedModelReady: peopleModelStage >= 1,
    bodiesReady: peopleModelStage >= 2,
    everydayClipsReady: peopleModelStage === 3,
    extraBodiesIn: Number(workPeople === 'ready') + Number(childPeople === 'ready'),
    childrenFailed: childPeople === 'failed',
    handOff: npcHandOff,
    clock: clockRef,
    subscribeClock,
    ...(walkerCards ? { cards: walkerCards } : {}),
    // Photos stay clean (#906).
    hideBubbles: photoActive,
    // Garden walkers (#913): they keep in out of the rain.
    weather: view.weather,
  });

  // #1207: a run bought brings the delivery to the door, with the walkers on and motion allowed.
  useDeliveryVisit({
    enabled: isReady && view.showNpcs && !view.view2D && !reducedMotion && arrival === null && peopleModelStage >= 1,
    // Like the garden walkers: hidden while an upper storey is active.
    hidden: activeFloorIndex > 0,
    building: npcBuilding,
    threeModuleRef,
    sceneRef,
    addDecorativeStep,
    invalidate,
    handOff: npcHandOff,
    knockSound: doorSound,
  });

  // #1207: a builder by each partition the wall tool adds, with the walkers on and motion allowed; never in a photo or EXPLORE.
  const drawingWalls = useStore(viewStore, (state) => state.view.drawWallMode);
  useBuilderVisit({
    enabled: builderVisitWanted({
      ready: isReady,
      walkers: view.showNpcs,
      drawingWalls,
      plan: view.view2D,
      reducedMotion,
      photo: photoActive,
      exploring,
      moveIn: arrival !== null,
      peopleStage: peopleModelStage,
    }),
    loaded: isLoadedLayout(layout),
    building: npcBuilding,
    floorIndex: activeFloorIndex,
    threeModuleRef,
    sceneRef,
    cameraRef,
    addDecorativeStep,
    invalidate,
    handOff: npcHandOff,
    knockSound: doorSound,
  });

  // The pet (#1123): on the same storeys as the walkers, on the frame budget.
  usePet({
    enabled: petWalks,
    building: petBuilding,
    shownFrom: npcShownFrom,
    shownTo: npcShownTo,
    handOff: npcHandOff,
    clock: clockRef,
    weather: view.weather,
    threeModuleRef,
    sceneRef,
    addDecorativeStep,
    invalidate,
    requestShadowUpdate,
    setWalkingPetId,
  });

  // Rebuilt with the street, not on every edit: it re-seeds the whole field.
  const streetKey = JSON.stringify([
    layout.width, layout.height, layout.roof?.style, layout.terrain, layout.frontage, layout.neighbours,
    layout.floors.map((floor) => floor.height),
  ]);
  const dryBoxes = useMemo(
    () => streetDryBoxes(streetSiteOf({ ...layout, depth: layout.height })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- streetKey covers what the street reads.
    [streetKey]
  );

  useWeather({
    weather: view.weather,
    enabled: isReady && !view.view2D,
    invalidate,
    addDecorativeStep,
    threeModuleRef,
    sceneRef,
    roomWidth: layout.width,
    roomDepth: layout.height,
    // The eaves keep the ground under them dry too (#660).
    clearance: layout.roof && layout.roof.style !== 'none' ? ROOF_EAVE_OVERHANG : 0,
    dryBoxes,
    terrain: layout.terrain,
  });

  // The season on the lot (#1121), and the weather of each new day of the cycle.
  useSeasonScene({ viewStore, sunSite: layout.sunSite, enabled: isReady && !view.view2D, sceneRef, invalidate, requestShadowUpdate });
  // The garden grows in EXPLORE (#1122), beside the house, never as an edit.
  useGardenLife(viewStore, layout);

  useCameraVision({
    enabled: isReady && view.showCameraVision && !view.view2D,
    addDecorativeStep,
    threeModuleRef,
    sceneRef,
    // Cones don't see through walls (#590).
    building: walkBuilding,
    player: npcHandOff.player,
  });

  return { walk, exitWalkthrough, peopleModelStage };
}
