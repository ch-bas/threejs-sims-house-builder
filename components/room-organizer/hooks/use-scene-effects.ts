import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject, type MutableRefObject } from 'react';
import { onPlanZoom, planZoomOf } from '../canvas-2d/plan-zoom';
import { addFloorPlanRepaintHandler, clearFloorPlanDecodes, keepFloorPlanDecodes, render2DTopDown, type Render2DOptions } from '../canvas-2d/render';
import { useLengthUnit } from '../contexts';
import { DEFAULT_FLOOR_PLAN_OPACITY } from '../lib/constants';
import { planContactShadow } from '../lib/contact-shadow';
import { balconiesSceneKey, coversFromSceneKey, coversSceneKey, withCoverPosts } from '../lib/extensions';
import { facadeColorOf, withPorchFacade } from '../lib/facade';
import { floorKeepOut, type KeepOutBuilding } from '../lib/floor-keep-out';
import { drawnFloorPlanImage, storeyIsTraced } from '../lib/floor-plan-fit';
import { cutoutRect } from '../lib/footprint';
import {
  diffFurniture,
  furnitureBuildKey,
  furnitureCollisionKey,
  furnitureItemsKey,
  furnitureMeshKey,
  planFurniture,
} from '../lib/furniture-scene';
import { hasCollisions } from '../lib/geometry';
import { stackStandY, groundsFromSceneKey, groundsSceneKey, raisedGroundsKey } from '../lib/grounds';
import { subscribeLanguage } from '../lib/i18n';
import { itemModelRef } from '../lib/model-ref';
import { mountBand } from '../lib/mount-band';
import { LAMP_POOL_SIZE, collectLampLights, nightGlowPlan, planLampPool, roomLampReach, type LampLight, type NightGlowPlan } from '../lib/night-lights';
import { droppedShutters, hangsOnWallFace, openingOutsideSide, openingWallContext } from '../lib/opening-walls';
import { itemLabelsKey, signalOverlaysKey } from '../lib/overlay-keys';
import { personBand, personSeatPose, type PersonSeatPose } from '../lib/person-seat';
import { heldPlanImages } from '../lib/plan-image-ref';
import { boundsSize, planViewFit } from '../lib/plan-view-fit';
import { partyWallsHoldRidge } from '../lib/roof-shape';
import { gardenGroundY, hasNeighbours, lowestGround } from '../lib/site';
import { stylisedHour } from '../lib/solar';
import { restElevation } from '../lib/stacking';
import { stairwellRailSegments } from '../lib/stairwell-rail';
import { storeyPlan } from '../lib/storey-plans';
import { buildingHeight, floorElevation, interiorWallHeight, itemForStorey, storeyHeight, underRoof } from '../lib/storeys';
import { ENTRANCE_WALL_ID, entranceGeometry, entranceWallCut } from '../lib/street';
import { generateStreet } from '../lib/street-row';
import { shadowCasterBounds, type ShadowBox } from '../lib/sun-shadow';
import { itemPhotoRef, userImageRefs } from '../lib/user-images';
import { floorPlanFingerprint } from '../lib/version-history';
import { sceneWallDisplay, walkthroughCeiling, walkthroughPartitionHeight, walkthroughPit } from '../lib/walkthrough-view';
import { zoneFinishesKey, zoneFloorPatches } from '../lib/zones';
import { disposeObject, removeAndDispose } from '../three/builder-utils';
import { addVisionCones, visionConesOccludable } from '../three/camera-vision';
import { buildCeiling, removeCeiling } from '../three/ceiling';
import { applyCollisionTint, fadeGroup } from '../three/collision-tint';
import { buildContactShadow, removeContactShadows } from '../three/contact-shadow';
import { FURNITURE_REVISION_KEY } from '../three/drag-handlers';
import { buildEntrance } from '../three/entrance';
import { addBalconies } from '../three/extensions';
import { createFurnitureModel } from '../three/furniture-builders';
import { releaseDetailTextures } from '../three/furniture-materials';
import { dressItemModel } from '../three/imported-models';
import {
  addWallHandles,
  clearInteriorWalls,
  clearPreview as clearWallPreview,
  clearWallGhosts,
  clearWallHandles,
  renderInteriorWalls,
  renderInteriorWallPreview,
  renderWallGhosts,
} from '../three/interior-walls';
import { clearItemLabels, renderItemLabels } from '../three/item-labels';
import { applyIndoorFill, applyLampPool, applyTimeOfDay, computeSiteSkyProfile, isLampPrewarmHour, prewarmLampPool } from '../three/lighting';
import { clearMeasurement, renderMeasurement } from '../three/measurement';
import { buildNeighbours, removeNeighbours } from '../three/neighbours';
import { applyNightGlow } from '../three/night-glow';
import { markOcclusionOverlay } from '../three/occlusion-overlays';
import { setOutdoorVisible } from '../three/outdoor';
import { builtLook, COLLISION_PLATE_LIFT, collisionPlate, outlineLooks, outlineMaterial, plateFits, rememberLooks, type OutlineLooks } from '../three/outline-style';
import { openingOnHiddenWall, revealSetbacks } from '../three/reveals';
import { buildAtticCeiling, buildRoof, gableWallsOf, removeAtticCeiling, removeRoof, setRoofOnStorey, setRoofShellHidden } from '../three/roof';
import { HIDDEN_OWNER_KEY, OFF_STOREY_KEY, ROOM_OBJECT_TAGS, STOREY_KEY, applyWallDisplay, buildRoom, keepFloorPlanImages, removeTagged, shellWallFaces, wallDisplayId } from '../three/room-builder';
import { setHeadStripsShown } from '../three/room-corners';
import { addSignalOverlays } from '../three/signal-overlay';
import { STAIRWELL_RAIL_TAG, buildStairwellRail, clearStairwellRails } from '../three/stairwell-rail';
import { setLowShellDetail } from '../three/texture-settings';
import { applyTvScreens } from '../three/tv-screens';
import {
  dressItemPhoto,
  keepUserImageTextures,
  resetUserImageScene,
  subscribeUserImages,
  surfaceTexture,
  userImageReady,
  userImagesVersion,
} from '../three/user-image-textures';
import { classifyOpeningOwners, computeFloorOpenings, computeWallOpenings, type OpeningOwner } from '../three/wall-openings';
import { deliveryOverlay } from './delivery-store';
import { useLazyPart } from './lazy-part';
import { calibrationFitBounds, cornersFitOf, marksCorners, usePlanCalibration } from './plan-calibration';
import { getPlanChecks } from './plan-checks';
import { planOverlays, planOverlaysPart } from './plan-overlays';
import { observeSceneOccluders, planFit } from './scene-occluders';
import { useToolShown } from './use-app-mode';
import { cameraMoveEnd } from './use-camera-presets';
import { useExploring } from './use-exploring';
import { useImportedModels } from './use-imported-models';
import { usePhotoModeActive } from './use-photo-mode';
import { useGardenLooks } from './use-seasons';
import { useLanguage } from './use-t';
import { currentQuality } from './use-three-scene';
import { useTourPhase } from './use-tour-phase';
import type { StampGhost } from '../canvas-2d/plan-edit';
import type { DetectedRoom } from '../lib/room-detect';
import type { GardenLook } from '../lib/seasons';
import type { FloorLayout, FurnitureItem, InteriorWall, RoomLayout, SunSite, ViewSettings } from '../lib/types';
import type { SelectedWall } from '../lib/wall-sides';
import type { PeopleStage } from '../three/people-model';
import type { SunTint } from '../three/sun-hours-overlay';
import type * as ThreeNS from 'three';

/**
 * Opacity for another storey's shell and interior walls in "show all floors",
 * or undefined to draw it solid. Other storeys are ghosted so the active one
 * stays readable — except with every wall up, where the point is to see the
 * house as a solid building from outside (#201).
 */
export function otherFloorGhostOpacity(
  showAllFloors: boolean,
  wallDisplay: ViewSettings['wallDisplay'],
  isActive: boolean
): number | undefined {
  return showAllFloors && !isActive && wallDisplay !== 'up' ? 0.25 : undefined;
}

/** Tag every scene child from `first` on as built for `storey`. */
function tagStorey(scene: ThreeNS.Scene, first: number, storey: number): void {
  for (let i = first; i < scene.children.length; i++) scene.children[i]!.userData[STOREY_KEY] = storey;
}

/**
 * Hide the storeys outside `range` (-1 / -1: none hidden). Floors and
 * furniture are shown or hidden here; walls and partitions are flagged
 * `OFF_STOREY_KEY` for applyWallDisplay, which owns their visibility.
 */
function applyStoreyRange(scene: ThreeNS.Scene, range: { from: number; to: number }): void {
  const all = range.from === -1 && range.to === -1;
  for (const obj of scene.children) {
    const storey: unknown =
      obj.userData.type === ROOM_OBJECT_TAGS.Furniture ? obj.userData.floorIndex : obj.userData[STOREY_KEY];
    if (typeof storey !== 'number') continue;
    const off = !all && (storey < range.from || storey > range.to);
    if (obj.userData[OFF_STOREY_KEY] === off) continue;
    obj.userData[OFF_STOREY_KEY] = off;
    const tag = obj.userData.type;
    // Walls, partitions and the stairwell rail are shown by applyWallDisplay, which owns their
    // visibility; so are the doors and windows stamped with a wall (#659).
    if (tag !== ROOM_OBJECT_TAGS.Wall && tag !== 'interior-wall' && tag !== STAIRWELL_RAIL_TAG && obj.userData.ownerTag === undefined) obj.visible = !off;
  }
}

function ghostifyGroup(group: import('three').Object3D, opacity = 0.3): void {
  fadeGroup(group, opacity);
}

/** scene.userData: the roof inputs the built roof was made from (#283). */
const ROOF_BUILD_KEY = 'roofBuildKey';

/** One furniture group the furniture effect is about to place (#404). */
interface PlannedFurniture {
  item: FurnitureItem;
  /** `item` fitted to its storey, as the builder sees it. */
  fitted: FurnitureItem;
  collision: boolean;
  floorIndex: number;
  /** Where it stands: its storey's floor, or the ground under a garden item (#665). */
  standY: number;
  storeyH: number;
  isActive: boolean;
  /** The wall a door or window is cut into (#659). */
  owner?: OpeningOwner;
  /** How far a door or window stands back in its reveal (#758). */
  revealSetback: number;
  /** A barn door's or shuttered window's outdoor side (#1034); absent for everything else. */
  outsideSide?: -1 | 0 | 1;
  /** A shuttered window's shutters that fold back, when one is left off by the porch (#1034). */
  shutters?: readonly [boolean, boolean];
  /** In an outer wall the storey hides through Wall visibility (#965). */
  ownerHidden: boolean;
  /** A garden piece's season and growth (#1121, #1122). */
  look?: GardenLook;
  /** A placed person sitting on a seat (#1216). */
  seat?: PersonSeatPose;
}

/** How far the viewer moves before the lamp pool goes to the lamps nearest them (#393). */
const LAMP_REASSIGN_DISTANCE = 1;

const STAMP_GHOST_DOWN_HEIGHT = 0.12;

