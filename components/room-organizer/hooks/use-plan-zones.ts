'use client';

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { activeStoreyRoomScores, type RoomScore } from '../lib/room-score';
import { roomsToName } from '../lib/zones';
import type { DetectedRoom } from '../lib/room-detect';
import type { RoomLayout } from '../lib/types';

/** A stable "none" for the plan's memoised rooms to name. */
const NO_ROOMS: readonly DetectedRoom[] = [];

export interface UsePlanZonesOptions {
  layout: RoomLayout;
  activeFloorIndex: number;
  drawZoneMode: boolean;
  view2D: boolean;
  exploring: boolean;
  /** The editor's collisions on the active storey, for the scores. */
  collidingIds: ReadonlySet<string>;
}

export interface PlanZones {
  /** The zone picked in zone mode, as the chip edits it. */
  selectedZoneId: string | null;
  setSelectedZoneId: Dispatch<SetStateAction<string | null>>;
  /** The zone with handles on the plan: none in EXPLORE, which edits nothing. */
  planZoneId: string | null;
  /** The rooms the zone tool offers to name (#719); none outside it. */
  planRoomsToName: readonly DetectedRoom[];
  /** Room types and stars under each zone's name (#905), while the plan shows. */
  planRoomScores: ReadonlyMap<string, RoomScore> | undefined;
}

/** The zones as the plan shows them: the picked zone, rooms to name, and scores. */
export function usePlanZones({ layout, activeFloorIndex, drawZoneMode, view2D, exploring, collidingIds }: UsePlanZonesOptions): PlanZones {
  // The zone with handles on the plan (#628). The handles are zone mode's.
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  useEffect(() => {
    if (!drawZoneMode) setSelectedZoneId(null);
  }, [drawZoneMode]);

  // EXPLORE edits nothing, so it shows no handles either.
  const planZoneId = exploring ? null : selectedZoneId;
  // The rooms the zone tool offers to name (#719); none outside it.
  const planRoomsToName = useMemo(
    () => (drawZoneMode && !exploring ? roomsToName(layout, activeFloorIndex) : NO_ROOMS),
    [drawZoneMode, exploring, layout, activeFloorIndex]
  );

  // The active storey's room types and stars, written on the plan under each
  // zone's name (#905). Only while the plan shows; the collisions are the editor's.
  const planRoomScores = useMemo(
    // A cosy prompt (#1124) is relaxed: no stars.
    () => (view2D && !layout.cozy ? activeStoreyRoomScores(layout, { floorIndex: activeFloorIndex, ids: collidingIds }) : undefined),
    [view2D, layout, activeFloorIndex, collidingIds]
  );

  return { selectedZoneId, setSelectedZoneId, planZoneId, planRoomsToName, planRoomScores };
}
