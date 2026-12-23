'use client';

import { Suspense, lazy, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStore } from 'zustand';
import { EditorViewProvider } from './contexts/editor-view-context';
import { RoomEditorProvider } from './contexts/room-editor-context';
import { SelectionProvider } from './contexts/selection-context';
import { useCaptureHost } from './hooks/capture-host';
import { useGroundDrawKind } from './hooks/ground-draw';
import { lazyComponent, lazyPart, useLazyPartsWhenIdle } from './hooks/lazy-part';
import { usePlanCheckFraming } from './hooks/plan-checks';
import { useAchievements } from './hooks/use-achievements';
import { useSettleParkedHouses, useToolShown } from './hooks/use-app-mode';
import { useBackupReminder } from './hooks/use-backup-reminder';
import { useBlobSweep } from './hooks/use-blob-sweep';
import { useCameraPad } from './hooks/use-camera-presets';
import { useCanvas2DInteraction } from './hooks/use-canvas-2d-interaction';
import { useDeviceViewChoices } from './hooks/use-device-view-choices';
import { useEditorCamera } from './hooks/use-editor-camera';
import { dropCatalogItem, hoveredItem, useRoomEditorValue, walkHudFor } from './hooks/use-editor-chrome';
import { useEditorGhost } from './hooks/use-editor-ghost';
import { useEditorHistory } from './hooks/use-editor-history';
import { useEditorKeys } from './hooks/use-editor-keys';
import { useEditorMeasure } from './hooks/use-editor-measure';
import { useEditorPhoto } from './hooks/use-editor-photo';
import { useEditorScene } from './hooks/use-editor-scene';
import { useEditorViewSession } from './hooks/use-editor-view-session';
import { useEvent } from './hooks/use-event';
import { useFloorKeepOut, useFrontGap } from './hooks/use-floor-keep-out';
import { useHouseFileOpening } from './hooks/use-house-file-opening';
import { useHouseLoading } from './hooks/use-house-loading';
import { useImportExport } from './hooks/use-import-export';
import { useItemCommands } from './hooks/use-item-commands';
import { useItemDrag } from './hooks/use-item-drag';
import { useLayoutState } from './hooks/use-layout-state';
import { usePhotoModeActive } from './hooks/use-photo-mode';
import { usePlacementFlow } from './hooks/use-placement-flow';
import { usePlanZones } from './hooks/use-plan-zones';
import { QuickJobStarter } from './hooks/use-quick-job';
import { useRecentColors } from './hooks/use-recent-colors';
import { useSceneClock } from './hooks/use-scene-clock';
import { measurementDistance } from './hooks/use-scene-effects';
import { useSceneLife } from './hooks/use-scene-life';
import { useSelectionActions } from './hooks/use-selection-actions';
import { useSidebarState } from './hooks/use-sidebar-state';
import { useStableHandlers } from './hooks/use-stable-handlers';
import { useAskToKeepStorage } from './hooks/use-storage-persist';
import { useStoreyCollisions } from './hooks/use-storey-collisions';
import { useLanguage } from './hooks/use-t';
import { useTourSession } from './hooks/use-tour-session';
import { useWallDraft } from './hooks/use-wall-draft';
import { paintWallGhosts, useWallMove } from './hooks/use-wall-move';
import { notifyRefused } from './lib/editor-notices';
import { runsRoundLot } from './lib/item-run';
import { groundHeightAt } from './lib/site';
import { floorElevation, storeyHeight } from './lib/storeys';
import { createWalkerCards } from './lib/walker-card';
import { AchievementToast } from './panels/achievement-toast';
import { Announcer } from './panels/announcer';
import { BottomHud } from './panels/bottom-hud';
import { CameraPad } from './panels/camera-pad';
import { LazyCareerOffers, LazyCareerReveal, LazyCareerSceneCards, useCareerChunks } from './panels/career-lazy';
import { ChallengeChip } from './panels/challenge-chip';
import { ConfirmDialogHost } from './panels/confirm-dialog';
import { CozyPromptChip } from './panels/cozy-prompt-chip';
import { DevDiagnostics } from './panels/dev-diagnostics';
import { FileDropOverlay } from './panels/file-drop-overlay';
import { FirstRunCards } from './panels/first-run-cards';
import { GroundDrawChip } from './panels/ground-draw-chip';
import { HeaderStatsBar } from './panels/header-stats-bar';
import { HouseSummaryHost } from './panels/house-summary';
import { LotBadge } from './panels/lot-badge';
import { PlacementHint } from './panels/placement-hint';
import { PlanCalibrationChip } from './panels/plan-calibration-chip';
import { PlanNotesLayer } from './panels/plan-notes-layer';
import { SelectionPopover } from './panels/selection-popover';
import { ShortcutsOverlayHost } from './panels/shortcuts-overlay';
import { SidebarDrawer } from './panels/sidebar-drawer';
import { StatusToastHost } from './panels/status-toast';
import { TopRightPills } from './panels/top-right-pills';
import { TouchModeToggle } from './panels/touch-mode-toggle';
import { TourBanner } from './panels/tour-banner';
import { Viewport } from './panels/viewport';
import { isReturningVisit } from './panels/welcome-banner';
import { ZoneNameChip } from './panels/zone-name-chip';
import { SceneEffects, type SceneEffectsProps } from './scene-effects';
import type { HoverInfo } from './hooks/use-three-scene';