export interface UseSceneEffectsParams {
  isReady: boolean;
  /** Steps as the people files load (0, 1, 2), so placed people rebuild as rigged figures, then in their own bodies. */
  peopleModelStage?: PeopleStage;
  /** Request a render on the next animation frame (render-on-demand). */
  invalidate: () => void;
  /** Recompute the static shadow map — call after a shadow caster/sun change. */
  requestShadowUpdate: () => void;
  threeModuleRef: MutableRefObject<typeof import('../three/three-runtime') | null>;
  sceneRef: MutableRefObject<ThreeNS.Scene | null>;
  rendererRef: MutableRefObject<ThreeNS.WebGLRenderer | null>;
  cameraRef: MutableRefObject<ThreeNS.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<import('three/examples/jsm/controls/OrbitControls.js').OrbitControls | null>;
  canvas2DRef: RefObject<HTMLCanvasElement | null>;
  layout: RoomLayout;
  activeFloor: FloorLayout;
  activeFloorIndex: number;
  view: ViewSettings;
  selectedItemId: string | null;
  extraSelectedIds: ReadonlySet<string>;
  highlightedIds: ReadonlySet<string>;
  selectedWall: SelectedWall | null;
  /** The zone showing handles on the plan (#628). */
  selectedZoneId: string | null;
  roomsToName: readonly DetectedRoom[];
  /** The active storey's room scores, written under the zone names on the plan (#905). */
  roomScores?: Render2DOptions['roomScores'];
  wallDraft: { x: number; z: number } | null;
  /** The room stamp in hand (#724). */
  stampGhost: StampGhost | null;
  stampArmed: boolean;
  wallSnapResult: { point: { x: number; z: number }; kind: string } | null;
  measurementPoints: ReadonlyArray<{ x: number; z: number }>;
  /** Where the measure tool's next point would land on the plan (#921), snapped. */
  measureTip?: { point: { x: number; z: number }; kind: string } | null;
  /** The pinned dimension picked to unpin (#921). */
  selectedDimensionId?: string | null;
  /**
   * The walker is indoors (#446): of the storeys every one of which the
   * walkthrough builds, show only its own and the ones directly above and
   * below. Outside, the whole house shows.
   */
  walkIndoors?: boolean;
  /**
   * Indoors, the walker is on a flight or near a stairwell: the storeys
   * directly above and below show too. Elsewhere the ceiling and the floor
   * hide them, so only the walker's own storey is drawn.
   */
  walkNearStairs?: boolean;
  /** The storey whose lamps light the walker (`walkLampStorey`, lib/walk-world). */
  walkLampStorey?: number;
  /** Lamps the walker switched off in EXPLORE (#910), by item id: session state, never the house's. */
  lampsOff?: ReadonlySet<string>;
  /** TVs the walker switched on in EXPLORE (#910), by item id: session state too. */
  tvsOn?: ReadonlySet<string>;
  /** The placed pet walking in EXPLORE (#1123): its baked contact patch is left out. */
  walkingPetId?: string | null;
}

const NO_LAMPS_OFF: ReadonlySet<string> = new Set();
const NO_TVS_ON: ReadonlySet<string> = new Set();

