import type { MessageParams } from '../core';

const count = (p: MessageParams): number => Number(p.count);
const items = (n: number): string => `${n} item${n === 1 ? '' : 's'}`;

/** The floor pill, the floor switcher and the header stats with the save status (#1039). */
export const aHeader = {
  floor: 'Floor',
  floors: 'Floors',
  itemCount: (p: MessageParams): string => items(count(p)),
  floorHint: (p: MessageParams): string => `${p.name} · ${items(count(p))}`,
  addAFloor: 'Add a floor',
  maxFloors: 'Maximum {max} floors',
  addFloor: 'Add floor',
  all: 'All',
  showAllPill: 'Show all floors at once (lower floors render translucent)',
  showAllPill2D: 'Show all floors at once (lower floors render translucent) — switch back to 3D view',
  allFloors: 'All floors',
  showAllSwitcher: 'Show all floors at once (other floors render translucent, or solid with all walls up)',
  showAllSwitcher2D:
    'Show all floors at once (other floors render translucent, or solid with all walls up) — switch back to 3D view',
  duplicateFloor: 'Duplicate the active floor',
  clone: 'Clone',
  addEmptyFloor: 'Add a new empty floor',
  floorName: 'Floor name',
  renameFloor: 'Rename {name}',
  rename: 'Rename',
  removeFloorQuestion: (p: MessageParams): string => `Remove “${p.name}” and its ${items(count(p))}?`,
  /** `{note}` is the hard budget's sell-back sentence, or nothing. */
  undoBringsFloorBack: 'Undo brings the floor back.{note}',
  removeFloor: 'Remove floor',
  removeNamed: 'Remove {name}',
  moveNamedUp: 'Move {name} up',
  moveUp: 'Move up',
  moveNamedDown: 'Move {name} down',
  moveDown: 'Move down',
  floorsFooterTouch: 'Tap ✎ to rename a floor. Each floor stacks its storey height above the one below — {height} to the eaves.',
  floorsFooter: 'Double-click a name to rename. Each floor stacks its storey height above the one below — {height} to the eaves.',
  items: 'Items',
  room: 'Room',
  cost: 'Cost',
  shareLink: 'Share a link to this house',
  shareLinkHint: 'Share a link to this house: it opens as a tour',
  changedElsewhere: 'Changed in another tab',
  loadOtherHint: "Load the other tab's version (Ctrl+Z undoes it)",
  load: 'Load',
  keepThisHint: "Keep this tab's version",
  dismiss: 'Dismiss',
  quotaLabel: 'Storage full — changes not saved',
  quotaDetail:
    'Browser storage is full. Remove the floor-plan image, delete saved layouts, or delete recovered copies in Manage → Saved Layouts → History — or keep your work with Manage → Export / share → JSON.',
  blockedLabel: 'Saving is blocked in this browser — export a JSON to keep your work',
  blockedDetail:
    'This browser blocks site storage (private mode, blocked cookies or a privacy setting), so nothing can be saved here. Manage → Export / share → JSON downloads your house.',
  unknownLabel: 'Save failed — export a JSON to keep your work',
  unknownDetail: 'The browser refused to save the house. Manage → Export / share → JSON keeps your work.',
  newerLabel: 'Not saved — a newer version saved this house',
  newerDetail:
    'A newer version of the editor last saved this house. Saving here can drop details only that version knows, so this one waits for you: Save here anyway keeps saving in this version, and Manage → Export / share → JSON keeps what is on screen either way.',
  autoSaveOn: 'Auto-save on',
  saving: 'Saving…',
  /** `{age}`: "3 min ago". */
  savedAgo: 'Saved {age}',
  hide: 'Hide',
  whatToDo: 'What to do',
  saveHereAnyway: 'Save here anyway',
  // Default storey and house names, shown translated in other languages (#1041). English shows the stored name.
  floorGround: 'Ground Floor',
  /** `level`: storeys above the ground floor (1 = First Floor); `number` counts the ground floor as 1. */
  floorUpper: (p: MessageParams): string =>
    ['First Floor', 'Second Floor', 'Third Floor', 'Fourth Floor'][Number(p.level) - 1] ?? `Floor ${Number(p.level) + 1}`,
  houseDefault: 'My Home',
  houseUntitled: 'Untitled',
} as const;
