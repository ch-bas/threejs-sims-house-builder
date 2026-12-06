import { useMemo } from 'react';
import { withCoverPosts } from '../lib/extensions';
import { floorKeepOut } from '../lib/floor-keep-out';
import { entrancePlanOutline, type EntrancePlanOutline } from '../lib/street';
import type { KeepOutRect } from '../lib/geometry';
import type { RoomLayout } from '../lib/types';

/**
 * One storey's `hasCollisions` keep-out — the recessed entrance's porch
 * (#285), the stairwells cut by the floor below (#372) and, on the ground
 * floor, the pergola and carport posts (#1117) — memoised on the
 * fields they are fitted to, not the whole layout.
 */
export function useFloorKeepOut(layout: RoomLayout, floorIndex: number): readonly KeepOutRect[] {
  const { width, height, terrain, entrance, floors, cutout, grounds, neighbours, frontage, roof } = layout;
  const roofStyle = roof?.style;
  return useMemo(
    () =>
      withCoverPosts(
        floorKeepOut({ width, height, terrain, entrance, floors, cutout }, floorIndex),
        { width, height, terrain, entrance, floors, cutout, grounds, neighbours, frontage, ...(roofStyle ? { roof: { style: roofStyle } } : {}) },
        floorIndex
      ),
    [width, height, terrain, entrance, floors, cutout, grounds, neighbours, frontage, roofStyle, floorIndex]
  );
}

/**
 * The recess's span of the front wall on one storey; openings settle on its
 * piers (#394). Memoised, like the keep-out, on what the recess is fitted to.
 */
export function useFrontGap(layout: RoomLayout, floorIndex: number): EntrancePlanOutline | null {
  const { width, height, terrain, entrance, floors, cutout } = layout;
  return useMemo(
    () => entrancePlanOutline({ width, height, terrain, entrance, floors, cutout }, floorIndex),
    [width, height, terrain, entrance, floors, cutout, floorIndex]
  );
}
