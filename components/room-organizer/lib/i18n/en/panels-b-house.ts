import { type MessageParams, fill, plural } from '../core';

/** `{count}` picks the form; the other slots fill after. */
const counted = (p: MessageParams, one: string, other: string): string => fill(plural(Number(p.count), { one, other }, 'en'), p);
/** A change in a count: "+2 items", "−1 floor". */
const signed = (p: MessageParams, one: string, other: string): string => {
  const delta = Number(p.count);
  return `${delta > 0 ? '+' : '−'}${plural(Math.abs(delta), { one, other }, 'en')}`;
};

/** Panels B (#1039): library, plan thumbnails, print, recovery, storage, templates, themes, sets, room shapes. */
export const panelsBHouse = {
  // Shared
  undoBringsBack: 'Undo brings back the house it replaced.',
  delete: 'Delete',
  remove: 'Remove',
  restore: '↩️ Restore',
  cantUndo: 'This can’t be undone.',
  countItems: (p: MessageParams) => counted(p, '{count} item', '{count} items'),
  countFloors: (p: MessageParams) => counted(p, '{count} floor', '{count} floors'),
  unknownHouse: 'Unknown house',
  deleteSavedTitle: 'Delete the saved layout “{name}”?',
  deletedNamed: 'Deleted “{name}”.',

  // Library: saved layouts
  savedLayoutsTitle: '📚 Saved Layouts',
  layoutName: 'Layout name',
  save: '💾 Save',
  noSaved: 'No saved layouts yet.',
  unreadableSaved: (p: MessageParams) =>
    counted(
      p,
      '{count} saved house couldn’t be read — kept in storage, not deleted.',
      '{count} saved houses couldn’t be read — kept in storage, not deleted.'
    ),
  enterName: 'Enter a name for this layout first.',
  overwriteTitle: 'Overwrite the saved layout “{name}”?',
  overwriteBody: 'The copy saved under that name is replaced by the house on screen.',
  overwrite: 'Overwrite',
  deleteSavedBody: 'Saved layouts live in this browser only, so this can’t be undone.',
  cantOpen: 'Couldn’t open “{name}” — the saved copy can’t be read.',
  /** The incoming house in the replace question ("Replace your current house with …?"). */
  incomingNamed: '“{name}”',
  incomingNamedFrom: '“{name}” from {time}',
  incomingRestorePoint: 'the restore point from {time}',
  loadedNamed: 'Loaded “{name}”.',
  savedAt: 'Saved {date}',
  deleteNamed: 'Delete {name}',

  // Library: paste-board
  pasteboardTitle: '📮 Paste-board',
  pasteboardHelp: 'Houses friends shared with you. Paste a share link to keep it here without replacing your own house.',
  pastePlaceholder: 'Paste a share link…',
  shareLink: 'Share link',
  reading: 'Reading…',
  add: 'Add',
  unreadableReceived: (p: MessageParams) =>
    counted(
      p,
      '{count} received house couldn’t be read — kept in storage, not deleted.',
      '{count} received houses couldn’t be read — kept in storage, not deleted.'
    ),
  noReceived: 'No received houses yet.',
  planOf: 'Plan of {name}',
  load: 'Load',
  loadNamed: 'Load {name}',
  removeNamed: 'Remove {name}',
  notShareLink: "That doesn't look like a share link — it should contain “#layout=…”.",
  linkTooLarge: 'This link is far larger than any house, so it was not opened.',
  cantKeepFull: "Couldn't keep this house — browser storage is full. Remove some received houses or saved layouts and try again.",
  alreadyOnBoard: '“{name}” is already on your paste-board.',
  added: 'Added “{name}”.',
  addedDropped: 'Added “{name}”. The board keeps {max} houses, so the oldest, “{dropped}”, was removed.',
  quotedListSeparator: '”, “',
  removeReceivedTitle: 'Remove “{name}” from the paste-board?',
  removeReceivedBody: 'The link it came from still opens it.',

  // Library: history
  historyTitle: '🕘 History',
  keepCurrentHint: 'Keep the house as it is now: it stays until you stop keeping it',
  keepCurrent: '📌 Keep this version',
  historyHelp: 'Automatic restore points, saved every few minutes while you build. Keep one to hold on to it.',
  keptVersions: 'Kept versions',
  noRestorePoints: 'No restore points yet.',
  nothingOlder: 'Nothing older than the house on screen yet.',
  changeItems: (p: MessageParams) => signed(p, '{count} item', '{count} items'),
  changeFloors: (p: MessageParams) => signed(p, '{count} floor', '{count} floors'),
  changeNone: 'no items added or removed',
  cantRestore: 'Couldn’t restore this version — it was cleared to make room, or can’t be read.',
  restoredNamed: 'Restored {name} from {age}.',
  restoredHouse: 'Restored the house from {age}.',
  keptNote: 'Kept. It stays at the top of History until you stop keeping it.',
  keptCurrentNote: 'Kept the house as it is now. It stays at the top of History until you stop keeping it.',
  unkeepDeleteTitle: 'Delete “{label}”?',
  unkeepDeleteBody: 'History is full of newer restore points, so once it is no longer kept it is deleted. This can’t be undone.',
  unkeepTitle: 'Stop keeping “{label}”?',
  unkeepBodyClears: (p: MessageParams) =>
    counted(
      p,
      'It goes back among the restore points, and the oldest restore point, from {time}, will be cleared to make room.',
      'It goes back among the restore points, and the {count} oldest restore points, from {time} on, will be cleared to make room.'
    ),
  unkeepBody: 'It goes back among the restore points, which are cleared oldest first as new ones come in.',
  stopKeeping: 'Stop keeping',
  unkeptLost: '“{label}” is no longer kept, and couldn’t go back among the restore points: storage filled up meanwhile.',
  unkeptDeleted: 'Deleted “{label}”: it was older than every restore point History holds.',
  unkeptBack: 'No longer kept: “{label}” is back among the restore points.',
  unkeptBackCleared: (p: MessageParams) =>
    counted(
      p,
      'No longer kept: “{label}” is back among the restore points. To make room, the oldest restore point, from {time}, was cleared.',
      'No longer kept: “{label}” is back among the restore points. To make room, the {count} oldest restore points, from {time} on, were cleared.'
    ),
  historyChanged: 'History changed while you were deciding, so “{label}” is still kept. Try again.',
  noLongerKept: '“{label}” was no longer kept.',
  staysKeptNoRoom: '“{label}” stays kept: browser storage is too full to put it back among the restore points.',
  staysKeptBlocked: '“{label}” stays kept: the browser’s storage is blocked.',
  enterVersionName: 'Enter a name for this version first.',
  restoreNamedFrom: 'Restore {name} from {date}',
  restoreVersionFrom: 'Restore version from {date}',
  keepHint: 'Keep this version: it stays until you stop keeping it',
  keepNamedFrom: 'Keep {name} from {date}',
  keepVersionFrom: 'Keep version from {date}',
  keep: '📌 Keep',
  keptName: 'Name of this kept version',
  renameNamed: 'Rename {label}',
  rename: '✏️ Rename',
  unpinHint: 'Stop keeping: it goes back among the restore points',
  stopKeepingNamed: 'Stop keeping {label}',
  unpin: 'Unpin',
  saveName: 'Save',

  // Recovered copies
  copyGone: 'That recovered copy is gone or can no longer be read.',
  copyChanged: 'That recovered copy changed since it was shown — check it and restore again.',
  incomingRecovered: 'the recovered copy',
  restoredRecovered: 'Restored the recovered copy. Undo brings back the house it replaced.',
  discardTitle: 'Delete this recovered copy for good?',
  discardBody: 'Download it first if you might want it.',
  cantDiscard: 'Couldn’t delete the recovered copy — storage is blocked.',
  recoveredCopy: 'Recovered copy',
  recoveredSummary: (p: MessageParams) => counted(p, '{name} · {count} item', '{name} · {count} items'),
  cantOpenCopy: 'Can’t be opened as a house — download it to keep it.',
  keptEarlierWhen: 'Kept earlier, when a saved house couldn’t be opened.',
  keptAtWhen: 'Kept {date}, when a saved house couldn’t be opened.',
  download: 'Download',
  deleteRecovered: 'Delete the recovered copy',

  // Print
  printButton: '📄 Print / PDF (to scale)',
  printOptions: 'Print options',
  paper: 'Paper',
  orientation: 'Orientation',
  orientationAuto: 'Auto',
  portrait: 'Portrait',
  landscape: 'Landscape',
  scale: 'Scale',
  scaleAuto: 'Auto (largest that fits)',
  includeOutdoor: 'Include items outside the walls',
  itemSchedule: 'Item schedule under each plan',
  everyFloor: 'Every floor, one per page',
  print: 'Print',

  // Storage & backup
  storageTitle: '💽 Storage & backup',
  usedInBrowser: '{used} of about {quota} used in this browser',
  storageUsed: 'Browser storage used',
  usedOf: '{used} of about {quota}',
  nearlyFull: 'Storage is nearly full — saves may start failing. Free some space below.',
  byPart: 'Storage by part',
  savedLayoutsHeading: 'Saved layouts',
  deleteSavedNamed: 'Delete saved layout {name}',
  deleteSavedHint: 'Delete this saved layout…',
  deleteAllPoints: '🧹 Delete all restore points',
  deleteAllPointsSize: '🧹 Delete all restore points ({size})',
  deleteAllPointsTitle: 'Delete every restore point?',
  deleteAllPointsBody: 'Saved layouts and the open house are kept.',
  restorePointsDeleted: 'Restore points deleted.',
  cantDeleteNamed: 'Couldn’t delete “{name}”.',
  cantPutBackNamed: 'Couldn’t put “{name}” back: browser storage is full.',
  cantReadFile: 'Couldn’t read that file.',
  backup: 'Backup',
  mayClearHint: 'The browser may clear this site’s data when space runs low, or after weeks without a visit. A backup file keeps a copy.',
  keptByBrowser: 'Kept by the browser',
  mayBeCleared: 'May be cleared by the browser',
  noBackup: 'No backup yet',
  lastBackup: 'Last backup {age}',
  remindHint: 'At most once a week, after edits on three days with no backup, or two weeks after the last one',
  remind: 'Remind me to back up',
  backupAllHint: 'Download the house, saved layouts, restore points, sets and settings as one file',
  backupAll: '⬇ Back up all',
  restoreFileHint: 'Add what this browser lacks from a backup file',
  restoreFile: '⬆ Restore…',
  replaceFileHint: 'Make this browser’s saved layouts, received houses, sets and settings match a backup file',
  replaceFile: '⬆ Replace…',
  undoReplace: '↩ Undo replace ({age})',
  undoPutBack: '↩ Undo put-back ({age})',
  undoReplaceHint: 'Put back what was here before, from the safety copy',
  usageCount: 'Anonymous usage count',
  usageCountHelp: 'Counts visits and a few actions, anonymously: no cookies, no house data.',

  // Templates and challenges
  templates: 'Templates',
  loadTemplatePlaceholder: 'Load a template...',
  loadTemplate: 'Load a template',
  loadedTemplate: 'Loaded the {name} template.',
  challenges: 'Challenges',
  challengesHelp: 'An empty lot, funds and goals to meet.',
  startedChallenge: 'Started the {name} challenge.',
  challengeDone: 'Done',

  // Themes
  themes: '🎭 Themes',
  themesHelp: 'Applies new walls, floor, and category-based colours. Use Undo to revert.',

  // Furniture sets
  setsTitle: '📦 Furniture Sets',
  setTooSmall: 'The room is too small for this set',
  roomTooSmall: 'Room too small',
  deleteSetNamed: 'Delete set "{name}"',
  deleteSetHint: 'Delete this saved set',
  yourSets: 'Your sets',
  deleteSetTitle: 'Delete set “{name}”?',
  deleteSetBody: 'Saved sets are kept in this browser only, so this can’t be undone.',
  unreadableSets: (p: MessageParams) =>
    counted(
      p,
      '{count} saved set couldn’t be read — kept in storage, not deleted.',
      '{count} saved sets couldn’t be read — kept in storage, not deleted.'
    ),
  setsHelp: 'Select two or more items and use “Save as set” on the selection chip to add your own.',

  // Room stamp
  roomStamp: 'Room Stamp',
  widthLetter: 'W',
  width: 'Width',
  depthLetter: 'D',
  depth: 'Depth',
  cancelStamp: 'Cancel Stamp',
  stampRoom: 'Stamp Room',
} as const;
