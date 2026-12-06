'use client';

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { activeStoreyRoomScores, type RoomScore } from '../lib/room-score';
import { roomsToName } from '../lib/zones';
import { useRoomMoodModule } from './room-mood-module';
import { useLanguage } from './use-t';
import type { DetectedRoom } from '../lib/room-detect';
import type { RoomLayout } from '../lib/types';

/** What the plan writes under a zone's name: its stars (none in a cosy prompt) and its cosiness reading. */
export type PlanRoomBadge = Pick<RoomScore, 'type' | 'stars'> & { moodLine?: string };

/** A stable "none" for the plan's memoised rooms to name. */
const NO_ROOMS: readonly DetectedRoom[] = [];
/** A zone the furniture makes no room of: no stars line, only the cosiness. */
const NO_STARS: Pick<RoomScore, 'type' | 'stars'> = { type: null, stars: 0 };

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
  /** Room types and stars under each zone's name (#905), and its cosiness (#1125), while the plan shows. */
  planRoomScores: ReadonlyMap<string, PlanRoomBadge> | undefined;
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
  const starScores = useMemo(
    // A cosy prompt (#1124) is relaxed: no stars.
    () => (view2D && !layout.cozy ? activeStoreyRoomScores(layout, { floorIndex: activeFloorIndex, ids: collidingIds }) : undefined),
    [view2D, layout, activeFloorIndex, collidingIds]
  );
  // Each zone's cosiness (#1125), also only while the plan shows: no
  // collisions, and a storey an edit didn't touch is answered from a cache.
  // It shows in a cosy prompt too: a feel, not a grade, with nothing to fail.
  const moodModule = useRoomMoodModule(view2D);
  const moods = useMemo(
    () => (view2D && moodModule ? moodModule.storeyRoomMoods(layout, activeFloorIndex) : undefined),
    [view2D, moodModule, layout, activeFloorIndex]
  );
  // The reading is written in the language shown: a switch writes it again.
  const lang = useLanguage();
  const planRoomScores = useMemo((): ReadonlyMap<string, PlanRoomBadge> | undefined => {
    if (!moods || !moodModule || moods.size === 0) return starScores;
    const badges = new Map<string, PlanRoomBadge>(starScores);
    for (const [zoneId, mood] of moods) {
      badges.set(zoneId, { ...(badges.get(zoneId) ?? NO_STARS), moodLine: moodModule.roomMoodBadge(mood) });
    }
    return badges;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `lang`: the badge text is written in it.
  }, [starScores, moods, moodModule, lang]);

  return { selectedZoneId, setSelectedZoneId, planZoneId, planRoomsToName, planRoomScores };
}
