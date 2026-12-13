import { useCallback, useRef, type MutableRefObject } from 'react';
import { hasCollisions, type KeepOutRect } from '../lib/geometry';
import { gardenStandY, groundsFromSceneKey, groundsSceneKey, raisedGroundsKey, stackStandY, type LaidGround } from '../lib/grounds';
import { settleWallMountedItem, type WallGap } from '../lib/opening-snap';
import { doorTrackRefusal } from '../lib/opening-walls';
import { asDropped } from '../lib/person-seat';
import { isStackable, restElevation, restingChildren, restLevelIndex, snapSpot, surfaceAlongRay, surfaceLevels, surfaceUnder, withRest, type RestSpot, type StackDragHint, type StackRoom } from '../lib/stacking';
import { floorElevation, storeyHeight } from '../lib/storeys';
import { liftContactPatches } from '../three/contact-shadow';
import { setDragMarks } from '../three/outline-style';
import { isTvScreen } from '../three/tv-screens';
import { layoutStore } from './use-layout-store';
import type { LayoutActions } from './use-layout-state';
import type { FloorLayout, FootprintCutout, FurnitureItem, TerrainSpec } from '../lib/types';
import type * as ThreeNS from 'three';

export interface UseItemDragParams {
  activeFloor: FloorLayout;
  activeFloorIndex: number;
  roomWidth: number;
  roomDepth: number;
  /** The porch of a recessed entrance, out of bounds like the walls (#285). */
  keepOut: readonly KeepOutRect[];
  /** The recessed entrance's span of the front wall: openings settle on its piers (#394). */
  frontGap: WallGap | null;
  /** The corner cut out of the building (#727). */
  cutout?: FootprintCutout | undefined;
  /** A sloped site: garden items ride the ground as they are dragged (#665). */
  terrain?: TerrainSpec | undefined;
  actions: LayoutActions;
  allSelectedIds: ReadonlySet<string>;
  /** Say why a drop was refused (#1034: a barn or pocket door with no room for its track); the drag is undone. */
  onRefused?(message: string): void;
}

const NO_ITEMS: ReadonlySet<string> = new Set();

export interface DragCancelOptions {
  /** Move the fast-path groups back to the session's origins (#292). */
  restore?: boolean;
}

export interface UseItemDragResult {
  /**
   * useThreeScene is called after this hook (its options include the drag
   * callbacks below), so its scene ref and invalidate fn are late-bound
   * through these boxes for use in the fast-path helpers.
   */
  sceneBoxRef: MutableRefObject<MutableRefObject<ThreeNS.Scene | null> | null>;
  invalidateBoxRef: MutableRefObject<() => void>;
  handleDragStart(primaryId: string): void;
  handleDrag(id: string, x: number, z: number, hint?: StackDragHint): void;
  handleDragEnd(id: string): void;
  /**
   * Discard the session without committing anything. Either the canvas
   * handler's captured group was rebuilt away (#207 follow-up) — state is
   * authoritative, leave the scene alone — or the browser cancelled the
   * pointer (`restore`, #292): put every member's group back at its origin.
   */
  handleDragCancel(id: string, options?: DragCancelOptions): void;
  /** True between a drag session opening (past the threshold) and release. */
  isDragActive(): boolean;
}

/**
 * Drag fast-path. While a drag is in progress the Three.js groups are moved
 * directly and the single state dispatch is deferred to drag end —
 * dispatching per mousemove (the old behaviour) tore down and rebuilt every
 * furniture mesh on each pointer event. `origins` snapshots the selection's
 * starting positions for group drags; `latest` accumulates in-flight
 * positions and becomes one bulkSetPositions on release (which also gives
 * undo a single entry per gesture instead of one per mousemove).
 */
// True if any entry's latest position differs from its origin. A pure
// click-select (or any gesture with no net movement) leaves latest === origins,
// which must not commit state or lock the item.
function sessionMoved(
  origins: Map<string, { x: number; z: number }>,
  latest: Map<string, { x: number; z: number }>
): boolean {
  const EPS = 1e-4;
  for (const [id, origin] of origins) {
    const now = latest.get(id);
    if (!now) continue;
    if (Math.abs(now.x - origin.x) > EPS || Math.abs(now.z - origin.z) > EPS) {
      return true;
    }
  }
  return false;
}

