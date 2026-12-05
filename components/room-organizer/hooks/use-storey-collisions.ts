'use client';

import { useMemo } from 'react';
import { hasCollisions, type KeepOutRect } from '../lib/geometry';
import type { KnownCollisions } from '../lib/room-score';
import type { FloorLayout, RoomLayout } from '../lib/types';

export interface StoreyCollisions {
  /** The active storey's items that show red. */
  collidingIds: ReadonlySet<string>;
  /** The same, tagged with the storey, for the room goals and scores (#903). */
  knownCollisions: KnownCollisions;
}

/**
 * The editor's one collision pass over the active storey: memoised on what
 * it reads, so room goals, scores and the drawer reuse it instead of a pass
 * of their own on every edit.
 */
export function useStoreyCollisions(
  layout: Pick<RoomLayout, 'width' | 'height'>,
  activeFloor: Pick<FloorLayout, 'items' | 'interiorWalls'>,
  activeFloorIndex: number,
  activeStoreyHeight: number,
  keepOut: readonly KeepOutRect[]
): StoreyCollisions {
  const { width, height } = layout;
  const { items, interiorWalls } = activeFloor;
  const collidingIds = useMemo(() => {
    const matches = new Set<string>();
    for (const item of items) {
      if (hasCollisions(item, items, width, height, { keepOut, interiorWalls, storeyHeight: activeStoreyHeight })) {
        matches.add(item.id);
      }
    }
    return matches;
  }, [items, interiorWalls, activeStoreyHeight, width, height, keepOut]);
  // The room goals score the active storey with these collisions (#903).
  const knownCollisions = useMemo(() => ({ floorIndex: activeFloorIndex, ids: collidingIds }), [activeFloorIndex, collidingIds]);
  return { collidingIds, knownCollisions };
}