export function useSceneEffects({
  isReady,
  peopleModelStage = 0,
  invalidate,
  requestShadowUpdate,
  threeModuleRef,
  sceneRef,
  rendererRef,
  cameraRef,
  controlsRef,
  canvas2DRef,
  layout,
  activeFloor,
  activeFloorIndex,
  view,
  selectedItemId,
  extraSelectedIds,
  highlightedIds,
  selectedWall,
  selectedZoneId,
  roomsToName,
  roomScores,
  wallDraft,
  stampGhost,
  stampArmed,
  wallSnapResult,
  measurementPoints,
  measureTip = null,
  selectedDimensionId = null,
  walkIndoors = false,
  walkNearStairs = false,
  walkLampStorey,
  lampsOff = NO_LAMPS_OFF,
  tvsOn = NO_TVS_ON,
  walkingPetId = null,
}: UseSceneEffectsParams): void {
  const activeFloorY = floorElevation(layout.floors, activeFloorIndex);
  // The electrical layer (#1112) is a professional tool: game mode hides it, switch or not.
  const electricalShown = useToolShown('electrical');
  // The furniture groups in the scene by furnitureMeshKey, with the build
  // key each was built from (#404).
  const furnitureMeshesRef = useRef(new Map<string, { group: ThreeNS.Group; buildKey: string }>());
  // TVs switched on (#910), for the furniture effect, which isn't keyed on them.
  const tvsOnRef = useRef(tvsOn);
  tvsOnRef.current = tvsOn;

  // Storey heights stack every floor's Y, the wall heights, and the roof
  // base (#202). The structural effects are keyed on narrow signatures, not
  // `layout.floors` identity, so they need this one too.
  const storeyHeightsKey = layout.floors.map((floor) => floor.height ?? '').join(',');
  // The corner cut out of the building reshapes the shell, the roof and the ground.
  const cutoutKey = JSON.stringify(layout.cutout ?? null);
  // Same gate as room-organizer's walkthroughActive. While walking every wall
  // and the roof stay up, whatever the orbit mode (#359).
  const walkthroughActive = view.walkthroughMode && !view.view2D;
  const wallDisplay = sceneWallDisplay(view.wallDisplay, walkthroughActive);
  // Whether "show all floors" ghosts the other storeys: all the shell,
  // interior-wall and furniture rebuilds read from the wall display. They key
  // on this rather than on wallDisplay, so a cutaway flip or entering
  // walkthrough rebuilds them only when the ghosting actually changes (#359).
  // Every storey is built while walking (#446): the walker climbs the stairs
  // and steps outside, so a lone storey left a lined shaft on the flight, no
  // stairs below a landing and a roofless box from the garden. Walls are up,
  // so nothing is ghosted. Leaving restores the user's own choice.
  const allFloors = view.showAllFloors || walkthroughActive;
  const roofStyle = layout.roof?.style;
  // An explicit Low tier leaves the shell's close-range detail out (reveals,
  // door head trims, room corners; #754, #758). Set in a layout effect, so
  // every build effect of the same commit reads it; Auto never sets it.
  const lowShellDetail = view.renderQuality === 'low';
  useLayoutEffect(() => {
    setLowShellDetail(lowShellDetail);
  }, [lowShellDetail]);
  useEffect(() => () => void setLowShellDetail(false), []);
  // A roof closes the top storey's rooms, whatever its style (#754).
  const roofClosesTop = (roofStyle ?? 'none') !== 'none';
  const ghostOtherFloors = otherFloorGhostOpacity(allFloors, wallDisplay, false) !== undefined;
  // Every storey is built while walking, but indoors only the walker's is
  // drawn, with its neighbours while it is on or near the stairs: a tall
  // house would otherwise draw every room of every floor each frame. Hidden,
  // not rebuilt, so walking about flips visibility only. -1 / -1 shows all.
  const walkSpan = walkNearStairs ? 1 : 0;
  const shownFrom = walkthroughActive && walkIndoors ? activeFloorIndex - walkSpan : -1;
  const shownTo = walkthroughActive && walkIndoors ? activeFloorIndex + walkSpan : -1;
  const storeyRangeRef = useRef({ from: shownFrom, to: shownTo });
  storeyRangeRef.current = { from: shownFrom, to: shownTo };
  // What the shell and partitions depend on of the active floor: only which
  // storey is drawn and which is ghosted. With every storey drawn solid a
  // floor switch (the walker reaching a landing) changes neither.
  const shellActiveKey = allFloors && !ghostOtherFloors ? -1 : activeFloorIndex;
  // What the porch keep-out is fitted to (#285) — the effects key on this
  // rather than the whole layout.
  const entranceBuilding = useMemo<KeepOutBuilding>(
    () => ({ width: layout.width, height: layout.height, terrain: layout.terrain, entrance: layout.entrance, floors: layout.floors, cutout: layout.cutout }),
    [layout.width, layout.height, layout.terrain, layout.entrance, layout.floors, layout.cutout]
  );

  // Serialized signatures of exactly the item-derived inputs the structural
  // effects consume. `layout.floors` gets a new identity on every item action,
  // so keying the effects on it rebuilt walls, floors, procedural textures,
  // and lights each time a chair moved; these keys only change when something
  // the structure actually depends on changes.
  const wallOpeningsKey = useMemo(
    () =>
      JSON.stringify(
        layout.floors.map((floor) =>
          floor.items
            .filter((item) => item.type === 'door' || item.type === 'window' || item.type === 'stairs')
            .map((item) => [
              item.type,
              item.position?.x,
              item.position?.z,
              item.width,
              item.height,
              item.depth,
              item.rotation,
              // Stair shape + mirroring move the headroom hole above (#205);
              // a window's own sill moves its hole (#204).
              item.stairsShape,
              item.stairsLeadIn,
              item.mirrored,
              item.sillHeight,
            ])
        )
      ),
    [layout.floors]
  );

  const shellFinishesKey = useMemo(
    () =>
      JSON.stringify(
        layout.floors.map((floor) => [
          floor.floorColor,
          floor.floorPattern,
          floor.wallPattern,
          floor.wallColors,
          floor.facade,
          floor.hiddenWalls,
          zoneFinishesKey(floor),
          // The player's own images (#1111).
          floor.floorImage,
          floor.wallImage,
        ])
      ),
    [layout.floors]
  );
  // Which of the floors' and walls' own images (#1111) are decoded: one
  // ready rebuilds the shell and the partitions that wear it, once.
  const userImagesTick = useSyncExternalStore(subscribeUserImages, userImagesVersion, userImagesVersion);
  const surfaceImagesReadyKey = useMemo(
    () =>
      layout.floors
        .flatMap((floor) => [floor.floorImage, floor.wallImage, ...(floor.interiorWalls ?? []).flatMap((wall) => [wall.image, wall.imageB])])
        .map((image) => (image && userImageReady(image.ref) ? '1' : '0'))
        .join(''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout.floors, userImagesTick]
  );
  // The images the house names stay decoded, whatever their number; one it
  // no longer names is freed. All of them at unmount.
  const userImageRefsKey = useMemo(() => userImageRefs({ floors: layout.floors }).join(' '), [layout.floors]);
  useEffect(() => {
    keepUserImageTextures(userImageRefsKey === '' ? [] : userImageRefsKey.split(' '));
  }, [userImageRefsKey]);
  useEffect(() => () => resetUserImageScene(), []);
  // Imported models (#1179): the ones the house names stay parsed; a missing one is said once.
  useImportedModels(layout.floors);

  // Which outer walls each storey builds: a door or window in one stands back
  // in its reveal (#758).
  // #920: only a plan that is the drawing reaches the 3D shell; an underlay is 2D only.
  // Each storey its own (#936): what each traced storey's floor wears, by
  // image fingerprint (never the multi-MB image itself) and placement.
  const tracedPlansKey = useMemo(
    () =>
      JSON.stringify(
        layout.floors.map((_, index) => {
          const image = drawnFloorPlanImage(layout, index);
          if (!image) return null;
          const plan = storeyPlan(layout, index);
          return [floorPlanFingerprint(image), plan.floorPlanOpacity ?? null, plan.floorPlanFitMode ?? null, plan.floorPlanTransform ?? null];
        })
      ),
    // The plan fields of the house (the ground floor's) and of every floor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout.floors, layout.floorPlanImage, layout.floorPlanMode, layout.floorPlanOpacity, layout.floorPlanFitMode, layout.floorPlanTransform]
  );
  // Every image the house holds, on any storey (#936), by fingerprint: the
  // 2D plan's decoded copies of any other go, and all of them at unmount.
  const heldPlansKey = useMemo(
    () => JSON.stringify(heldPlanImages(layout).map((image) => floorPlanFingerprint(image))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout.floors, layout.floorPlanImage]
  );
  useEffect(() => {
    keepFloorPlanDecodes(new Set(heldPlanImages(layout)));
    // Keyed on the images, not the layout's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldPlansKey]);
  useEffect(() => clearFloorPlanDecodes, []);
  const revealWallsKey = useMemo(
    () => JSON.stringify([tracedPlansKey, layout.floors.map((floor) => floor.hiddenWalls ?? []), lowShellDetail]),
    [tracedPlansKey, layout.floors, lowShellDetail]
  );

  const interiorWallsKey = useMemo(
    () => JSON.stringify(layout.floors.map((floor) => floor.interiorWalls ?? [])),
    [layout.floors]
  );

  // The porch back wall's street side wears the facade (#918).
  const porchFacadeKey = useMemo(
    () => JSON.stringify(layout.floors.map((floor) => facadeColorOf(floor, 'north') ?? null)),
    [layout.floors]
  );

  // What the furniture meshes are built from, and its two signatures (#214).
  const furniturePlan = useMemo(
    () => planFurniture(entranceBuilding, allFloors, activeFloorIndex),
    [entranceBuilding, allFloors, activeFloorIndex]
  );
  // The garden pieces' season and growth (#1121, #1122): a change rebuilds only those.
  const gardenLooks = useGardenLooks(layout.sunSite);
  const itemsKey = useMemo(() => furnitureItemsKey(furniturePlan), [furniturePlan]);
  const collisionKey = useMemo(() => furnitureCollisionKey(furniturePlan), [furniturePlan]);
  // What the overlays read, so a sofa's colour or a chair nudge doesn't
  // rebuild every ring, cone and label sprite (#409).
  const overlaysKey = useMemo(() => signalOverlaysKey(furniturePlan), [furniturePlan]);
  const labelsKey = useMemo(() => itemLabelsKey(activeFloor.items), [activeFloor.items]);
  // Labels show names in the language shown (#1040): a change rebuilds them.
  const language = useLanguage();

  // Every night light on a rendered storey, bulb in world space (#215). The
  // string is the lamp effect's key, so a non-lamp item edit doesn't touch the
  // lights, while a floor switch or Show All Floors does.
  // While walking only the walker's storey is lit, though every storey is
  // drawn: point lights cast no shadow, so an upstairs lamp would light the
  // room below through its ceiling (#446). The active floor follows the
  // walker, so the pool only ever holds lamps on the walker's storey.
  // The walker's lamps switch storey a step before the landing, at the
  // top tread, rather than once it is on the floor plate.
  const litAllFloors = view.showAllFloors && !walkthroughActive;
  const litStorey = walkthroughActive && walkLampStorey !== undefined ? walkLampStorey : activeFloorIndex;
  // A lamp the walker switched off lights nothing (#910). While any lamp is
  // placed on a lit storey the pool stays lit (`keepLit`), even with every
  // one switched off, so the last switch recompiles nothing.
  const isLampOff = useCallback((id: string) => lampsOff.has(id), [lampsOff]);
  // Garden surfaces (#924): what the lot draws of them, as a value; and of
  // those the decks garden items stand on, all their heights read.
  const groundsKey = useMemo(() => groundsSceneKey(layout), [layout]);
  // The pergolas and carports as they stand (#1117): posts, height under a balcony or the eaves.
  const coversKey = useMemo(() => coversSceneKey(layout), [layout]);
  // Balconies (#1117): what the shell builds of them, as a value.
  const balconiesKey = useMemo(() => balconiesSceneKey(layout), [layout]);
  const raisedKey = useMemo(() => raisedGroundsKey(groundsKey), [groundsKey]);
  const lampsKeys = useMemo(() => {
    const rendered = { activeFloorIndex: litStorey, showAllFloors: litAllFloors };
    const building = {
      width: layout.width,
      height: layout.height,
      ...(layout.cutout ? { cutout: layout.cutout } : {}),
      // A garden lamp's bulb rides the slope with its post (#665), and a deck (#924).
      ...(layout.terrain ? { terrain: layout.terrain } : {}),
      ...(raisedKey ? { grounds: groundsFromSceneKey(raisedKey) } : {}),
    };
    const lamps = collectLampLights(layout.floors, rendered, building, isLampOff);
    const keepLit = lamps.length === 0 && lampsOff.size > 0 && collectLampLights(layout.floors, rendered, building).length > 0;
    return { lampsKey: JSON.stringify(lamps), keepLampPoolLit: keepLit };
  }, [layout.floors, litStorey, litAllFloors, layout.width, layout.height, layout.cutout, layout.terrain, raisedKey, isLampOff, lampsOff.size]);
  const { lampsKey, keepLampPoolLit } = lampsKeys;

  // Wall preview during draw mode. On the plan it is the plan's to draw: the
  // tip stays out of the key there, so a pointer move doesn't redraw the
  // hidden 3D scene (#564). Back in 3D the key changes and it rebuilds.
  const wallPreviewTip = view.view2D ? null : wallSnapResult;
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    if (!view.drawWallMode || !wallDraft || !wallPreviewTip) {
      clearWallPreview(scene);
      return;
    }
    renderInteriorWallPreview(
      THREE, scene, wallDraft, wallPreviewTip.point, activeFloorY, interiorWallHeight(activeFloor)
    );
    // activeFloor is read for its storey height only; storeyHeightsKey covers it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, threeModuleRef, sceneRef, view.drawWallMode, wallDraft, wallPreviewTip, activeFloorY, storeyHeightsKey]);

  // The room stamp in hand (#724), the same way: the plan draws its own.
  const stampGhost3D = view.view2D ? null : stampGhost;
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;
    if (!stampGhost3D) {
      clearWallGhosts(scene);
      return;
    }
    // With the partitions down, a footprint on the floor, not a standing wall.
    const height = wallDisplay === 'down' ? STAMP_GHOST_DOWN_HEIGHT : interiorWallHeight(activeFloor);
    renderWallGhosts(THREE, scene, stampGhost3D.walls, activeFloorY, height, stampGhost3D.refused);
    // activeFloor is read for its storey height only; storeyHeightsKey covers it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, threeModuleRef, sceneRef, stampGhost3D, activeFloorY, storeyHeightsKey, wallDisplay]);

  // Build floor + walls
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    removeTagged(scene, ROOM_OBJECT_TAGS.Floor, ROOM_OBJECT_TAGS.Wall);

    // Release the decoded multi-MB images no storey wears any more. (Only
    // here — see clearFloorPlanImageCache for why buildRoom must not drop
    // them per image-less call.)
    keepFloorPlanImages(new Set(layout.floors.flatMap((_, index) => drawnFloorPlanImage(layout, index) ?? [])));

    const floorsToRender = allFloors
      ? layout.floors.map((floor, index) => ({ floor, index }))
      : [{ floor: activeFloor, index: activeFloorIndex }];

    // The recessed entrance (#204) cuts the front wall of every storey it crosses.
    const entrance = layout.entrance
      ? entranceGeometry(layout.entrance, {
          width: layout.width,
          depth: layout.height,
          cutout: layout.cutout,
          floors: layout.floors,
          ...(layout.terrain ? { terrain: layout.terrain } : {}),
        })
      : null;

    for (const { floor, index } of floorsToRender) {
      const firstChild = scene.children.length;
      const isActive = index === activeFloorIndex;
      const wallOpenings = computeWallOpenings(
        floor.items,
        layout.width,
        layout.height,
        storeyHeight(floor),
        floor.interiorWalls ?? [],
        layout.cutout
      );
      const entranceCut = entrance ? entranceWallCut(entrance, layout.floors, index) : null;
      if (entranceCut) {
        wallOpenings.set('north', [...(wallOpenings.get('north') ?? []), { id: 'entrance', ...entranceCut }]);
      }
      // Stairs on the floor below create openings in this floor's plane.
      const floorBelow = index > 0 ? layout.floors[index - 1] : undefined;
      const floorOpenings = computeFloorOpenings(floorBelow);
      const ghostOpacity = otherFloorGhostOpacity(allFloors, wallDisplay, isActive);
      buildRoom(THREE, {
        scene,
        width: layout.width,
        depth: layout.height,
        cutout: layout.cutout,
        floorColor: floor.floorColor,
        ...(floor.floorPattern ? { floorPattern: floor.floorPattern } : {}),
        ...(floor.wallPattern ? { wallPattern: floor.wallPattern } : {}),
        ...(floor.wallColors ? { wallColors: floor.wallColors } : {}),
        ...(floor.facade ? { facade: floor.facade } : {}),
        wallOpenings,
        ...(floor.hiddenWalls ? { hiddenWalls: floor.hiddenWalls } : {}),
        floorOpenings,
        zonePatches: zoneFloorPatches(floor, floorKeepOut(entranceBuilding, index)),
        // The storey's own plan (#936).
        floorPlanImage: drawnFloorPlanImage(layout, index),
        floorPlanOpacity: storeyPlan(layout, index).floorPlanOpacity ?? DEFAULT_FLOOR_PLAN_OPACITY,
        floorPlanFitMode: storeyPlan(layout, index).floorPlanFitMode ?? 'stretch',
        floorPlanTransform: storeyPlan(layout, index).floorPlanTransform,
        floorPlan3DEffect: view.floorPlan3DEffect,
        yOffset: floorElevation(layout.floors, index),
        wallHeight: storeyHeight(floor),
        groundY: lowestGround(layout.terrain),
        ...(ghostOpacity !== undefined ? { ghostOpacity } : {}),
        // Room corners (#754): head strips where a storey or a roof closes the room.
        roomCorners: { head: index < layout.floors.length - 1 || roofClosesTop, ceilingHoles: computeFloorOpenings(floor) },
        onTextureLoaded: invalidate,
        floorImage: surfaceTexture(THREE, floor.floorImage),
        wallImage: surfaceTexture(THREE, floor.wallImage),
      });
      // The reveals and soffit are part of the north wall, so they are built
      // exactly when that wall is: not on the traced ground floor (buildRoom
      // builds no walls there) and not when the north wall is hidden — the
      // plan dashes the recess then, like the rest of the wall (#392).
      const traced = storeyIsTraced(layout, index);
      if (entrance && index === entrance.floorIndex && !traced) {
        const northHidden = floor.hiddenWalls?.includes('north') ?? false;
        for (const group of buildEntrance(THREE, {
          geometry: entrance,
          // The porch is outdoors: it wears the facade where it faces it (#918).
          wallColor: floor.wallColors?.north ?? '#e8dcc4',
          facadeColor: facadeColorOf(floor, 'north'),
          wallTag: ROOM_OBJECT_TAGS.Wall,
          floorTag: ROOM_OBJECT_TAGS.Floor,
          ...(ghostOpacity !== undefined ? { ghostOpacity } : {}),
        })) {
          if (northHidden && group.userData.wallId === 'north') disposeObject(group);
          else scene.add(group);
        }
      }
      // Balconies (#1117) out from the storey's outer walls.
      addBalconies(THREE, scene, layout, index, ROOM_OBJECT_TAGS.Floor, ghostOpacity);
      tagStorey(scene, firstChild, index);
    }

    applyStoreyRange(scene, storeyRangeRef.current);
    const camera = cameraRef.current;
    if (camera) {
      applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height);
    }
    // Walls, floor and foundation are shadow casters/receivers — recompute the
    // static shadow map now that the shell geometry changed.
    requestShadowUpdate();
    // The shell reads layout.floors/activeFloor but depends on them only
    // through the finishes and openings keys — depending on their identity
    // would rebuild walls, floor meshes, and procedural textures on every
    // item edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, rendererRef, cameraRef,
    // interiorWallsKey: opening ownership is classified across exterior AND
    // interior walls (nearest wall wins), so the exterior hole set changes
    // when interior walls do — without this dep a door claimed by a new
    // interior wall stays double-cut into the exterior wall (#119).
    layout.width, layout.height, cutoutKey, shellFinishesKey, wallOpeningsKey, interiorWallsKey, storeyHeightsKey, layout.terrain, layout.entrance,
    tracedPlansKey, surfaceImagesReadyKey,
    view.floorPlan3DEffect, allFloors, ghostOtherFloors,
    shellActiveKey,
    // Linings and room corners (#754, #758).
    lowShellDetail, roofClosesTop, layout.floors.length,
    // Balconies (#1117).
    balconiesKey,
  ]);

  // The rooms' head strips (#754) show only while walking, under a drawn ceiling.
  useEffect(() => {
    if (!setHeadStripsShown(walkthroughActive) || !isReady) return;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!scene || !camera) return;
    applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height);
    invalidate();
    // wallDisplay and the size are read for the re-apply only; the cutaway effect follows them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, walkthroughActive, invalidate, sceneRef, cameraRef]);
  useEffect(() => () => void setHeadStripsShown(false), []);

  // Cutaway on orbit
  useEffect(() => {
    invalidate();
    if (!isReady) return undefined;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!scene || !camera || !controls) return undefined;

    // Mark dirty instead of rendering here — the change listener fires every
    // interaction frame, and the RAF loop renders that same frame anyway, so a
    // direct render would draw the full scene twice per frame while orbiting.
    const apply = () => {
      const changed = applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height);
      // Walls cast shadows (#132) and the shadow map is static: refresh it
      // when a cutaway flip actually hid/showed a wall — which happens only
      // when the camera crosses a wall plane, not on every orbit frame.
      if (changed) requestShadowUpdate();
      invalidate();
    };
    apply();
    controls.addEventListener('change', apply);
    return () => controls.removeEventListener('change', apply);
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, rendererRef, cameraRef, controlsRef, wallDisplay, layout.width, layout.height]);

  // Walkthrough enclosure (#359): when only the active storey is built, the
  // walker gets the underside of the storey above, and the stairwells are
  // lined up to the storey above and down to the one below — otherwise the
  // view up or down the stairs runs out into the sky or the garden. The
  // walkthrough now builds every storey (#446): the plate stays (the floor
  // above is invisible from below without it); the shafts line the
  // stairwells while the storeys either side are hidden (the walker away
  // from the stairs), so a hole never shows the sky, and go when they show.
  const neighboursHidden = walkthroughActive && walkIndoors && !walkNearStairs;
  // Keyed on primitives so nothing is built, or rebuilt, outside walkthrough.
  const ceiling = walkthroughActive ? walkthroughCeiling(layout.floors, activeFloorIndex) : null;
  const pit = walkthroughActive ? walkthroughPit(layout.floors, activeFloorIndex) : null;
  const ceilingY = ceiling?.y;
  const ceilingCapY = ceiling?.capY;
  const pitY = pit?.y;
  const pitTopY = pit?.topY;
  const pitFloorColor = pit ? layout.floors[activeFloorIndex - 1]?.floorColor : undefined;
  useEffect(() => {
    invalidate();
    if (!isReady || (ceilingY === undefined && pitY === undefined)) return undefined;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return undefined;

    const group = buildCeiling(THREE, {
      scene,
      width: layout.width,
      depth: layout.height,
      cutout: layout.cutout,
      // The storey above's floor plate faces up only, so the walker below
      // sees its underside here, every storey built or not (#446).
      above:
        ceilingY !== undefined && ceilingCapY !== undefined
          ? { y: ceilingY, capY: ceilingCapY, openings: computeFloorOpenings(activeFloor) }
          : null,
      below:
        pitY !== undefined && pitTopY !== undefined && pitFloorColor !== undefined
          ? { y: pitY, topY: pitTopY, openings: computeFloorOpenings(layout.floors[activeFloorIndex - 1]), floorColor: pitFloorColor }
          : null,
      // Open onto the real storeys when they are drawn.
      shafts: !allFloors || neighboursHidden,
    });
    if (!group) return undefined;
    requestShadowUpdate();
    return () => {
      removeCeiling(scene);
      requestShadowUpdate();
      invalidate();
    };
    // activeFloor and the storey below are read for their stairwells only;
    // wallOpeningsKey covers them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, ceilingY, ceilingCapY, pitY, pitTopY, pitFloorColor, activeFloorIndex, allFloors, neighboursHidden, layout.width, layout.height, cutoutKey, wallOpeningsKey]);

  useEffect(() => () => releaseDetailTextures(), []);

  // The two ground heights, as primitives: the furniture stands garden items
  // on them (#665) and the street is built on them.
  const terrainFrontY = layout.terrain?.frontY;
  const terrainBackY = layout.terrain?.backY;

  // Furniture meshes
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    // Per-item diff (#404): a group is rebuilt only when what it is built from
    // changed; a move, turn, mirror or lock re-places the existing group. A
    // group no longer in this scene (the scene was rebuilt) is forgotten, and
    // furniture this map doesn't know is dropped.
    const meshes = furnitureMeshesRef.current;
    for (const [key, entry] of meshes) if (entry.group.parent !== scene) meshes.delete(key);
    const tracked = new Set<ThreeNS.Object3D>([...meshes.values()].map((entry) => entry.group));
    let changed = false;
    for (const obj of [...scene.children]) {
      if (obj.userData.type === ROOM_OBJECT_TAGS.Furniture && !tracked.has(obj)) {
        removeAndDispose(scene, obj);
        changed = true;
      }
    }

    const planned = new Map<string, PlannedFurniture>();
    const nextBuildKeys = new Map<string, string>();
    // A garden item stands on the ground under it on a sloped site (#665), and on a deck (#924).
    const site = {
      width: layout.width,
      height: layout.height,
      cutout: layout.cutout,
      terrain: terrainFrontY !== undefined && terrainBackY !== undefined ? { frontY: terrainFrontY, backY: terrainBackY } : undefined,
      grounds: groundsFromSceneKey(raisedKey),
    };
    for (const { index, items, collisions } of furniturePlan) {
      const floor = layout.floors[index];
      const isActive = index === activeFloorIndex;
      const floorY = floorElevation(layout.floors, index);
      const storeyH = storeyHeight(floor);
      // The wall each door and window is cut into: the group follows that
      // wall's visibility in cutaway and walls-down (#659).
      const owners = classifyOpeningOwners(items, layout.width, layout.height, floor?.interiorWalls ?? [], layout.cutout);
      // Doors and windows in a built outer wall stand back in its reveal, and
      // curtains over one out in front of it (#758).
      const revealContext = {
        width: layout.width,
        depth: layout.height,
        cutout: layout.cutout,
        hiddenWalls: floor?.hiddenWalls,
        noWalls: storeyIsTraced(layout, index),
      };
      const setbacks = revealSetbacks(items, owners, revealContext, storeyH);
      // The footprint and this storey's porch gap: where wall-face parts go (#1034).
      const revealBuilding = openingWallContext(layout, index);
      items.forEach((item, i) => {
        const collision = collisions[i] === true;
        // Stairs climb to the floor above and openings are fitted into the
        // storey, so the mesh matches the hole cut for it (#202, #277); a
        // flight under the roof stops at the attic plate (#654).
        const fitted = itemForStorey(item, floor, underRoof(layout, index));
        const key = furnitureMeshKey(index, item.id);
        const owner = owners.get(item.id);
        const revealSetback = setbacks.get(item.id) ?? 0;
        // Where a barn door's leaf or a window's shutters hang (#1034).
        const outsideSide = hangsOnWallFace(item) ? openingOutsideSide(item, revealBuilding) : undefined;
        const shutters = droppedShutters(item, revealBuilding);
        // #965: a door or window in a wall hidden through Wall visibility goes with it.
        const ownerHidden = openingOnHiddenWall(owner, revealContext);
        // On a surface's level (#1115), else the ground or deck under a garden item, else the floor.
        const standY = (stackStandY(item, items, index, site) ?? floorY) + restElevation(item, items);
        // The season and the growth of a garden piece (#1121, #1122).
        const look = gardenLooks.lookOf(item);
        // A placed person on a seat sits on it (#1216).
        const seat = item.type === 'person' ? personSeatPose(item, items) : null;
        planned.set(key, { item, fitted, collision, floorIndex: index, standY, storeyH, isActive, revealSetback, ownerHidden, ...(owner ? { owner } : {}), ...(outsideSide !== undefined ? { outsideSide } : {}), ...(shutters ? { shutters } : {}), ...(look ? { look } : {}), ...(seat ? { seat } : {}) });
        nextBuildKeys.set(
          key,
          furnitureBuildKey({ item: fitted, collision, storeyHeight: storeyH, ghosted: ghostOtherFloors && !isActive, peopleModelStage, revealSetback, ...(outsideSide !== undefined ? { outsideSide } : {}), ...(shutters ? { shutters } : {}), ...(look ? { look } : {}), ...(seat ? { seat } : {}) })
        );
      });
    }

    const diff = diffFurniture(new Map([...meshes].map(([key, entry]) => [key, entry.buildKey])), nextBuildKeys);
    for (const key of diff.removed) {
      const entry = meshes.get(key);
      if (entry) removeAndDispose(scene, entry.group);
      meshes.delete(key);
      changed = true;
    }
    for (const key of diff.built) {
      const spec = planned.get(key);
      const buildKey = nextBuildKeys.get(key);
      if (!spec || buildKey === undefined) continue;
      const stale = meshes.get(key);
      if (stale) removeAndDispose(scene, stale.group);
      const group = createFurnitureModel(THREE, spec.fitted, spec.collision, spec.storeyH, spec.revealSetback, spec.outsideSide, spec.shutters, spec.look, spec.seat);
      // Covers builder parts that bypass the shared material() helper (#167).
      if (spec.collision) applyCollisionTint(group);
      if (ghostOtherFloors && !spec.isActive) ghostifyGroup(group);
      group.userData.type = ROOM_OBJECT_TAGS.Furniture;
      group.userData.id = spec.item.id;
      scene.add(group);
      // The player's own photo (#1111), once its image is decoded; not under
      // the collision tint or on a ghosted storey.
      const photo = spec.collision || (ghostOtherFloors && !spec.isActive) ? null : itemPhotoRef(spec.fitted);
      if (photo) dressItemPhoto(THREE, group, photo, invalidate);
      // An imported model (#1179) in a piece's box, once parsed; not on a ghosted storey.
      const model = ghostOtherFloors && !spec.isActive ? null : itemModelRef(spec.fitted);
      if (model) dressItemModel(THREE, group, model, spec.collision, () => { requestShadowUpdate(); invalidate(); });
      meshes.set(key, { group, buildKey });
      changed = true;
    }
    for (const [key, spec] of planned) {
      const group = meshes.get(key)?.group;
      const position = spec.item.position;
      if (!group || !position) continue;
      const rotation = spec.item.rotation ?? 0;
      const scaleX = spec.item.mirrored ? -1 : 1;
      if (
        group.position.x !== position.x || group.position.y !== spec.standY || group.position.z !== position.z ||
        group.rotation.y !== rotation || group.scale.x !== scaleX
      ) {
        group.position.set(position.x, spec.standY, position.z);
        group.rotation.y = rotation;
        group.scale.x = scaleX;
        changed = true;
      }
      group.userData.floorIndex = spec.floorIndex;
      if (spec.owner) {
        group.userData.ownerTag = spec.owner.kind === 'interior' ? 'interior-wall' : ROOM_OBJECT_TAGS.Wall;
        group.userData.wallId = spec.owner.kind === 'interior' ? spec.owner.wallId : spec.owner.wall;
      } else {
        delete group.userData.ownerTag;
        delete group.userData.wallId;
      }
      // #965: hidden with its wall (applyWallDisplay reads it).
      if (spec.ownerHidden) group.userData[HIDDEN_OWNER_KEY] = true;
      else delete group.userData[HIDDEN_OWNER_KEY];
      group.userData.locked = spec.item.locked === true || !spec.isActive;
      // Inactive-floor groups are excluded from pointer raycasts entirely
      // (see drag-handlers' furnitureList, #122).
      group.userData.ghostFloor = !spec.isActive;
    }

    // Bump the revision so the drag/hover raycast pre-filter cache re-reads
    // the set and its ghostFloor flags, and a gesture begun before this
    // change aborts (drag-handlers). Recompute the static shadow map only
    // when a shadow caster was added, removed or moved.
    if (changed) applyStoreyRange(scene, storeyRangeRef.current);
    // A rebuilt or re-owned door or window takes its wall's visibility now,
    // not on the next orbit (#659).
    const camera = cameraRef.current;
    if (camera) applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height);
    scene.userData[FURNITURE_REVISION_KEY] =
      ((scene.userData[FURNITURE_REVISION_KEY] as number | undefined) ?? 0) + 1;
    // A TV rebuilt while switched on comes back lit (#910).
    applyTvScreens(scene, tvsOnRef.current);
    if (changed) requestShadowUpdate();
    // Keyed on the plan's signatures, not `layout.floors` identity: wall
    // paint, floor patterns and interior walls give the floors a new
    // identity without touching an item, and rebuilt every mesh plus the
    // shadow map per colour-input event (#214). storeyHeightsKey covers the
    // floor elevations and itemForStorey's fitting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, cameraRef,
    itemsKey, collisionKey, storeyHeightsKey,
    activeFloorIndex, allFloors, ghostOtherFloors,
    // Opening ownership (#659) reads the partitions and the footprint; the
    // wall display is re-applied to the groups it stamps.
    interiorWallsKey, cutoutKey, layout.width, layout.height, wallDisplay,
    // The reveal set-back reads which outer walls are built (#758).
    revealWallsKey,
    // A stair's rise reads whether it is under a roof (#654).
    roofStyle,
    // Garden items stand on the ground (#665) and on a deck (#924).
    terrainFrontY, terrainBackY, raisedKey,
    // Not read in the body: createFurnitureModel picks the rigged person up
    // from the model cache, and this re-runs the build once it's filled.
    peopleModelStage,
    // The garden's season and growth (#1121, #1122).
    gardenLooks,
  ]);

  // Baked contact shadows (#754), one per solid storey on screen. The plans
  // are the key: a repaint or a colour change leaves them equal, and a drag
  // only commits at the drop, so this never runs per move. A ghosted storey
  // shows none.
  // The pet walking in EXPLORE (#1123) leaves no patch on its spot.
  const contactPlans = useMemo(
    () =>
      furniturePlan.flatMap(({ index }) => {
        if (ghostOtherFloors && index !== activeFloorIndex) return [];
        const plan = planContactShadow(entranceBuilding, index);
        if (!plan) return [];
        return walkingPetId === null ? [plan] : [{ ...plan, blobs: plan.blobs.filter((blob) => blob.id !== walkingPetId) }];
      }),
    [furniturePlan, entranceBuilding, ghostOtherFloors, activeFloorIndex, walkingPetId]
  );
  const contactKey = useMemo(() => JSON.stringify(contactPlans), [contactPlans]);
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;
    for (const plan of contactPlans) {
      const mesh = buildContactShadow(THREE, plan);
      if (!mesh) continue;
      mesh.userData[STOREY_KEY] = plan.storey;
      scene.add(mesh);
    }
    applyStoreyRange(scene, storeyRangeRef.current);
    return () => {
      removeContactShadows(scene);
      invalidate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, threeModuleRef, sceneRef, contactKey]);

  // The collision marks (#1182) are editing aids: none in a photo, EXPLORE,
  // the walkthrough or a tour, where a colliding item keeps its red tint alone.
  const outlinePhoto = usePhotoModeActive();
  const exploring = useExploring();
  const touring = useTourPhase() === 'touring';
  const collisionMarks = !outlinePhoto && !exploring && !walkthroughActive && !touring;
  const sloped = layout.terrain !== undefined && layout.terrain.frontY !== layout.terrain.backY;

  // Selection / highlight outlines. Kept out of the furniture effect above so
  // a selection click only swaps the outline LineSegments instead of
  // touching the furniture meshes.
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    const outlineIds = new Set<string>([...extraSelectedIds, ...highlightedIds]);
    if (selectedItemId) outlineIds.add(selectedItemId);
    const activePlan = furniturePlan.find((floor) => floor.index === activeFloorIndex);
    const planIndexById = new Map(activePlan?.items.map((item, i) => [item.id, i]) ?? []);

    for (const group of scene.children) {
      if (group.userData.type !== ROOM_OBJECT_TAGS.Furniture) continue;
      const current = group.children.find((child) => child.userData.type === 'selection-outline');
      const id = group.userData.id as string;
      const planIndex = group.userData.floorIndex === activeFloorIndex ? planIndexById.get(id) : undefined;
      const item = planIndex === undefined ? undefined : activePlan?.items[planIndex];
      // A colliding item is outlined too, dashed, over hazard stripes (#1182):
      // editing aids, never in a photo, EXPLORE, the walkthrough or a tour.
      const primary = selectedItemId === id;
      const looks = item && planIndex !== undefined && activePlan
        ? outlineLooks({
            primary,
            extra: !primary && extraSelectedIds.has(id),
            highlighted: outlineIds.has(id),
            collision: activePlan.collisions[planIndex] === true,
            marks: collisionMarks,
          })
        : null;

      let wanted: { looks: OutlineLooks; plate: boolean; width: number; depth: number; band: { bottom: number; top: number }; signature: string } | null = null;
      if (item && looks) {
        // Around the built mesh, not floor-to-height: a painting hangs at 0.8 m
        // and a window starts at its sill (#376).
        // A sitter is outlined seated (#1216).
        const seat = item.type === 'person' && item.sitsOn !== undefined ? personSeatPose(item, activePlan?.items ?? []) : null;
        const band = seat ? personBand(item.height, seat) : mountBand(itemForStorey(item, activeFloor, underRoof(layout, activeFloorIndex)), storeyHeight(activeFloor));
        // The primary keeps a hidden plate, for a drag to show live.
        const onSlope = sloped && item.position !== undefined && gardenGroundY(activeFloorIndex, item.position, layout) !== null;
        const plate = looks.colliding?.dashed === true && (looks.collision || primary) && plateFits(band.bottom, onSlope);
        const look = builtLook(looks);
        wanted = {
          looks,
          plate,
          width: item.width,
          depth: item.depth,
          band,
          signature: `${look?.accent}|${look?.dashed}|${looks.clear?.accent}|${looks.colliding?.accent}|${looks.colliding?.dashed}|${plate}|${item.width}|${item.depth}|${band.bottom}|${band.top}`,
        };
      }

      // An outline that already matches stays: the group carries it through a
      // move or turn, and disposing its material would release the line shader
      // program, recompiled on the next frame (#404).
      if (current && current.userData.signature === wanted?.signature) continue;
      if (current) {
        group.remove(current);
        disposeObject(current);
      }
      if (!wanted) continue;

      const { looks: outlineLooksWanted, width, depth, band } = wanted;
      const geometry = new THREE.BoxGeometry(width, band.top - band.bottom, depth);
      const edges = new THREE.EdgesGeometry(geometry);
      geometry.dispose();
      const outline = new THREE.LineSegments(edges, outlineMaterial(THREE, builtLook(outlineLooksWanted) ?? { accent: 0, dashed: false }));
      outline.computeLineDistances();
      if (wanted.plate) {
        const plate = collisionPlate(THREE, width, depth);
        if (plate) {
          plate.position.y = -(band.bottom + band.top) / 2 + COLLISION_PLATE_LIFT;
          plate.visible = outlineLooksWanted.collision;
          outline.add(plate);
        }
      }
      rememberLooks(outline, outlineLooksWanted);
      outline.position.y = (band.bottom + band.top) / 2;
      // Around the frame where it stands, back in its reveal (#758).
      outline.position.z = (group.userData.revealSetback as number | undefined) ?? 0;
      outline.userData.type = 'selection-outline';
      markOcclusionOverlay(outline);
      outline.userData.signature = wanted.signature;
      // Decoration, not a pointer target: the furniture raycast is recursive
      // and a line's pick threshold would give the item a hit halo (#333).
      outline.raycast = () => {};
      group.add(outline);
    }
    // The furniture effect above destroys the outline children of every group
    // it rebuilds, so this effect also carries every one of its keys
    // that it doesn't read itself — otherwise a selected item loses its
    // outline after a Show-All-Floors or wall-display toggle, or once the
    // rigged person model loads (#335). It reads the same plan, so it is
    // keyed on the same signatures (#214).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isReady, invalidate, threeModuleRef, sceneRef,
    activeFloorIndex, selectedItemId, extraSelectedIds, highlightedIds, collisionMarks, sloped,
    itemsKey, collisionKey, storeyHeightsKey, allFloors, ghostOtherFloors, peopleModelStage,
    roofStyle, layout.floors.length,
    // A door or window rebuilt for its reveal (#758) loses its outline too.
    interiorWallsKey, cutoutKey, layout.width, layout.height, revealWallsKey,
  ]);

  // The active storey while the others are ghosted, else -1: its cones stay
  // over the world (#552). One number, so the overlays key on nothing wider.
  const ghostedActiveStorey = ghostOtherFloors ? activeFloorIndex : -1;

  // Wi-Fi rings + camera vision cones. Independently tagged overlays, so
  // toggling them (or editing items) never touches the furniture meshes.
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    removeTagged(scene, ROOM_OBJECT_TAGS.Signal, ROOM_OBJECT_TAGS.CameraVision);
    if (!view.showWiFiSignals && !view.showCameraVision) return;

    // A cone with a storey drawn above it, or seen by the walker, is hidden
    // by floor plates and walls; the top storey's, and the active one's under
    // ghosted storeys, paint over the world (#552).
    const topStorey = furniturePlan.reduce((top, floor) => Math.max(top, floor.index), -1);
    for (const { index, items } of furniturePlan) {
      const firstChild = scene.children.length;
      const floorY = floorElevation(layout.floors, index);
      if (view.showWiFiSignals) {
        addSignalOverlays(THREE, scene, items, floorY);
      }
      if (view.showCameraVision) {
        addVisionCones(THREE, scene, items, floorY, index, storeyHeight(layout.floors[index]), {
          occludable: visionConesOccludable(index, topStorey, walkthroughActive, ghostedActiveStorey),
        });
      }
      // Hidden with their storey while walking (#552).
      tagStorey(scene, firstChild, index);
    }
    applyStoreyRange(scene, storeyRangeRef.current);
    // Keyed on what the overlays read, not `layout.floors` identity (#214)
    // nor every item edit (#409); the plan already follows the active floor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isReady, invalidate, threeModuleRef, sceneRef,
    overlaysKey, storeyHeightsKey,
    view.showWiFiSignals, view.showCameraVision, walkthroughActive, ghostedActiveStorey,
  ]);

  // Sun hours per room (#1106): the active storey's floor tinted by its
  // approximate hours of direct sun, as on the plan. Keyed on the figures,
  // so an edit that changes no room's sun rebuilds nothing.
  // Never in a photo: photo mode hides every overlay of the editor.
  const photoActive = usePhotoModeActive();
  const sunHoursShown = view.showSunHours === true && layout.sunSite !== undefined && !walkthroughActive && !photoActive;
  // Its code is in the overlays' chunk (hooks/plan-overlays.ts), asked for as the tint first shows;
  // after a failed load, again on the next change to the house (the tint never stays off for good).
  const overlays = useLazyPart(planOverlaysPart, sunHoursShown, layout);
  const sunHoursKey = sunHoursShown && layout.sunSite && overlays
    ? JSON.stringify(overlays.cachedRoomSunHours(layout, activeFloorIndex, layout.sunSite).map(({ room, hours }): SunTint => ({ outline: room.outline, holes: room.holes ?? [], hours })))
    : '';
  const sunHoursFloorY = floorElevation(layout.floors, activeFloorIndex);
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene || !overlays) return;
    overlays.removeSunHoursOverlay(scene);
    if (!sunHoursKey) return;
    scene.add(overlays.buildSunHoursOverlay(THREE, JSON.parse(sunHoursKey) as SunTint[], sunHoursFloorY));
    return () => {
      overlays.removeSunHoursOverlay(scene);
      invalidate();
    };
  }, [isReady, invalidate, threeModuleRef, sceneRef, sunHoursKey, sunHoursFloorY, overlays]);

  // Lighting. The sun's shadow camera is fitted to everything that casts a
  // shadow (#282); the box is a string so the effect keys on its value.
  const shadowBoxKey = JSON.stringify(
    shadowCasterBounds({
      width: layout.width,
      depth: layout.height,
      eavesY: buildingHeight(layout.floors),
      storeys: layout.floors.length,
      ...(layout.terrain ? { terrain: layout.terrain } : {}),
      ...(layout.frontage ? { frontage: layout.frontage } : {}),
      ...(layout.neighbours ? { neighbours: layout.neighbours } : {}),
    })
  );
  // The true sun's site (#1106), by value: absent keeps the stylised sun.
  const sunSiteKey = layout.sunSite ? JSON.stringify(layout.sunSite) : '';
  const sunSite = useMemo(() => (sunSiteKey ? (JSON.parse(sunSiteKey) as SunSite) : null), [sunSiteKey]);
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    // The weather overcasts the same profile and tints the lot's ground (#189).
    applyTimeOfDay(THREE, scene, view.timeOfDay, view.weather, JSON.parse(shadowBoxKey) as ShadowBox, sunSite);
    // The sun's angle/position changed, so the (static) shadow map must be
    // recomputed or shadows would stay frozen at the previous time of day.
    requestShadowUpdate();
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, view.timeOfDay, view.weather, shadowBoxKey, sunSite]);

  // Lamps (#393): a fixed pool of point lights given to the lamps nearest
  // where the viewer is — the orbit target, or the walker in walkthrough —
  // re-assigned on an hour step, a lamp edit, and, at night with more lamps
  // than lights, when that point has moved a metre: a cheap check every
  // 400 ms catches orbit gestures, presets, floor switches and walking alike,
  // never per frame. Point lights cast no shadow, so neither the sky nor the
  // shadow map is rebuilt here.
  const skyAtHour = useMemo(() => computeSiteSkyProfile(view.timeOfDay, 'clear', sunSite), [view.timeOfDay, sunSite]);
  // The lamps' shaders warm up before the true dusk too (#1106).
  const lampHour = sunSite ? stylisedHour(sunSite.latitude, sunSite.day, view.timeOfDay) : view.timeOfDay;
  const lampLevel = skyAtHour.lamps;
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const scene = sceneRef.current;
    if (!scene) return;

    const lamps = JSON.parse(lampsKey) as LampLight[];
    const focusPoint = (): { x: number; y: number; z: number } => {
      const camera = cameraRef.current;
      // Mid-glide, where the camera is headed: a floor switch lights the new storey (#930).
      const ahead = walkthroughActive ? null : cameraMoveEnd(controlsRef.current)?.target;
      if (ahead) return { x: ahead[0], y: ahead[1], z: ahead[2] };
      const target = walkthroughActive ? camera?.position : controlsRef.current?.target;
      return target ? { x: target.x, y: target.y, z: target.z } : { x: 0, y: 0, z: 0 };
    };
    let last = focusPoint();
    const assign = (focus: { x: number; y: number; z: number }) => {
      last = focus;
      applyLampPool(scene, planLampPool(lamps, focus, lampLevel, LAMP_POOL_SIZE, keepLampPoolLit));
      invalidate();
    };
    assign(last);
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    // Before dusk, compile the lit-pool shaders so the lamps come on without
    // a stall; repeated each hour step, it only compiles what is new.
    if (lampLevel === 0 && lamps.length > 0 && isLampPrewarmHour(lampHour) && renderer && camera) {
      prewarmLampPool(renderer, scene, camera);
    }
    // With no more lamps than lights every lamp is lit wherever you look.
    if (lampLevel === 0 || lamps.length <= LAMP_POOL_SIZE) return;
    const timer = window.setInterval(() => {
      const focus = focusPoint();
      if (Math.hypot(focus.x - last.x, focus.y - last.y, focus.z - last.z) > LAMP_REASSIGN_DISTANCE) assign(focus);
    }, 400);
    return () => window.clearInterval(timer);
  }, [isReady, invalidate, sceneRef, controlsRef, rendererRef, cameraRef, lampsKey, keepLampPoolLit, lampLevel, lampHour, walkthroughActive]);

  // Outdoor
  // Read once per choice: it asks matchMedia.
  const quality = useMemo(() => currentQuality(view.renderQuality), [view.renderQuality]);
  const { groundTile, richScenery } = quality;
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;
    setOutdoorVisible(THREE, scene, view.showOutdoor, layout.width, layout.height, {
      groundTile,
      richScenery,
      ...(layout.cutout ? { cutout: layout.cutout } : {}),
      ...(layout.terrain ? { terrain: layout.terrain } : {}),
      ...(layout.neighbours ? { neighbours: layout.neighbours } : {}),
      ...(layout.frontage ? { frontage: layout.frontage } : {}),
      ...(groundsKey ? { grounds: groundsFromSceneKey(groundsKey) } : {}),
      ...(coversKey ? { covers: coversFromSceneKey(coversKey) } : {}),
    });
    // Trees/shrubs are shadow casters; the shadow map is static (autoUpdate off)
    // so it must be told the caster set changed.
    requestShadowUpdate();
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, view.showOutdoor, layout.width, layout.height, layout.cutout, layout.terrain, layout.neighbours, layout.frontage, groundTile, richScenery, groundsKey, coversKey]);

  // The street of neighbours (#202, #310). Never touched by applyWallDisplay,
  // so they stay put in every wall-display mode (#201). Keyed on exactly what
  // the generator reads — the neighbour flags and seed, the roof's style and
  // colour, the two ground heights, the road line — not on the whole
  // `layout.roof` / `layout.terrain` objects, so a dormer drag or a colour
  // picker tick doesn't rebuild the street (#283).
  const neighboursKey = JSON.stringify(layout.neighbours ?? null);
  const roofColor = layout.roof?.color;
  // The attached houses copy our pitch, only when one is set (#916).
  const roofPitch = layout.roof?.pitch;
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;
    if (!hasNeighbours(layout.neighbours)) {
      removeNeighbours(scene);
    } else {
      const houses = generateStreet({
        width: layout.width,
        depth: layout.height,
        floorYs: layout.floors.map((_floor, index) => floorElevation(layout.floors, index)),
        eavesY: buildingHeight(layout.floors),
        ...(roofStyle ? { roof: { style: roofStyle, ...(roofColor ? { color: roofColor } : {}) } } : {}),
        ...(roofPitch !== undefined ? { roofPitch } : {}),
        ...(terrainFrontY !== undefined && terrainBackY !== undefined
          ? { terrain: { frontY: terrainFrontY, backY: terrainBackY } }
          : {}),
        ...(layout.frontage ? { frontage: layout.frontage } : {}),
        ...(layout.neighbours ? { neighbours: layout.neighbours } : {}),
      });
      buildNeighbours(THREE, scene, houses);
    }
    requestShadowUpdate();
    // layout.floors is read for storey heights only (storeyHeightsKey +
    // floor count), and layout.neighbours / roof / terrain through the
    // narrow keys above, so an item edit doesn't rebuild the neighbours.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, layout.width, layout.height, layout.floors.length, storeyHeightsKey, neighboursKey, roofStyle, roofColor, roofPitch, terrainFrontY, terrainBackY, layout.frontage]);

  // Interior walls
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    clearInteriorWalls(scene);
    const floorsToRender = allFloors
      ? layout.floors.map((floor, index) => ({ floor, index }))
      : [{ floor: activeFloor, index: activeFloorIndex }];

    // The porch back wall is an ordinary partition, but partitions stop 0.4 m
    // short of the ceiling while the porch soffit sits at `topY`: on any
    // storey under 2.8 m that left an open slot from the street into the
    // house (#275). It gets its own height — at least the soffit, never
    // above its storey (the reducer keeps the recess on the street storey).
    const entrance = layout.entrance
      ? entranceGeometry(layout.entrance, {
          width: layout.width,
          depth: layout.height,
          cutout: layout.cutout,
          floors: layout.floors,
          ...(layout.terrain ? { terrain: layout.terrain } : {}),
        })
      : null;

    for (const { floor, index } of floorsToRender) {
      // The porch back wall wears the facade on its street side (#918).
      const walls =
        entrance && index === entrance.floorIndex
          ? withPorchFacade(floor.interiorWalls ?? [], facadeColorOf(floor, 'north'), { x: (entrance.x0 + entrance.x1) / 2, z: entrance.frontZ })
          : floor.interiorWalls ?? [];
      if (walls.length === 0) continue;
      const firstChild = scene.children.length;
      const isActive = index === activeFloorIndex;
      const floorY = floorElevation(layout.floors, index);
      // Walking, partitions reach the ceiling instead of stopping 0.4 m
      // short of it, which left a slot into the next room (#656).
      const wallHeight = walkthroughActive ? walkthroughPartitionHeight(floor) : interiorWallHeight(floor);
      const wallHeights =
        entrance && index === entrance.floorIndex
          ? new Map([[
              ENTRANCE_WALL_ID,
              Math.min(storeyHeight(floor) - 0.01, Math.max(wallHeight, entrance.topY - floorY)),
            ]])
          : undefined;
      renderInteriorWalls(
        THREE, scene, walls,
        floorY,
        otherFloorGhostOpacity(allFloors, wallDisplay, isActive),
        {
          openingCandidates: floor.items,
          roomWidth: layout.width,
          roomDepth: layout.height,
          cutout: layout.cutout,
          wallHeight,
          ...(wallHeights ? { wallHeights } : {}),
          storeyHeight: storeyHeight(floor),
          faceImage: (wall, side) => surfaceTexture(THREE, side === 'a' ? wall.image : wall.imageB),
        }
      );
      tagStorey(scene, firstChild, index);
    }
    applyStoreyRange(scene, storeyRangeRef.current);
    // Walls come out visible and this runs after the cutaway effect: re-apply
    // the display so walls-down survives a rebuild, e.g. the ghosting flip on
    // leaving walkthrough with "show all floors" on (#359).
    const camera = cameraRef.current;
    if (camera) {
      applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height);
    }
    // Interior walls cast shadows — recompute the static shadow map after any
    // add/remove/re-extrude so their cast shadows don't go stale.
    requestShadowUpdate();
    // layout.floors/activeFloor are read for the wall segments and the
    // door/window opening candidates only; the two keys cover exactly that,
    // so a furniture edit doesn't re-extrude every interior wall.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, cameraRef, interiorWallsKey, surfaceImagesReadyKey, porchFacadeKey, wallOpeningsKey, storeyHeightsKey, shellActiveKey, allFloors, ghostOtherFloors, walkthroughActive, layout.width, layout.height, cutoutKey, layout.entrance, layout.terrain]);

  // The guard rail round each storey's stairwells (#923), shown and hidden
  // with the partitions.
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    clearStairwellRails(scene);
    const indices = allFloors ? layout.floors.map((_floor, index) => index) : [activeFloorIndex];
    for (const index of indices) {
      const rail = buildStairwellRail(
        THREE,
        stairwellRailSegments(layout, index),
        floorElevation(layout.floors, index),
        otherFloorGhostOpacity(allFloors, wallDisplay, index === activeFloorIndex)
      );
      if (!rail) continue;
      rail.userData[STOREY_KEY] = index;
      scene.add(rail);
    }
    applyStoreyRange(scene, storeyRangeRef.current);
    const camera = cameraRef.current;
    if (camera) {
      applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height);
    }
    requestShadowUpdate();
    // The rail reads the stairs (wallOpeningsKey), the partitions upstairs,
    // the storey heights and the footprint only, so an item edit leaves it be.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, cameraRef, interiorWallsKey, wallOpeningsKey, storeyHeightsKey, shellActiveKey, allFloors, ghostOtherFloors, layout.width, layout.height, cutoutKey]);

  // Which storeys are drawn while walking indoors (#446). Declared after the
  // shell, partition and furniture effects, so a rebuild in the same commit
  // is covered; those effects apply the range to what they add as well.
  useEffect(() => {
    if (!isReady) return;
    const scene = sceneRef.current;
    if (!scene) return;
    applyStoreyRange(scene, { from: shownFrom, to: shownTo });
    const camera = cameraRef.current;
    if (camera) applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height);
    requestShadowUpdate();
    invalidate();
    // wallDisplay and the footprint are read to re-apply the display only;
    // the cutaway effect owns changes to them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, requestShadowUpdate, sceneRef, cameraRef, shownFrom, shownTo]);

  // Cyan outline on selected wall. Declared AFTER the shell + interior-wall
  // rebuild effects and keyed on the same rebuild keys, so it always snapshots
  // the CURRENT wall mesh. If it ran before the rebuilds (or without those
  // keys) a hidden/moved/re-extruded wall would leave a stale floating outline.
  useEffect(() => {
    invalidate();
    if (!isReady) return undefined;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return undefined;

    for (const child of [...scene.children]) {
      if (child.userData.type === 'wall-selection') removeAndDispose(scene, child);
    }
    if (!selectedWall) return undefined;

    const tag = selectedWall.kind === 'interior' ? 'interior-wall' : 'wall';
    // A side of the shell is every face it paints: on an L the notch wall
    // too, which the click may have picked (#783).
    const wallMeshes: ThreeNS.Mesh[] =
      selectedWall.kind === 'interior'
        ? scene.children.filter(
          (obj): obj is ThreeNS.Mesh => obj.userData.type === tag && obj.userData.wallId === selectedWall.id
        ).slice(0, 1)
        : shellWallFaces(scene, selectedWall.id, activeFloorIndex);
    if (wallMeshes.length === 0) return undefined;

    const material = new THREE.LineBasicMaterial({
      color: 0x7ff3ff,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const outlines = wallMeshes.map((wallMesh) => {
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(wallMesh.geometry), material);
      outline.position.copy(wallMesh.position);
      outline.rotation.copy(wallMesh.rotation);
      outline.scale.copy(wallMesh.scale);
      outline.renderOrder = 999;
      outline.userData.type = 'wall-selection';
      markOcclusionOverlay(outline);
      // Owner reference + initial visibility: applyWallDisplay keeps the
      // outline in lockstep with its wall on every orbit, and a wall already
      // hidden by cutaway must not spawn a visible ghost outline (#133).
      outline.userData.ownerTag = tag;
      outline.userData.ownerStorey = wallMesh.userData[STOREY_KEY];
      outline.userData.wallId = wallDisplayId(wallMesh);
      outline.visible = wallMesh.visible;
      scene.add(outline);
      return outline;
    });
    // The ends of a wall that can move (#718).
    const movable = selectedWall.kind === 'interior' && selectedWall.id !== ENTRANCE_WALL_ID;
    const wall = movable && wallDisplay !== 'down' ? activeFloor.interiorWalls?.find((entry) => entry.id === selectedWall.id) : undefined;
    if (wall) addWallHandles(THREE, scene, wall, activeFloorY);
    invalidate();

    return () => {
      for (const outline of outlines) {
        scene.remove(outline);
        outline.geometry.dispose();
      }
      material.dispose();
      clearWallHandles(scene);
    };
    // Keyed on the shell + interior-wall rebuild keys (not layout.floors
    // identity) so the outline re-snapshots the fresh mesh after any wall
    // rebuild, hide, or move — without rebuilding on unrelated furniture edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isReady, invalidate, threeModuleRef, sceneRef, rendererRef, cameraRef,
    selectedWall, activeFloorIndex, wallDisplay,
    shellFinishesKey, wallOpeningsKey, interiorWallsKey, storeyHeightsKey,
    layout.width, layout.height, cutoutKey, allFloors, ghostOtherFloors,
    // The rest of the shell rebuild's keys: any rebuild makes new wall meshes.
    layout.terrain, layout.entrance, tracedPlansKey,
    view.floorPlan3DEffect, shellActiveKey,
  ]);

  // Lit windows, lamp shades and the street's panes (#759). Runs after the
  // effects that build those meshes and after the lights, and only writes
  // material values, so it is keyed on what they read plus the rebuilds that
  // hand it new materials. A pane seen from inside shows the dark outside:
  // the walker's, and the orbit camera's over cut or lowered walls.
  const nightGlowKey = useMemo(
    () => JSON.stringify(nightGlowPlan(layout.floors, entranceBuilding, isLampOff)),
    [layout.floors, entranceBuilding, isLampOff]
  );
  const walkerInside = walkthroughActive && walkIndoors;
  const panesSeenFromInside = walkerInside || wallDisplay !== 'up';
  // The night through a pane, for a walker inside (#953): only as the sky
  // goes dark, so dusk keeps its glow.
  const outsideDark = skyAtHour.twilight ** 4;
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;
    applyNightGlow(THREE, scene, {
      plan: JSON.parse(nightGlowKey) as NightGlowPlan,
      level: lampLevel,
      indoors: panesSeenFromInside,
      outsideDark: walkerInside ? outsideDark : 0,
    });
  }, [
    isReady, invalidate, threeModuleRef, sceneRef, nightGlowKey, lampLevel, panesSeenFromInside, walkerInside, outsideDark,
    view.timeOfDay, itemsKey, collisionKey, ghostOtherFloors, allFloors, activeFloorIndex, layout.roof,
    neighboursKey, peopleModelStage,
  ]);

  // TV screens switched on in EXPLORE (#910): material values only. The
  // furniture effect lights a rebuilt TV from the ref; a switch lands here.
  useEffect(() => {
    if (!isReady) return;
    const scene = sceneRef.current;
    if (scene && applyTvScreens(scene, tvsOn)) invalidate();
  }, [isReady, invalidate, sceneRef, tvsOn]);

  // The bounce of a lit room around a walker inside it (#759): a lamp on the
  // walker's storey within reach and with no partition between, never a
  // garden lamp. The walker moves without a render, so its room is checked
  // every 400 ms while walking indoors at night, never per frame; the light
  // changes only when the answer flips.
  const walkerLampsKey = walkthroughActive && walkIndoors && lampLevel > 0 ? lampsKey : null;
  const walkerWallsKey = walkerLampsKey === null ? '' : JSON.stringify(layout.floors[litStorey]?.interiorWalls ?? []);
  useEffect(() => {
    if (!isReady) return;
    const scene = sceneRef.current;
    if (!scene) return;
    if (walkerLampsKey === null) {
      applyIndoorFill(scene, 0);
      invalidate();
      return;
    }
    const lamps = JSON.parse(walkerLampsKey) as LampLight[];
    const walls = JSON.parse(walkerWallsKey) as InteriorWall[];
    const notch = cutoutRect({ width: layout.width, height: layout.height, cutout: layout.cutout ?? null });
    let fill = -1;
    const check = () => {
      const walker = cameraRef.current?.position;
      if (!walker) return;
      const next = roomLampReach(lamps, { x: walker.x, z: walker.z }, walls, notch) > 0 ? lampLevel : 0;
      if (next === fill) return;
      fill = next;
      applyIndoorFill(scene, next);
      invalidate();
    };
    check();
    const timer = window.setInterval(check, 400);
    return () => window.clearInterval(timer);
  }, [isReady, invalidate, sceneRef, cameraRef, walkerLampsKey, walkerWallsKey, lampLevel, layout.width, layout.height, layout.cutout]);

  // Measurement markers
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;
    if (!view.measurementMode || measurementPoints.length === 0) {
      clearMeasurement(scene);
      return;
    }
    renderMeasurement(THREE, scene, measurementPoints, activeFloorY);
  }, [isReady, invalidate, threeModuleRef, sceneRef, view.measurementMode, measurementPoints, activeFloorY]);

  // Item labels
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;
    if (!view.showItemLabels) {
      clearItemLabels(scene);
      return;
    }
    const terrain = terrainFrontY !== undefined && terrainBackY !== undefined ? { frontY: terrainFrontY, backY: terrainBackY } : undefined;
    const site = { width: layout.width, height: layout.height, cutout: layout.cutout, terrain, grounds: groundsFromSceneKey(raisedKey) };
    renderItemLabels(THREE, scene, activeFloor.items, activeFloorY, activeFloor, underRoof(layout, activeFloorIndex), (item) => {
      const ground = stackStandY(item, activeFloor.items, activeFloorIndex, site);
      // Over the surface it stands on (#1115).
      const rest = restElevation(item, activeFloor.items);
      return rest > 0 ? (ground ?? activeFloorY) + rest : ground;
    });
    // activeFloor.items is read through labelsKey only (#409); the storey
    // height, which places a hung item's label (#657), through its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, threeModuleRef, sceneRef, view.showItemLabels, labelsKey, language, activeFloorY, activeFloor.height, roofStyle, layout.floors.length, activeFloorIndex, terrainFrontY, terrainBackY, raisedKey, layout.width, layout.height, layout.cutout]);

  // Roof (#283). Which storey is active only shows or hides it: the roof is
  // built while it is on screen and kept, hidden, below the top storey, so a
  // floor switch no longer rebuilds the roof and every dormer. A roof edit
  // made down there rebuilds it on the way back up, not while hidden.
  // Walking indoors, the roof shows only from the storeys next to it.
  // A gable's ends wear the top storey's walls (#661): only their finish
  // rebuilds it, and only on a gable roof.
  const gableWallsKey = JSON.stringify(gableWallsOf(roofStyle, layout.floors) ?? null);
  // Party walls pin an L gable's main ridge along x (#785); only there does a party-wall change rebuild the roof.
  const roofTerrace =
    !!layout.cutout && layout.roof?.style === 'gable' && layout.roof.ridge !== 'x' && partyWallsHoldRidge(layout.neighbours);
  const roofOnStorey =
    activeFloorIndex === layout.floors.length - 1 ||
    (shownTo >= 0 ? shownTo >= layout.floors.length - 1 : allFloors);
  useEffect(() => {
    invalidate();
    if (!isReady) return;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return;

    if (!layout.roof || layout.roof.style === 'none') {
      removeRoof(scene);
      delete scene.userData[ROOF_BUILD_KEY];
      // The roof is a shadow caster; the static shadow map must be refreshed
      // whether the roof was just built or removed.
      requestShadowUpdate();
      return;
    }

    const baseY = buildingHeight(layout.floors);
    const buildKey = JSON.stringify([layout.roof, layout.width, layout.height, baseY, layout.cutout ?? null, gableWallsKey, roofTerrace]);
    if (roofOnStorey && scene.userData[ROOF_BUILD_KEY] !== buildKey) {
      const gableWalls = gableWallsOf(layout.roof.style, layout.floors);
      buildRoof(THREE, { scene, width: layout.width, depth: layout.height, cutout: layout.cutout, baseY, spec: layout.roof, gableWalls, terrace: roofTerrace });
      scene.userData[ROOF_BUILD_KEY] = buildKey;
      requestShadowUpdate();
    }
    setRoofOnStorey(scene, roofOnStorey);
    // buildRoof adds meshes visible; only applyWallDisplay hides the roof in
    // cutaway/walls-down mode, and it otherwise runs on orbit — so a roof
    // rebuilt while the walls are open would pop in until the camera moves (#119).
    const camera = cameraRef.current;
    if (camera && applyWallDisplay(scene, camera.position.x, camera.position.z, wallDisplay, layout.width, layout.height)) {
      requestShadowUpdate();
    }
    // layout.floors is read for the eaves height (floor count + storey
    // heights) and a gable's end walls (gableWallsKey); keying on its identity
    // would rebuild the roof on every item edit.
    // wallDisplay is read for the initial visibility only: the cutaway effect
    // re-applies it on change, so a display flip needn't rebuild the roof.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, requestShadowUpdate, threeModuleRef, sceneRef, cameraRef, layout.roof, layout.width, layout.height, cutoutKey, layout.floors.length, storeyHeightsKey, roofOnStorey, gableWallsKey, roofTerrace]);

  // Walkthrough attic (#487): walking indoors where the top storey shows,
  // the roof's shingled underside gives way to a plain ceiling that opens
  // into a well under each dormer. Declared after the roof effect, so a roof
  // rebuilt in the same commit is the one whose shell this hides.
  const atticCeiling =
    walkthroughActive && walkIndoors && shownTo >= layout.floors.length - 1 && !!layout.roof && layout.roof.style !== 'none';
  useEffect(() => {
    if (!isReady || !atticCeiling || !layout.roof) return undefined;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return undefined;
    const wells = buildAtticCeiling(THREE, {
      scene,
      width: layout.width,
      depth: layout.height,
      cutout: layout.cutout,
      baseY: buildingHeight(layout.floors),
      spec: layout.roof,
    });
    if (wells) setRoofShellHidden(scene, true);
    invalidate();
    return () => {
      removeAtticCeiling(scene);
      setRoofShellHidden(scene, false);
      invalidate();
    };
    // layout.floors is read for the eaves height only, as in the roof effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, invalidate, threeModuleRef, sceneRef, atticCeiling, layout.roof, layout.width, layout.height, cutoutKey, layout.floors.length, storeyHeightsKey]);

  // 2D top-down view. The backing store is sized to the container's
  // clientWidth/clientHeight × devicePixelRatio (via a ResizeObserver) so the
  // aspect ratio matches the on-screen element (circles stay circular) and the
  // render is crisp on retina; a resize re-paints. The floor-plan repaint
  // handler lets an async image decode trigger a full repaint in the correct
  // layer order.
  // The latest plan paint, for the occluder observer below.
  const paint2DRef = useRef<(() => void) | null>(null);
  // The wall tool's draft follows the pointer: a repaint, with no teardown of
  // the paint effect's observers per move (#564).
  const wallAnchor = view.drawWallMode ? wallDraft : null;
  const wallTip = view.drawWallMode ? wallSnapResult : null;
  const selectedWallId = selectedWall?.kind === 'interior' ? selectedWall.id : null;
  const selectedWallSide = selectedWall?.kind === 'interior' ? selectedWall.side : undefined;
  // The traced plan's calibration points (#726), kept on every repaint.
  const calibration = usePlanCalibration();
  const calibrationPoints = calibration?.points;
  const calibrating = calibration !== null;
  const calibrationRect = marksCorners(calibration?.phase);
  // The plan fit's key while corners are marked (#726): the storey and the image size, never the points.
  const cornersFit = cornersFitOf(calibration);
  const cornersFloor = cornersFit?.floorIndex;
  const cornersImageWidth = cornersFit?.imageWidth;
  const cornersImageHeight = cornersFit?.imageHeight;
  // The plan's lengths and areas follow the unit picked in View options (#725).
  const lengthUnit = useLengthUnit();
  const planEditRef = useRef<Pick<Render2DOptions, 'selectedWallId' | 'selectedWallSide' | 'selectedZoneId' | 'roomsToName' | 'wallPreview' | 'stampGhost' | 'calibrationPoints' | 'calibrationRect' | 'floorPlanUnclipped' | 'measurePreview' | 'selectedDimensionId'>>({});
  planEditRef.current = {
    // The measure tool's points and the pointer's snapped tip (#921).
    measurePreview: view.measurementMode
      ? { points: measurementPoints, tip: measureTip?.point ?? null, snapped: measureTip !== null && measureTip.kind !== 'none' }
      : null,
    selectedDimensionId,
    calibrationPoints,
    calibrationRect,
    floorPlanUnclipped: calibrating,
    selectedWallId,
    selectedWallSide,
    selectedZoneId,
    roomsToName,
    stampGhost,
    wallPreview: view.drawWallMode && !stampArmed
      ? { anchor: wallAnchor, tip: wallTip?.point ?? null, snapped: wallTip !== null && wallTip.kind !== 'none' }
      : null,
  };
  useEffect(() => {
    // Once a frame, however many moves arrive in it.
    const frame = requestAnimationFrame(() => paint2DRef.current?.());
    return () => cancelAnimationFrame(frame);
  }, [view.drawWallMode, wallAnchor, wallTip, selectedWallId, selectedWallSide, selectedZoneId, roomsToName, stampGhost, stampArmed, calibrationPoints, calibrationRect, calibrating, view.measurementMode, measurementPoints, measureTip, selectedDimensionId]);
  useEffect(() => {
    invalidate();
    if (!view.view2D) return undefined;
    const canvas = canvas2DRef.current;
    if (!canvas) return undefined;

    const keepOut = withCoverPosts(floorKeepOut(entranceBuilding, activeFloorIndex), layout, activeFloorIndex);
    const viewFit = planViewFit(layout, activeFloor);
    const { offPlan } = viewFit;
    // Marking the house's corners (#726), the whole calibrated image fits.
    const corners = cornersFloor !== undefined && cornersImageWidth !== undefined && cornersImageHeight !== undefined
      ? { floorIndex: cornersFloor, imageWidth: cornersImageWidth, imageHeight: cornersImageHeight }
      : null;
    const fitBounds = calibrationFitBounds(viewFit.bounds, corners, activeFloorIndex, storeyPlan(layout, activeFloorIndex).floorPlanTransform);
    const paint = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      const backingWidth = Math.round(width * dpr);
      const backingHeight = Math.round(height * dpr);
      // Only resize the backing store when it actually changes — assigning
      // canvas.width/height clears the canvas even when the value is unchanged.
      if (canvas.width !== backingWidth) canvas.width = backingWidth;
      if (canvas.height !== backingHeight) canvas.height = backingHeight;

      const { insets, padding, hudRects } = planFit(canvas, boundsSize(fitBounds));
      const overlays = planOverlays();
      render2DTopDown({
        canvas,
        layout,
        swingWarnings: true,
        editorPlan: true,
        overlayDrawers: overlays,
        planChecks: getPlanChecks(),
        floor: activeFloor,
        selectedItemId,
        extraSelectedIds,
        showMeasurements: view.showMeasurements,
        showWiFiSignals: view.showWiFiSignals,
        showHeatmap: view.showHeatmap,
        showFloorBelow: view.showFloorBelow,
        sunHours: overlays?.planSunHours(layout, activeFloorIndex, view.showSunHours),
        showElectrical: view.showElectrical && electricalShown,
        ...planEditRef.current,
        hasCollision: (item) => hasCollisions(item, activeFloor.items, layout.width, layout.height, { keepOut, interiorWalls: activeFloor.interiorWalls, storeyHeight: storeyHeight(activeFloor) }),
        // The plan fits the room and the items outside it, in the part of
        // the canvas the HUD leaves free (#381); the pointer handlers read
        // the same bounds and insets (use-canvas-2d-interaction).
        fitBounds,
        offPlan,
        insets,
        padding,
        hudRects,
        // The plan's view zoom (#678), which the pointer handlers read too.
        zoom: planZoomOf(canvas),
        unit: lengthUnit,
        roomScores,
        deliveryRoute: deliveryOverlay(),
      });
    };

    const removeRepaintHandler = addFloorPlanRepaintHandler(paint);
    paint2DRef.current = paint;
    paint();

    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    // The view zoom (#678) repaints here, with every overlay above: once a frame.
    let zoomFrame: number | null = null;
    const stopZoom = onPlanZoom(canvas, () => {
      zoomFrame ??= requestAnimationFrame(() => {
        zoomFrame = null;
        paint();
      });
    });

    // The ResizeObserver watches the content box, which doesn't change when
    // only devicePixelRatio does (window dragged between 1× and 2× monitors),
    // leaving a stale backing store (#226). A matchMedia query on the current
    // ratio fires exactly when the ratio leaves it; each fire repaints and
    // re-arms a fresh query for the new ratio.
    let dprQuery: MediaQueryList | null = null;
    const onDprChange = () => {
      paint();
      armDprListener();
    };
    const armDprListener = () => {
      dprQuery?.removeEventListener('change', onDprChange);
      dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      dprQuery.addEventListener('change', onDprChange);
    };
    armDprListener();

    return () => {
      dprQuery?.removeEventListener('change', onDprChange);
      observer.disconnect();
      stopZoom();
      if (zoomFrame !== null) cancelAnimationFrame(zoomFrame);
      removeRepaintHandler();
      if (paint2DRef.current === paint) paint2DRef.current = null;
    };
  }, [invalidate, canvas2DRef, view.view2D, view.showMeasurements, view.showWiFiSignals, view.showHeatmap, view.showFloorBelow, view.showSunHours, view.showElectrical, electricalShown, layout, activeFloor, activeFloorIndex, entranceBuilding, selectedItemId, extraSelectedIds, lengthUnit, roomScores, cornersFloor, cornersImageWidth, cornersImageHeight]);

  // The dock folding, the tray opening or a panel mounting moves the plan's
  // free area: repaint. Keyed on the view alone, so a layout edit doesn't
  // tear the observers down and set them up again.
  useEffect(() => {
    if (!view.view2D) return undefined;
    return observeSceneOccluders(() => paint2DRef.current?.());
  }, [view.view2D]);

  // A language change rewrites the plan's own words ("Name this room",
  // "open below", the room scores): repaint (#1040).
  useEffect(() => {
    if (!view.view2D) return undefined;
    return subscribeLanguage(() => paint2DRef.current?.());
  }, [view.view2D]);
}

export { measurementDistance } from '../three/measurement';
