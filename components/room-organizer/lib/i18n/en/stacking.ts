/** Free stacking (#1115): an item's popover says what it stands on, and how a drag keeps it on the floor. */
export const stacking = {
  /** The surface a small item stands on: a table, counter, shelf or window. */
  restsOn: 'Stands on: {surface}',
  /** The same on a shelf below the top, numbered from the bottom. */
  restsOnShelf: 'Stands on: {surface}, shelf {number}',
  /** Takes it off its surface, onto the floor under it. */
  putOnFloor: 'Put on the floor',
  /** How a drag keeps it on the floor. */
  floorHint: 'Hold Alt while you drag, or press and hold before you drag, to keep it on the floor.',
  /** A small item on the floor: where it can go. */
  surfaceHint: 'Drag it onto a table, counter, shelf or windowsill to stand it there.',
} as const;