// G4 album (#912): the shutter and its album load as photo mode opens.
const PhotoBar = lazy(() => import('./panels/photo-bar').then((module) => ({ default: module.PhotoBar })));
// #906: loaded on the first tap on a walker.
const WalkerCard = lazy(() => import('./panels/walker-card').then((module) => ({ default: module.WalkerCard })));
// The pipette's presses (#1116): its own chunk, mounted once the first frame is up.
const EyedropperLayer = lazyComponent(
  lazyPart(() => import('./eyedropper-layer')),
  (module) => module.EyedropperLayer
);

export function RoomOrganizer(): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvas2DRef = useRef<HTMLCanvasElement>(null);

  const { layout, activeFloor, activeFloorIndex, actions } = useLayoutState();
  const activeFloorY = floorElevation(layout.floors, activeFloorIndex);
  const activeStoreyHeight = storeyHeight(activeFloor);
  const { recent: recentColors, pushColor } = useRecentColors();
  // View and game state live in a per-editor store (#3), read but for the time of day (#148).
  const { viewStore, setView, toggle, view, walkthroughActive, exploring, designing, playCue } = useEditorViewSession();
  // The garden-surface tool (#924) owns the plan's presses while it is on.
  const groundDrawing = useGroundDrawKind() !== null;

  // A barn or pocket door dropped where its track has no room (#1034): one reason, one cue.
  const refuseOpeningPlace = useCallback((message: string) => void notifyRefused(message, playCue), [playCue]);
  const {
    selectedItemId,
    setSelectedItemId,
    extraSelectedIds,
    setExtraSelectedIds,
    selectedWall,
    setSelectedWall,
    selectedItem,
    allSelectedIds,
    selectOnly,
    handleSelect,
    handleInteriorWallSelect,
    clearItemSelection,
    deselectAll,
    selectFromKeyboard,
    selectionIsGroup,
    selectionHasGroups,
    groupSelection,
    ungroupSelection,
    saveSelectionAsSet,
    selectionValue,
  } = useSelectionActions({ activeFloor, activeFloorIndex, actions, playCue });
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const { sidebarCollapsed, setSidebarCollapsed, collapseSidebar } = useSidebarState();
  // Set once the history exists, below.
  const commitWallStepRef = useRef<() => void>(() => {});
  const draft = useWallDraft({
    layout,
    activeFloor,
    activeFloorIndex,
    drawWallMode: view.drawWallMode,
    drawZoneMode: view.drawZoneMode,
    measurementMode: view.measurementMode,
    actions,
    playCue,
    setSelectedWall,
    commitStepRef: commitWallStepRef,
  });

  const keepOut = useFloorKeepOut(layout, activeFloorIndex);
  const { collidingIds, knownCollisions } = useStoreyCollisions(layout, activeFloor, activeFloorIndex, activeStoreyHeight, keepOut);
  const {
    unlocked: unlockedAchievements,
    pending: pendingAchievements,
    dismiss: dismissAchievements,
  } = useAchievements(layout, knownCollisions);
  // Ask the browser to keep the houses after the first real edit (#928).
  useAskToKeepStorage(layout);
  // Images and models nothing names any more go, in time (#1269).
  useBlobSweep(layout);

  // Pinned dimensions are a planning tool: game mode leaves them out (#1028).
  const pinShown = useToolShown('pinnedDimensions');
  // Each mode keeps its own house (#1036): a parked copy goes once the save holds it.
  useSettleParkedHouses();
  // The distance tool, on the 3D floor and on the plan (#921). Undo for an
  // unpin's notice; set once the history exists, below.
  const undoRef = useRef<() => void>(() => {});
  const lengthUnit = useStore(viewStore, (state) => state.lengthUnit);
  const { measure, measurePick, handleEmptyClick } = useEditorMeasure({
    layout,
    activeFloor,
    activeFloorIndex,
    measurementMode: view.measurementMode,
    actions,
    playCue,
    view2D: view.view2D,
    exploring,
    lengthUnit,
    undoRef,
    handleWallClick: draft.handleWallClick,
  });
  const measurementPoints = measure.points;
  const { clear: clearMeasurement, selectedPinId: measuredPinId, selectPin: selectMeasuredPin } = measure;

  // The render quality (#760) and the haptics switch (#687), per device.
  useDeviceViewChoices(setView);

  // The zone picked on the plan (#628), the rooms to name (#719) and their scores (#905).
  const { setSelectedZoneId, planZoneId, planRoomsToName, planRoomScores } = usePlanZones({
    layout,
    activeFloorIndex,
    drawZoneMode: view.drawZoneMode,
    view2D: view.view2D,
    exploring,
    collidingIds,
  });

  // A whole-layout replacement (import, share/local hydration, adopting
  // another tab's save) invalidates every piece of transient selection state,
  // not just the item ids (#224).
  const clearTransientSelection = useCallback(() => {
    selectOnly(null);
    setSelectedWall(null);
    clearMeasurement();
  }, [selectOnly, setSelectedWall, clearMeasurement]);

  // The recess's span of the front wall on this storey; openings settle on its piers (#394).
  const frontGap = useFrontGap(layout, activeFloorIndex);

  const {
    sceneBoxRef,
    invalidateBoxRef,
    handleDragStart,
    handleDrag,
    handleDragEnd,
    handleDragCancel,
    isDragActive,
  } = useItemDrag({
    activeFloor,
    activeFloorIndex,
    roomWidth: layout.width,
    roomDepth: layout.height,
    keepOut,
    frontGap,
    cutout: layout.cutout,
    terrain: layout.terrain,
    actions,
    allSelectedIds,
    onRefused: refuseOpeningPlace,
  });

  const history = useEditorHistory(layout, actions);
  // The stable callbacks, so the wrappers below don't change identity every
  // time canUndo/canRedo flips.
  const { commitNow: commitHistoryNow, clear: clearHistory } = history;

  commitWallStepRef.current = commitHistoryNow;
  undoRef.current = history.undo;

  const commands = useItemCommands({
    layout,
    activeFloor,
    activeFloorIndex,
    frontGap,
    actions,
    commitHistoryNow,
    undoHistory: history.undo,
    playCue,
    exploring,
    selection: { allSelectedIds, selectOnly, setSelectedItemId, setExtraSelectedIds, setSelectedWall },
  });

  const { saveStatus, remoteLayout, clearRemoteLayout, adoptRemoteLayout, tourHouse, keepTourCopy, leaveTour, flushSave } = useHouseLoading({
    layout,
    actions,
    commitHistoryNow,
    clearHistory,
    clearTransientSelection,
  });

  // The shared-link tour (#722) and What's new after an update (#931).
  const { tourPhase, touring, togglePlan: tourTogglePlan, keepCopy: keepTourCopyWithCue, walk: tourWalk } = useTourSession({
    viewStore,
    keepTourCopy,
    playCue,
    selectOnly,
    setSelectedWall,
    isReturningVisit,
  });
  // Text this component builds (the file-drop refusal) follows the language.
  useLanguage();

  // The walker card (#906): a tap on a walker opens it, the walkers fill it in.
  const [walkerCards] = useState(createWalkerCards);
  const walkerCardOpen = useSyncExternalStore(walkerCards.subscribe, () => walkerCards.selected() !== null, () => false);

  const placement = usePlacementFlow({
    layout,
    activeFloor,
    activeFloorY,
    actions,
    view,
    allSelectedIds,
    frontGap,
    history,
    commitHistoryNow,
    chimePlacement: commands.chimePlacement,
    refuseOverBudget: commands.refuseOverBudget,
    refuseOpening: refuseOpeningPlace,
    exploring,
    selectedItemId,
    selectOnly,
    setSelectedItemId,
    setExtraSelectedIds,
    setSidebarCollapsed,
    handleDragStart,
    handleDrag,
  });

  // Moving a selected wall, in both views (#718). The 3D ghosts are wired below,
  // once the scene exists.
  const { interiorSelectedWallId, ghostsRef: wallGhostsRef, grabWall, wallMovePreview, isHoldingWall, cancelWallHold } = useWallMove({
    enabled: !exploring && !walkthroughActive && !placement.ghost && !groundDrawing && !view.drawWallMode && !view.drawZoneMode && !view.measurementMode,
    pressDrags: designing,
    layout,
    activeFloor,
    activeFloorIndex,
    selectedWall,
    actions,
    commitStepRef: commitWallStepRef,
    playCue,
    onRefused: commands.refuseZone,
  });

  // 2D plan select/drag (#219). Reuses use-item-drag's session, so the commit
  // semantics (single dispatch, lock-on-release, wall settling, isDragActive
  // keyboard gate) are identical to a 3D drag.
  const { clientToWorld2D, repaintPlan } = useCanvas2DInteraction({
    enabled: view.view2D,
    exploring,
    canvasRef: canvas2DRef,
    layout,
    activeFloor,
    view,
    selectedItemId,
    extraSelectedIds,
    allSelectedIds,
    onItemSelect: handleSelect,
    onDeselect: deselectAll,
    snapPosition: placement.snapPosition,
    onItemDragStart: placement.startItemDrag,
    onItemDrag: placement.guardedDrag,
    onItemDragEnd: handleDragEnd,
    onItemDragCancel: handleDragCancel,
    onLockedDrag: commands.handleLockedDrag,
    onZoneRefused: commands.refuseZone,
    onGroundAdded: commands.chimePlacement,
    onWallPoint: handleEmptyClick,
    onWallPointerMove: draft.handleFloorPointerMove,
    onWallPointerLeave: draft.handleFloorPointerLeave,
    onWallPress: draft.roomStamp.press,
    onWallPressCancel: draft.roomStamp.cancelPress,
    onInteriorWallSelect: handleInteriorWallSelect,
    selectedWallId: interiorSelectedWallId,
    onWallGrab: grabWall,
    wallMovePreview,
    selectedZoneId: planZoneId,
    onZoneSelect: setSelectedZoneId,
    roomsToName: planRoomsToName,
    roomScores: planRoomScores,
    onMeasurePoint: measure.placePoint,
    onMeasureTapUndo: measure.takeBackPoint,
    onMeasureHover: measure.setTip,
    onPinSelect: measure.selectPin,
    measureInProgress: measurementPoints.length === 1,
  });

  const orbitGroundAt = useCallback(
    (z: number) => groundHeightAt(layout.terrain, z, layout.height / 2),
    [layout.terrain, layout.height]
  );
  // L2 photo (#626): the canvas only orbits while the HUD is hidden.
  const photoActive = usePhotoModeActive();
  // #928: suggest a backup now and then; not in EXPLORE, photo mode or over the drawer.
  useBackupReminder(layout, exploring || photoActive || !sidebarCollapsed);
  const { isReady, shadersWarming, error, invalidate, requestShadowUpdate, addDecorativeStep, addFrameJob, holdFrames, refitCanvas, threeModuleRef, sceneRef, rendererRef, cameraRef, controlsRef, worldPositionFromClient } =
    useEditorScene({
      canvasRef,
      walkthroughActive,
      orbitOnly: photoActive,
      exploring,
      groundAt: orbitGroundAt,
      renderQuality: view.renderQuality,
      // The distance tool measures across furniture, so its clicks go to the floor (#341).
      floorPickOnly: view.drawWallMode || view.measurementMode,
      onItemSelect: handleSelect,
      selectedIds: allSelectedIds,
      onItemDragStart: placement.startItemDrag,
      onItemDrag: placement.guardedDrag,
      onItemDragEnd: handleDragEnd,
      onItemDragCancel: handleDragCancel,
      canTwistItem: commands.canTwistItem,
      history,
      rotateItemBy: commands.rotateItemByHandler,
      onItemHover: setHover,
      onEmptyClick: handleEmptyClick,
      walkerCards,
      activeFloor,
      setSelectedWall,
      onWallGrab: grabWall,
      onFloorGrab: draft.roomStamp.grabFloor,
      drawWallMode: view.drawWallMode,
      onFloorPointerMove: draft.handleFloorPointerMove,
      onFloorPointerLeave: draft.handleFloorPointerLeave,
      snapPosition: placement.snapPosition,
      getDragPlaneY: placement.getDragPlaneY,
    });

  wallGhostsRef.current = (preview) => paintWallGhosts(preview, { threeModuleRef, sceneRef, invalidate, floorY: activeFloorY, floor: activeFloor });

  sceneBoxRef.current = sceneRef;
  invalidateBoxRef.current = invalidate;

  // Placement ghost (#463 d): a clicked catalogue tile follows the pointer
  // until a click or tap places it.
  // Another tool (walls, distance, zones, the walkthrough) owns the clicks:
  // the ghost is put down rather than taking them.
  // A mode switch (Design, Furnish, Explore) puts the ghost down too.
  const gameMode = useStore(viewStore, (state) => state.gameMode);
  const placementGhost = useEditorGhost({
    ghost: placement.ghost,
    endGhost: placement.endGhost,
    enabled: !walkthroughActive && !groundDrawing && !view.drawWallMode && !view.measurementMode && !view.drawZoneMode,
    sceneReady: isReady,
    view2D: view.view2D,
    canvasRef,
    canvas2DRef,
    worldPositionFromClient,
    clientToWorld2D,
    snapCatalogPlacement: placement.snapCatalogPlacement,
    threeModuleRef,
    sceneRef,
    invalidate,
    layout,
    activeFloor,
    activeFloorIndex,
    activeFloorY,
    activeStoreyHeight,
    keepOut,
    placeDiscrete: placement.placeDiscrete,
    placeRunDiscrete: placement.placeRunDiscrete,
    selectOnly,
    selectRun: placement.selectRun,
    playCue,
    gameMode,
  });


  const { walk, exitWalkthrough, peopleModelStage } = useSceneLife({
    viewStore,
    view,
    walkthroughActive,
    layout,
    activeFloorIndex,
    onFloorChange: actions.setActiveFloorIndex,
    canvasRef,
    scene: { isReady, invalidate, requestShadowUpdate, addDecorativeStep, threeModuleRef, sceneRef, cameraRef, controlsRef, rendererRef },
    walkerCards,
  });

  // The career's chunks (#1036): game mode only, after the first frame.
  const careerShown = useCareerChunks(isReady && !shadersWarming);
  // The drawer's and popover's later pieces (hooks/lazy-part): fetched when idle after the first frame.
  const firstFrameDrawn = useLazyPartsWhenIdle(isReady && !shadersWarming);
  // The move-in reveal (#1030): as EXPLORE starts, no selection, hover, armed wall or placement left behind.
  const onRevealEnter = useEvent(() => {
    deselectAll();
    setSelectedWall(null);
    setHover(null);
    placement.endGhost();
  });
  // Runtime checks only: a build made for them has hooks for fixture data (#1029, #1030).
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_CAREER_FIXTURES !== '1') return;
    void import('./hooks/career-fixtures').then((module) => module.installCareerFixtures());
  }, []);

  // Called from a child so that a time-of-day tick or a search keystroke,
  // which the scene effects read, re-renders that child alone (#148).
  const sceneEffectsProps: SceneEffectsProps = {
    isReady,
    peopleModelStage,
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
    selectedItemId,
    extraSelectedIds,
    selectedWall,
    selectedZoneId: planZoneId,
    roomsToName: planRoomsToName,
    roomScores: planRoomScores,
    wallDraft: draft.wallDraft,
    stampGhost: draft.stampGhost,
    stampArmed: draft.roomStamp.armed,
    wallSnapResult: draft.wallSnapResult,
    measurementPoints,
    measureTip: view.view2D ? measure.tip : null,
    selectedDimensionId: measure.selectedPinId,
    walkIndoors: walkthroughActive && !walk.outside,
    walkNearStairs: walk.nearStairs,
    walkLampStorey: walk.lampStorey,
  };

  const { applyPreset, fitToRoom, focusOnItem } = useEditorCamera({
    layout,
    activeFloor,
    activeFloorIndex,
    activeFloorY,
    activeStoreyHeight,
    view,
    walkthroughActive,
    isReady,
    invalidate,
    groundAt: orbitGroundAt,
    cameraRef,
    controlsRef,
    canvasRef,
    addFrameJob,
  });
  usePlanCheckFraming({ focusOnItem, canvas2DRef, view2D: view.view2D, width: layout.width, depth: layout.height });

  const { handleScreenshot, handleExportGlb, handleShareLink, handleImport } = useImportExport({
    layout,
    activeFloorName: activeFloor.name,
    actions,
    commitHistoryNow,
    view2D: view.view2D,
    canvasRef,
    canvas2DRef,
    rendererRef,
    sceneRef,
    cameraRef,
    onImported: clearTransientSelection,
  });

  // L2 photo (#626): HUD-less capture of the 3D view.
  const photo = useEditorPhoto({
    available: isReady && !view.view2D,
    houseName: layout.name,
    houseId: layout.id,
    viewStore,
    rendererRef,
    sceneRef,
    cameraRef,
    invalidate,
    walking: walkthroughActive,
    onEnter: () => {
      deselectAll();
      setHover(null);
    },
    applyPreset,
  });

  useCaptureHost({ rendererRef, sceneRef, cameraRef, controlsRef, threeModuleRef, invalidate, requestShadowUpdate, holdFrames, refitCanvas, viewStore, layout, activeFloorIndex, walking: walkthroughActive });

  // The auto cycle, and `[` / `]` and the touch walk HUD's clock (#688).
  const advanceTime = useSceneClock(viewStore);

  // Achievement unlocks ping the success chime.
  useEffect(() => {
    if (pendingAchievements.length > 0) playCue('success');
  }, [pendingAchievements, playCue]);

  // The keys (#929 lines, PgUp / PgDn) and the update prompt (#933), which
  // never comes over a drag, EXPLORE, photo mode, the walk, a held ghost, a
  // wall draft under way, or zone or ground drawing.
  const { shortcutHandlers, changeFloor } = useEditorKeys({
    items: activeFloor.items,
    selectedWall,
    walkthroughActive,
    exploring,
    floorCount: layout.floors.length,
    activeFloorIndex,
    setActiveFloorIndex: actions.setActiveFloorIndex,
    isDragActive,
    isHoldingWall,
    calm: !exploring && !photoActive && !walkthroughActive && !placement.ghost && draft.wallDraft === null && !view.drawZoneMode && !groundDrawing,
    flushSave,
    playCue,
    keepOut,
    allSelectedIds,
    nudgeItem: commands.nudgeItem,
    rotateItem: commands.rotateItemHandler,
    rotateItemBy: commands.rotateItemByHandler,
    toggleLock: commands.toggleLock,
    removeItemOrSelection: commands.removeItemOrSelection,
    removeItem: commands.removeItem,
    duplicateSelected: commands.duplicateSelected,
    copySelectionToClipboard: commands.copySelectionToClipboard,
    pasteFromClipboard: commands.pasteFromClipboard,
    refuseLockedItem: commands.refuseLockedItem,
    removeInteriorWall: commands.removeInteriorWall,
    toggleExteriorWall: commands.toggleExteriorWall,
    toggle,
    undo: history.undo,
    redo: history.redo,
    selectedItem,
    focusOnItem,
    advanceTime,
    setSidebarCollapsed,
    cancelWallHold,
    repaintPlan,
    escapeDraft: draft.escapeDraft,
    drawWallMode: view.drawWallMode,
    measurementMode: view.measurementMode,
    drawZoneMode: view.drawZoneMode,
    measuredPinId,
    selectMeasuredPin,
    clearItemSelection,
    setSelectedWall,
    placingId: placement.placingId,
    confirmPlacement: placement.confirmPlacement,
    cancelPlacement: placement.cancelPlacement,
    ghost: placement.ghost,
    placementGhost,
  });

  // Stable identities for the memoised drawer and HUD (#3): these handlers
  // close over the layout, so they change on every edit.
  const stable = useStableHandlers({
    // What Escape does to the popover on the scene, for Escape in the drawer (#632).
    dismissItemPopover: () => (shortcutHandlers.cancelPlacement ?? shortcutHandlers.deselect)(),
    applyPreset,
    fitToRoom,
    screenshot: handleScreenshot,
    importFile: handleImport,
    exportGlb: handleExportGlb,
    shareLink: handleShareLink,
    placeFromCatalog: placement.placeFromCatalog,
    removeItem: commands.removeItem,
    duplicateItem: commands.duplicateSelected,
  });
  // A house file dropped on the page, or one the installed app opens, opens like Import (#934).
  const { dragging: fileDragging, blockedReason: fileDropBlocked } = useHouseFileOpening({ touring, exploring, photoActive, openHouse: stable.importFile, playCue });
  const { orbitByPad, zoomByPad } = useCameraPad({ threeModuleRef, cameraRef, controlsRef, invalidate });

  const roomEditorValue = useRoomEditorValue({
    layout,
    activeFloor,
    activeFloorIndex,
    actions,
    collidingIds,
    recentColors,
    pushColor,
    playCue,
    history,
    isReady,
    error,
  });

  return (
    <EditorViewProvider store={viewStore}>
    <SceneEffects {...sceneEffectsProps} />
    {firstFrameDrawn && <EyedropperLayer canvasRef={canvasRef} canvas2DRef={canvas2DRef} threeModuleRef={threeModuleRef} sceneRef={sceneRef} cameraRef={cameraRef} clientToWorld2D={clientToWorld2D} sidebarCollapsed={sidebarCollapsed} />}
    <RoomEditorProvider value={roomEditorValue}>
    <SelectionProvider value={selectionValue}>
    <div
      className="pc-world"
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'hidden',
      }}
    >
      <Announcer />
      <Viewport
        isReady={isReady}
        shadersWarming={shadersWarming}
        error={error}
        view2D={view.view2D}
        layout={layout}
        activeFloor={activeFloor}
        selectedItem={selectedItem}
        selectionCount={allSelectedIds.size}
        onCopySelection={commands.copySelectionToClipboard}
        selectionGrouped={selectionIsGroup}
        // Grouping edits the house: not while exploring (#699).
        onGroupSelection={exploring || selectionIsGroup ? undefined : groupSelection}
        onUngroupSelection={!exploring && selectionHasGroups ? ungroupSelection : undefined}
        onSaveSelectionAsSet={saveSelectionAsSet}
        showMeasurements={view.showMeasurements}
        showMinimap={view.showMinimap}
        walkHud={walkHudFor(walkthroughActive, {
          walk,
          floorName: activeFloor.name,
          floorCount: layout.floors.length,
          activeFloorIndex,
          onExit: exitWalkthrough,
          onChangeFloor: changeFloor,
          onAdvanceTime: advanceTime,
        })}
        measurementDistance={measurementDistance(measurementPoints)}
        {...(view.measurementMode ? { measurementPointsPlaced: measurementPoints.length } : {})}
        // Pinning edits the house: not while exploring; and only on the plan, where pins show (#921).
        {...(view.measurementMode && !exploring && view.view2D && pinShown ? { onPinMeasurement: measure.pin } : {})}
        measurePin={measurePick}
        wallDrawStatus={draft.wallDrawStatus}
        onWallLength={draft.handleWallLength}
        onWallLengthField={draft.setWallLengthOpen}
        canvasRef={canvasRef}
        canvas2DRef={canvas2DRef}
        hover={hoveredItem(hover, activeFloor)}
        onCatalogDrop={(clientX, clientY, key) =>
          dropCatalogItem(clientX, clientY, key, { exploring, view2D: view.view2D, clientToWorld2D, worldPositionFromClient, placeDiscrete: placement.placeDiscrete, selectOnly })
        }
        // Keyboard selection on the scene (#650): as a click on the item would.
        onKeyboardSelect={selectFromKeyboard}
        placing={placement.placingId !== null || placement.ghost !== null}
      />

      <DevDiagnostics isReady={isReady} rendererRef={rendererRef} sceneRef={sceneRef} />

      {/* A tour shows the name, the floors and the camera, and nothing that edits (#722). */}
      {touring ? (
        !error && (
          <TourBanner
            name={tourHouse?.name ?? null}
            walking={walkthroughActive}
            plan={view.view2D}
            onTogglePlan={tourTogglePlan}
            onWalk={tourWalk}
            onKeepCopy={keepTourCopyWithCue}
            onBuildOwn={leaveTour}
          />
        )
      ) : (
        <LotBadge
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed((current) => !current)}
        />
      )}

      {/* Top-center: live stats */}
      {!touring && (
        <HeaderStatsBar
          saveStatus={saveStatus}
          remoteChange={remoteLayout !== null}
          onAdoptRemote={adoptRemoteLayout}
          onDismissRemote={clearRemoteLayout}
          onShare={stable.shareLink}
        />
      )}

      {/* Top-right: floor pill + wall display */}
      <TopRightPills />

      {/* Selection popover lives on the right edge */}
      <SelectionPopover
        keepOut={keepOut}
        onRotate={commands.rotateItemHandler}
        onToggleCameraBracket={commands.toggleCameraBracket}
        onDuplicate={commands.duplicateSelected}
        onRemove={commands.removeItem}
        onClose={clearItemSelection}
        onBack={stable.dismissItemPopover}
      />

      {touring ? (
        isReady && !error && !view.view2D && !walkthroughActive && (
          <div className="pointer-events-none" style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 25 }}>
            <CameraPad onOrbit={orbitByPad} onZoom={zoomByPad} onFit={stable.fitToRoom} controlsRef={controlsRef} />
          </div>
        )
      ) : (
      <BottomHud
        selectedWall={selectedWall}
        onSelectedWallChange={setSelectedWall}
        onOrbit={orbitByPad}
        onZoom={zoomByPad}
        onFit={stable.fitToRoom}
        controlsRef={controlsRef}
        placeCatalogItem={stable.placeFromCatalog}
        stampArmed={draft.roomStamp.armed}
        onArmStamp={draft.armStamp}
        onCancelStamp={draft.cancelStamp}
      />
      )}

      {/* L2 photo (#626): the shutter, the one HUD photo mode keeps. */}
      {photo.active && (
        <Suspense fallback={null}>
          <PhotoBar
            onTake={photo.take}
            onKeep={photo.keep}
            houseId={layout.id}
            houseName={layout.name}
            onDone={photo.leave}
            {...(photo.shoot ? { onShoot: photo.shoot } : {})}
            walking={walkthroughActive}
          />
        </Suspense>
      )}

      {/* The walker card (#906), beside the walker tapped */}
      {walkerCardOpen && (
        <Suspense fallback={null}>
          <WalkerCard cards={walkerCards} />
        </Suspense>
      )}

      {/* Touch mode toggle — visible on mobile only */}
      <TouchModeToggle controlsRef={controlsRef} isReady={isReady} onFit={fitToRoom} />

      {/* The welcome, Getting started (#721) and What's new (#931) */}
      <FirstRunCards
        tourPhase={tourPhase}
        ready={isReady && !error}
        exploring={exploring}
        photo={photoActive}
        placeCatalogItem={stable.placeFromCatalog}
        onShareLink={stable.shareLink}
        onSelectedWallChange={setSelectedWall}
      />

      {/* Keyboard-placement key hint (#168) */}
      <PlacementHint
        active={placement.placingId !== null}
        ghost={placement.ghost}
        onCancel={placementGhost.cancel}
        // #915: runs are laid on the ground floor only (use-item-placement).
        {...(placement.ghost && runsRoundLot(placement.ghost.type) && activeFloorY === 0 ? { onRunRoundLot: placementGhost.runRoundLot } : {})}
      />

      {/* Inline zone naming and export/share status (#374) */}
      <ZoneNameChip selectedZoneId={planZoneId} onZoneSelect={setSelectedZoneId} />
      {/* The garden-surface tool's chip (#924) */}
      <GroundDrawChip />
      <PlanNotesLayer canvas2DRef={canvas2DRef} clientToWorld2D={clientToWorld2D} />
      {/* The challenge checklist (#909): none in a shared-link tour; a kept copy is the player's own */}
      {!touring && <ChallengeChip />}
      <CozyPromptChip onFit={stable.fitToRoom} />
      {/* Game mode (#1036): a client's commission (#1022) with its Hand over, else the
          daily brief and the clients' offers (#1027); a house has a commission or a brief */}
      {/* The quick job (#1029): the start chooser starts game mode and the job together */}
      {!touring && <QuickJobStarter />}
      {/* The quick job's hints (#1029) and the move-in reveal with its driver (#1030), all loaded with the career */}
      {careerShown && !touring && (
        <Suspense fallback={null}>
          <LazyCareerSceneCards />
        </Suspense>
      )}
      {careerShown && (
        <Suspense fallback={null}>
          <LazyCareerReveal
            viewStore={viewStore}
            rendererRef={rendererRef}
            sceneRef={sceneRef}
            cameraRef={cameraRef}
            controlsRef={controlsRef}
            invalidate={invalidate}
            playCue={playCue}
            onEnter={onRevealEnter}
          />
        </Suspense>
      )}
      <PlanCalibrationChip />
      <StatusToastHost />
      {/* In-app confirm, instead of window.confirm (#649) */}
      <ConfirmDialogHost />
      {/* #1022: the three clients' offers, opened through openCommissionOffers() */}
      {careerShown && !touring && (
        <Suspense fallback={null}>
          <LazyCareerOffers />
        </Suspense>
      )}
      {/* #932: the `?` shortcut overlay, under a confirm */}
      <ShortcutsOverlayHost />
      <HouseSummaryHost />
      {fileDragging && <FileDropOverlay lockedReason={fileDropBlocked} />}

      {/* Achievement toast */}
      <AchievementToast
        drawerOpen={!sidebarCollapsed}
        pending={pendingAchievements}
        onDismiss={dismissAchievements}
      />

      {!touring && (
      <SidebarDrawer
        collapsed={sidebarCollapsed}
        onCollapse={collapseSidebar}
        dismissItemPopover={selectedItem ? stable.dismissItemPopover : null}
        unlockedAchievements={unlockedAchievements}
        onApplyPreset={stable.applyPreset}
        onFitToRoom={stable.fitToRoom}
        onScreenshot={stable.screenshot}
        onImport={stable.importFile}
        onExportGlb={stable.exportGlb}
        onShareLink={stable.shareLink}
        placeCatalogItem={stable.placeFromCatalog}
        removeItem={stable.removeItem}
        duplicateItem={stable.duplicateItem}
      />
      )}
    </div>
    </SelectionProvider>
    </RoomEditorProvider>
    </EditorViewProvider>
  );
}

export default RoomOrganizer;
