'use client';

import { useRoomEditor, useSelection } from '../contexts';
import { collisionMessage } from '../lib/collision-reason';
import { swingClearanceNote } from '../lib/door-clearance';
import { hasGarden } from '../lib/npc-garden';
import { PET_FLAP_TYPE, petFlapNote } from '../lib/pet-life';
import { storeyHeight } from '../lib/storeys';
import { ItemContextPopover } from './item-context-popover';
import type { KeepOutRect } from '../lib/geometry';

export interface SelectionPopoverProps {
  /** The active storey's keep-out, for the collision line. */
  keepOut: readonly KeepOutRect[];
  onRotate: (id: string) => void;
  onToggleCameraBracket: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
  onBack: () => void;
}

/** The selected item's popover on the right edge, with why it shows red and its door swing note. */
export function SelectionPopover({ keepOut, ...handlers }: SelectionPopoverProps): JSX.Element | null {
  const { layout, activeFloor, activeFloorIndex } = useRoomEditor();
  const { selectedItem } = useSelection();
  if (!selectedItem) return null;
  return (
    <ItemContextPopover
      collision={collisionMessage(
        selectedItem,
        activeFloor.items,
        layout.width,
        layout.height,
        { keepOut, interiorWalls: activeFloor.interiorWalls, storeyHeight: storeyHeight(activeFloor) }
      )}
      swingNote={
        swingClearanceNote(selectedItem, activeFloor.items, layout) ??
        // A pet flap that leads nowhere says why (#1123).
        (selectedItem.type === PET_FLAP_TYPE ? petFlapNote(selectedItem, layout, activeFloorIndex, hasGarden(layout)) : null)
      }
      {...handlers}
    />
  );
}