/**
 * The viewport's width, read when a drag starts and on every move. The camera
 * is re-framed when it changes (a phone turned to landscape), while the drag
 * plane and grab offset are from before, so the item would land far from the
 * finger (#677). Only the width counts: a phone's URL bar changes the height.
 */
function viewportWidth(): number {
  return typeof window === 'undefined' ? 0 : window.innerWidth;
}

export function useItemDrag({
  activeFloor,
  activeFloorIndex,
  roomWidth,
  roomDepth,
  keepOut,
  frontGap,
  cutout,
  terrain,
  actions,
  allSelectedIds,
  onRefused,
}: UseItemDragParams): UseItemDragResult {
  const sceneBoxRef = useRef<MutableRefObject<ThreeNS.Scene | null> | null>(null);
  const invalidateBoxRef = useRef<() => void>(() => {});
  const activeStoreyHeight = storeyHeight(activeFloor);

  const dragSessionRef = useRef<{
    primaryId: string;
    origins: Map<string, { x: number; z: number }>;
    latest: Map<string, { x: number; z: number }>;
    viewportWidth: number;
    /** The viewport turned mid-drag: the release commits nothing (#677). */
    void: boolean;
    /**
     * Free stacking (#1115). `riders` stand on a dragged surface: their groups
     * move with it on the fast path and the reducer carries them on the drop,
     * so they are never committed here. `heights` is every moved group's Y
     * at the start, for a put-back. `stack` is set for a lone stackable item:
     * the surface under it now (null: the floor), committed with the drop.
     * `perched` is every moved group standing on a dragged surface, rider or
     * co-selected, with its height over that surface's group: kept as the
     * surface follows a slope or steps onto a deck.
     */
    riders: Map<string, { x: number; z: number }>;
    heights: Map<string, number>;
    perched: Map<string, { on: string; dy: number }>;
    floorY: number;
    stackable: boolean;
    keep: { on: string; level: number } | undefined;
    stack: RestSpot | null | undefined;
  } | null>(null);

  const findFurnitureGroup = useCallback(
    (itemId: string) =>
      sceneBoxRef.current?.current?.children.find(
        (obj) =>
          obj.userData.type === 'furniture' &&
          obj.userData.id === itemId &&
          obj.userData.floorIndex === activeFloorIndex
      ) ?? null,
    [activeFloorIndex]
  );

  // A garden item on a sloped site stands on the ground under it, and on a
  // deck on the deck, as the furniture effect will stand it (#665, #924): on
  // the fast path it follows the slope, steps up onto a deck and doesn't pop
  // at the drop. Only the ground floor's items ever do, so their floor is the
  // datum, y = 0. The decks are read from the store once, at the drag's
  // start (`raisedRef`): the drag never re-renders this hook.
  const raisedRef = useRef<readonly LaidGround[]>([]);
  const standGroup = useCallback(
    (group: ThreeNS.Object3D, itemId: string, at: { x: number; z: number }) => {
      if (activeFloorIndex !== 0) return;
      const raised = raisedRef.current;
      if (!terrain && raised.length === 0) return;
      const item = activeFloor.items.find((entry) => entry.id === itemId);
      if (!item) return;
      group.position.y = gardenStandY(item, 0, at, { width: roomWidth, height: roomDepth, cutout, terrain, grounds: raised }) ?? 0;
    },
    [terrain, activeFloorIndex, activeFloor.items, roomWidth, roomDepth, cutout]
  );
  /** Where a piece resting on a surface stands its stack: the ground under its parent, as the drop will stand it (#1142). */
  const stackBase = useCallback(
    (item: FurnitureItem, floorY: number) =>
      activeFloorIndex === 0
        ? (stackStandY(item, activeFloor.items, 0, { width: roomWidth, height: roomDepth, cutout, terrain, grounds: raisedRef.current }) ?? floorY)
        : floorY,
    [terrain, activeFloorIndex, activeFloor.items, roomWidth, roomDepth, cutout]
  );
  /** Move a group on the fast path. */
  const placeGroup = useCallback(
    (group: ThreeNS.Object3D, itemId: string, at: { x: number; z: number }) => {
      group.position.x = at.x;
      group.position.z = at.z;
      standGroup(group, itemId, at);
    },
    [standGroup]
  );

  /** Put a session's groups back where they started (a void, refused or cancelled drag), riders and heights too. */
  const restoreGroups = useCallback(
    (session: NonNullable<typeof dragSessionRef.current>) => {
      for (const [memberId, origin] of [...session.origins, ...session.riders]) {
        const group = findFurnitureGroup(memberId);
        if (!group) continue;
        placeGroup(group, memberId, origin);
        const y = session.heights.get(memberId);
        if (y !== undefined) group.position.y = y;
        if (memberId === session.primaryId) {
          dragCollisionTint(group, false);
          setDragMarks(group, null);
        }
      }
    },
    [findFurnitureGroup, placeGroup]
  );

  const setDragCollisionTint = dragCollisionTint;

  // The held items' floor patches go at the start of the gesture and stay gone
  // until the drop: once each way, never per move (#754). `moves` paints them
  // back where they were dropped.
  const setPatchesLifted = useCallback(
    (ids: ReadonlySet<string>, moves?: ReadonlyMap<string, { x: number; z: number }>) => {
      const scene = sceneBoxRef.current?.current;
      if (scene) liftContactPatches(scene, activeFloorIndex, ids, moves);
      invalidateBoxRef.current();
    },
    [activeFloorIndex]
  );

  /**
   * Once the viewport turns, the session is void: every member goes back to
   * its origin, on each move and on the release, since the front end keeps
   * moving the primary under the finger. The session stays open until the
   * release, so those moves are ignored rather than dispatched as
   * programmatic moves. True when the session is void.
   */
  const voidIfViewportTurned = useCallback(
    (session: NonNullable<typeof dragSessionRef.current>): boolean => {
      if (!session.void && viewportWidth() === session.viewportWidth) return false;
      const turning = !session.void;
      session.void = true;
      restoreGroups(session);
      // The patches come back once, as the session turns void, not on every
      // later move of the finger.
      if (turning) setPatchesLifted(NO_ITEMS);
      else invalidateBoxRef.current();
      return true;
    },
    [restoreGroups, setPatchesLifted]
  );

  const handleDragStart = useCallback(
    (primaryId: string) => {
      const ids = allSelectedIds.size > 1 ? allSelectedIds : new Set([primaryId]);
      const origins = new Map<string, { x: number; z: number }>();
      for (const id of ids) {
        const item = activeFloor.items.find((entry) => entry.id === id);
        if (!item?.position) continue;
        // Locked co-selected items stay put during a group drag — only the
        // session's members are translated and committed (#115). The primary
        // is always unlocked: the canvas handler refuses to start a drag on a
        // locked item.
        if (item.locked && id !== primaryId) continue;
        origins.set(id, { x: item.position.x, z: item.position.z });
      }
      // What stands on a dragged surface rides along (#1115).
      const riders = new Map<string, { x: number; z: number }>();
      for (const child of restingChildren(new Set(origins.keys()), activeFloor.items)) {
        if (child.position) riders.set(child.id, { x: child.position.x, z: child.position.z });
      }
      const heights = new Map<string, number>();
      for (const memberId of [...origins.keys(), ...riders.keys()]) {
        const group = findFurnitureGroup(memberId);
        if (group) heights.set(memberId, group.position.y);
      }
      const perched = new Map<string, { on: string; dy: number }>();
      for (const memberId of heights.keys()) {
        const on = activeFloor.items.find((entry) => entry.id === memberId)?.restsOn;
        const y = heights.get(memberId);
        const parentY = on === undefined || !origins.has(on) ? undefined : heights.get(on);
        if (on !== undefined && y !== undefined && parentY !== undefined) perched.set(memberId, { on, dy: y - parentY });
      }
      const primary = activeFloor.items.find((entry) => entry.id === primaryId);
      const resting = primary?.restsOn !== undefined ? activeFloor.items.find((entry) => entry.id === primary.restsOn) : undefined;
      dragSessionRef.current = {
        primaryId,
        origins,
        latest: new Map(origins),
        viewportWidth: viewportWidth(),
        void: false,
        riders,
        heights,
        perched,
        floorY: floorElevation(layoutStore.getState().layout.floors, activeFloorIndex),
        stackable: origins.size === 1 && !!primary && isStackable(primary),
        keep: primary && resting ? { on: resting.id, level: restLevelIndex(primary, surfaceLevels(resting).length) } : undefined,
        stack: undefined,
      };
      // The drawn decks, once for the gesture (#924): the house doesn't change under a drag.
      raisedRef.current = activeFloorIndex === 0 ? groundsFromSceneKey(raisedGroundsKey(groundsSceneKey(layoutStore.getState().layout))) : [];
      setPatchesLifted(new Set(origins.keys()));
    },
    [allSelectedIds, activeFloor.items, activeFloorIndex, setPatchesLifted, findFurnitureGroup]
  );

  /** Why the doors and windows in a drag can't land where it leaves them, settled on their walls: a barn or pocket door's track (#1034); null when they can. */
  const trackRefusalOnDrop = useCallback(
    (latest: ReadonlyMap<string, { x: number; z: number }>): string | null => {
      const moved = activeFloor.items.map((item) => {
        const at = latest.get(item.id);
        if (!at) return item;
        const settled = settleWallMountedItem(item, at, roomWidth, roomDepth, activeFloor.interiorWalls ?? [], frontGap, cutout);
        return { ...item, position: at, ...settled };
      });
      for (const item of moved) {
        if (!latest.has(item.id) || (item.type !== 'door' && item.type !== 'window')) continue;
        const refusal = doorTrackRefusal(item, moved, { width: roomWidth, height: roomDepth, cutout, porch: frontGap }, activeFloor.interiorWalls ?? []);
        if (refusal !== null) return refusal;
      }
      return null;
    },
    [activeFloor.items, activeFloor.interiorWalls, roomWidth, roomDepth, frontGap, cutout]
  );

  const handleDrag = useCallback(
    (id: string, dragX: number, dragZ: number, hint?: StackDragHint) => {
      const session = dragSessionRef.current;
      if (!session || session.primaryId !== id) {
        // No drag session (programmatic move) — dispatch directly.
        actions.moveItem(id, dragX, dragZ);
        return;
      }
      if (voidIfViewportTurned(session)) return;
      let x = dragX;
      let z = dragZ;
      // Free stacking (#1115): a lone small item stands on the surface under
      // the pointer (in 3D the first level its ray meets), Alt or a held touch
      // keeping it on the floor. Lifted off a surface in 3D, the floor point
      // is where the ray meets the floor, not the grab's raised plane.
      const item = session.stackable ? activeFloor.items.find((entry) => entry.id === id) : undefined;
      if (item) {
        // The ceiling and the walls, as the reducer checks them on the drop.
        const room: StackRoom = { storeyHeight: activeStoreyHeight, building: { width: roomWidth, height: roomDepth, cutout } };
        const found = hint?.floorOnly
          ? null
          : hint?.ray
            ? surfaceAlongRay(item, hint.ray, session.floorY, activeFloor.items, room)
            : surfaceUnder(item, { x, z }, activeFloor.items, { keep: session.keep, room });
        // The grab offset is in the ray already; the floor's snap applies on a surface too.
        const spot = found ? snapSpot(item, found, activeFloor.items, room, hint?.snap) : null;
        session.stack = spot;
        const startY = session.heights.get(id) ?? session.floorY;
        if (spot) {
          x = spot.at.x;
          z = spot.at.z;
        } else if (hint?.ray && startY > session.floorY + 1e-6 && hint.ray.direction.y < 0) {
          const distance = (session.floorY - hint.ray.origin.y) / hint.ray.direction.y;
          const down = { x: hint.ray.origin.x + hint.ray.direction.x * distance, z: hint.ray.origin.z + hint.ray.direction.z * distance };
          const snapped = hint.snap?.(down.x, down.z) ?? down;
          x = snapped.x;
          z = snapped.z;
        }
      }
      session.latest.set(id, { x, z });
      // The canvas handler moved the primary across; this stands it on the ground.
      const primary = findFurnitureGroup(id);
      if (primary) {
        primary.position.x = x;
        primary.position.z = z;
        // Down on the floor, or up on the surface's level (#1115).
        if (item) primary.position.y = session.floorY;
        standGroup(primary, id, { x, z });
        if (item && session.stack) primary.position.y = stackBase(withRest({ ...item, position: { x, z } }, session.stack, activeFloor.items), session.floorY) + session.stack.height;
      }

      // Group drag: translate every other selected group by the same delta.
      // The primary group was already moved by the canvas drag handler.
      const primaryOrigin = session.origins.get(id);
      if (primaryOrigin && session.origins.size > 1) {
        const dx = x - primaryOrigin.x;
        const dz = z - primaryOrigin.z;
        for (const [otherId, origin] of session.origins) {
          if (otherId === id) continue;
          const next = { x: origin.x + dx, z: origin.z + dz };
          session.latest.set(otherId, next);
          const group = findFurnitureGroup(otherId);
          if (group) placeGroup(group, otherId, next);
        }
      }

      // The surface's riders go along with it, at their height.
      const startAt = session.origins.get(id);
      const moveX = startAt ? x - startAt.x : 0;
      const moveZ = startAt ? z - startAt.z : 0;
      for (const [riderId, origin] of session.riders) {
        const group = findFurnitureGroup(riderId);
        if (!group) continue;
        group.position.x = origin.x + moveX;
        group.position.z = origin.z + moveZ;
      }
      // Whatever stands on a moved surface keeps its height over it.
      for (const [memberId, { on, dy }] of session.perched) {
        const group = findFurnitureGroup(memberId);
        const surface = findFurnitureGroup(on);
        if (group && surface) group.position.y = surface.position.y + dy;
      }

      const candidateItems = activeFloor.items.map((entry) => {
        const moved = session.latest.get(entry.id);
        const rider = session.riders.get(entry.id);
        if (rider) return { ...entry, position: { x: rider.x + moveX, z: rider.z + moveZ } };
        if (!moved) return entry;
        const placed = { ...entry, position: moved };
        return entry.id === id && session.stack !== undefined ? withRest(placed, session.stack, activeFloor.items) : placed;
      });
      const held = candidateItems.find((item) => item.id === id);
      // A person held over a free seat will sit on it (#1216): no clash with it.
      const dragged = held && asDropped(held, candidateItems);
      if (dragged && primary) {
        // Red too where a barn or pocket door would have no room for its track (#1034).
        const blocked =
          hasCollisions(dragged, candidateItems.map((item) => (item === held ? dragged : item)), roomWidth, roomDepth, { keepOut, interiorWalls: activeFloor.interiorWalls, storeyHeight: activeStoreyHeight }) ||
          ((dragged.type === 'door' || dragged.type === 'window') && trackRefusalOnDrop(session.latest) !== null);
        setDragCollisionTint(primary, blocked);
        // The outline's dash and hazard plate follow the drag too, not only the tint (#1182).
        setDragMarks(primary, blocked);
      }
      invalidateBoxRef.current();
    },
    [actions, activeFloor.items, activeFloor.interiorWalls, activeStoreyHeight, roomWidth, roomDepth, cutout, keepOut, findFurnitureGroup, placeGroup, standGroup, stackBase, setDragCollisionTint, voidIfViewportTurned, trackRefusalOnDrop]
  );

  const handleDragEnd = useCallback(
    (id: string) => {
      const session = dragSessionRef.current;
      dragSessionRef.current = null;
      if (session && voidIfViewportTurned(session)) return;
      const finalPos = session?.latest.get(id);
      // A gesture that never actually moved anything (a stray zero-distance
      // drag) must not write state or add an undo entry, and must not re-lock
      // the item — otherwise a click silently blocks the next nudge/delete
      // (see #65). A real drag always leaves at least one position changed.
      const moved = session ? sessionMoved(session.origins, session.latest) : false;
      // A barn or pocket door needs room along the wall it lands on (#1034):
      // a drop that leaves none is undone, with the reason.
      if (session && finalPos && moved) {
        const refusal = trackRefusalOnDrop(session.latest);
        if (refusal !== null) {
          restoreGroups(session);
          setPatchesLifted(NO_ITEMS);
          onRefused?.(refusal);
          return;
        }
      }
      if (session && finalPos && moved) {
        const primaryGroup = findFurnitureGroup(id);
        if (primaryGroup) {
          setDragCollisionTint(primaryGroup, false);
          setDragMarks(primaryGroup, null);
        }
        // Single dispatch for the whole gesture; the rebuild effect runs once.
        // A lone small item's drop names where it stands (#1115); the reducer
        // carries what stood on a dragged surface.
        const stack = session.stack;
        actions.bulkSetPositions(session.latest, stack === undefined ? undefined : new Map([[id, stack ? { on: stack.on, level: stack.level } : null]]));
      }
      // Put the patches back on every drop, where the items landed: a drop the
      // reducer leaves unchanged rebuilds nothing, and a commit's rebuild
      // paints the same map.
      if (session) setPatchesLifted(NO_ITEMS, moved ? session.latest : undefined);
      if (!moved || !session) return;
      // Lock every dragged item after a real drag so it can't be accidentally
      // moved — previously only the primary was locked, so co-dragged items
      // stayed silently movable (#115).
      for (const movedId of session.latest.keys()) actions.setLocked(movedId, true);
      // On release, settle every wall-mounted item in the commit — doors and
      // windows re-snap their position AND wall-aligned rotation (a drag to a
      // different wall otherwise keeps the stale rotation, #62; a group drag
      // otherwise strands them mid-room, #116), and cameras additionally
      // record the wall's inward-normal yaw and re-seat for their mount
      // style. Doing this on drop (not per drag frame) keeps the drag itself
      // smooth instead of flipping between walls. Note: read positions from
      // the drag session — state is one dispatch behind here.
      for (const [movedId, releasePos] of session.latest) {
        const item = activeFloor.items.find((entry) => entry.id === movedId);
        if (!item) continue;
        const settled = settleWallMountedItem(
          item,
          releasePos,
          roomWidth,
          roomDepth,
          activeFloor.interiorWalls ?? [],
          frontGap,
          cutout
        );
        if (settled) actions.updateItem(movedId, settled);
      }
    },
    [activeFloor.items, activeFloor.interiorWalls, roomWidth, roomDepth, frontGap, cutout, actions, findFurnitureGroup, restoreGroups, setDragCollisionTint, setPatchesLifted, voidIfViewportTurned, onRefused, trackRefusalOnDrop]
  );

  const handleDragCancel = useCallback(
    (id: string, options?: DragCancelOptions) => {
      // No dispatch, no lock, no settle. After a state change under the drag
      // (cross-tab adopt, library load) the state is authoritative —
      // committing `latest` would overwrite it with in-flight positions.
      const session = dragSessionRef.current;
      dragSessionRef.current = null;
      if (!session) return;
      // A pointercancel (OS gesture, palm rejection) undoes the drag: the
      // fast path moved the groups directly, so move them back (#292).
      if (options?.restore === true) restoreGroups(session);
      else {
        for (const memberId of [...session.origins.keys(), ...session.riders.keys()]) {
          const group = findFurnitureGroup(memberId);
          if (!group) continue;
          // The state changed under the drag; the furniture effect keeps
          // unchanged groups (#404), so put them where the state has them
          // rather than trusting the effect to have run after the last move.
          const stored = activeFloor.items.find((entry) => entry.id === memberId);
          if (stored?.position) {
            placeGroup(group, memberId, stored.position);
            // On the surface it stands on (#1115).
            if (stored.restsOn !== undefined) group.position.y = stackBase(stored, session.floorY) + restElevation(stored, activeFloor.items);
          }
          // A kept group would otherwise wear the red drag tint for good.
          if (memberId === id) {
            setDragCollisionTint(group, false);
            setDragMarks(group, null);
          }
        }
      }
      setPatchesLifted(NO_ITEMS);
    },
    [activeFloor.items, findFurnitureGroup, placeGroup, restoreGroups, setDragCollisionTint, setPatchesLifted, stackBase]
  );

  const isDragActive = useCallback(() => dragSessionRef.current !== null, []);

  return {
    sceneBoxRef,
    invalidateBoxRef,
    handleDragStart,
    handleDrag,
    handleDragEnd,
    handleDragCancel,
    isDragActive,
  };
}

/**
 * Live collision feedback during the fast-path: tint the dragged group's
 * emissive channel instead of rebuilding its meshes. Original emissive
 * values (lamp glow) are stashed on material.userData and restored on
 * release. A TV's screen is left alone (#910): its glow is three/tv-screens'
 * to write, and a walker may switch it off mid-drag, which a restore on
 * release would undo.
 */
export function dragCollisionTint(group: ThreeNS.Object3D, colliding: boolean): void {
  group.traverse((node) => {
    const material = (node as ThreeNS.Mesh).material;
    const materials = Array.isArray(material) ? material : material ? [material] : [];
    for (const mat of materials) {
      const std = mat as ThreeNS.MeshStandardMaterial;
      if (!std.emissive || isTvScreen(std)) continue;
      if (colliding) {
        if (std.userData.dragTint === undefined) std.userData.dragTint = std.emissive.getHex();
        std.emissive.setHex(0x7f1d1d);
      } else if (std.userData.dragTint !== undefined) {
        std.emissive.setHex(std.userData.dragTint as number);
        delete std.userData.dragTint;
      }
    }
  });
}
