/** The house summary for screen readers (#1182). */
export const houseSummary = {
  menuEntry: 'House summary',
  menuEntryHint: 'The whole house as text, for screen readers: storeys, rooms, doors, windows and furniture',
  title: 'House summary',
  /** {house} is the house's name. */
  intro: '{house}, read as text: each storey, its rooms, their doors and windows, and the furniture in them.',
  untitled: 'Untitled house',
  overview: 'Overview',
  footprint: 'Footprint',
  /** A house with a cut corner: {area} is its floor area, {size} the rectangle it stands in. */
  footprintL: 'L-shaped, {area} (within {size})',
  storeys: 'Storeys',
  rooms: 'Rooms',
  doors: 'Doors',
  windows: 'Windows',
  furniture: 'Furniture',
  size: 'Size',
  /** A room the walls make, with no name of its own. */
  roomNumber: 'Room {number}',
  /** {size} is width × depth, {area} the floor area. */
  sizeAndArea: '{size}, {area}',
  /** Several pieces of one name: "Dining chair × 4". */
  itemCount: '{item} × {count}',
  noFurniture: 'No furniture.',
  elsewhere: 'Elsewhere on this storey',
  outside: 'Outside',
  emptyStorey: 'Nothing on this storey yet.',
  noRooms: 'No rooms found on this storey.',
} as const;
