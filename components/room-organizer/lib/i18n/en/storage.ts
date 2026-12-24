/** Notices about saving, backups, the library, history and share links (#1040). */
import { type MessageParams, plural } from '../core';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

const savedLayouts = (count: number): string => plural(count, { one: '{count} saved layout', other: '{count} saved layouts' });
const restorePoints = (count: number): string => plural(count, { one: '{count} restore point', other: '{count} restore points' });
const keptVersions = (count: number): string => plural(count, { one: '{count} kept version', other: '{count} kept versions' });
const recoveryCopies = (count: number): string => plural(count, { one: '{count} recovery copy', other: '{count} recovery copies' });
const receivedHouses = (count: number): string => plural(count, { one: '{count} received house', other: '{count} received houses' });
const customSets = (count: number): string => plural(count, { one: '{count} custom set', other: '{count} custom sets' });
const parts = (count: number): string => plural(count, { one: '{count} part', other: '{count} parts' });
const wasWere = (count: number): string => (count === 1 ? 'was' : 'were');

export const storage = {
  // lib/backup-file.ts: what a backup holds, and the restore question
  countSavedLayouts: (p: MessageParams) => savedLayouts(n(p)),
  countRestorePoints: (p: MessageParams) => restorePoints(n(p)),
  countKeptVersions: (p: MessageParams) => keptVersions(n(p)),
  countRecoveryCopies: (p: MessageParams) => recoveryCopies(n(p)),
  countReceivedHouses: (p: MessageParams) => receivedHouses(n(p)),
  countCustomSets: (p: MessageParams) => customSets(n(p)),
  countSettings: (p: MessageParams) => plural(n(p), { one: '{count} setting', other: '{count} settings' }),
  contentsHouse: 'a house',
  contentsOnlySettings: 'only settings',
  contentsUnreadable: (p: MessageParams) => `${String(p.held)}; ${parts(n(p))} can’t be read`,
  restoreTitle: 'Restore from “{file}”?',
  restoreBody:
    'It holds {contents}. Restoring adds what this browser lacks and never replaces or deletes your houses, sets or settings; the open house stays as it is. Older restore points may give way to make room.',
  restoreConfirm: 'Restore',

  // lib/backup.ts: backups that can't be read, and what a restore did
  planImagesNotInBackup:
    'The backup was downloaded, but a floor-plan image couldn’t be read from this browser’s storage, so the file names it without holding it. Reload and back up again; until then this backup isn’t counted.',
  backupNotJson: 'This file isn’t a backup — it isn’t JSON.',
  backupNotOurs: 'This file isn’t a backup made by this editor. To open a single house, use Import in Layout actions.',
  backupNewerVersion: 'This backup was made by a newer version of the editor. Reload to update, then try again.',
  failedReceivedHouses: 'received houses',
  failedCustomSets: 'custom sets',
  failedSavedLayout: 'saved layout “{name}”',
  failedRecoveryCopy: 'a recovery copy',
  failedSetting: 'a setting',
  quotedName: '“{name}”',
  skippedReceived: (p: MessageParams) => `${receivedHouses(n(p))} (${String(p.names)}): the board is full`,
  skippedCustomSets: (p: MessageParams) => `${customSets(n(p))}: the sets are full`,
  skippedCareer: 'your architect career: a Replace keeps this browser’s',
  skippedModeHouse: 'the other mode’s house: a Replace keeps this browser’s',
  skippedRestorePoints: (p: MessageParams) => `${restorePoints(n(p))}: no room beside yours`,
  skippedKeptVersions: (p: MessageParams) => `${keptVersions(n(p))}: no room beside yours`,
  skippedRecoveryCopies: (p: MessageParams) => `${recoveryCopies(n(p))}: no room beside yours`,
  restoreAdded: 'Added {list}.',
  restoreNothingNew: 'Nothing new to add — this browser already holds everything in the backup.',
  restoreNothingAdded: 'Nothing was added.',
  restoreNotAdded: 'Not added: {list}.',
  restoreDidntFit: 'Didn’t fit in browser storage: {list}.',
  restoreInvalid: (p: MessageParams) => `${parts(n(p))} of the file couldn’t be read and ${wasWere(n(p))} left out.`,
  restoreDropped: (p: MessageParams) =>
    `To make room, ${plural(n(p), { one: '{count} older restore point', other: '{count} older restore points' })} ${wasWere(n(p))} dropped; nothing else here was replaced or deleted.`,
  restoreNothingReplaced: 'Nothing here was replaced or deleted.',
  // lib/backup-file.ts: a Replace restore and its put-back (#707)
  planLibraryAdded: (p: MessageParams) => `${savedLayouts(n(p))} added`,
  planLibraryReplaced: (p: MessageParams) => `${savedLayouts(n(p))} overwritten`,
  planLibraryDeleted: (p: MessageParams) => `${savedLayouts(n(p))} deleted`,
  planLibraryUnlisted: (p: MessageParams) =>
    plural(n(p), { one: '{count} saved layout that can’t be listed deleted', other: '{count} saved layouts that can’t be listed deleted' }),
  planReceived: 'received houses: {before} → {after}',
  planCustomSets: 'custom sets: {before} → {after}',
  planSettings: (p: MessageParams) => plural(n(p), { one: '{count} setting changed', other: '{count} settings changed' }),
  planOnlyIndex: 'the list of saved layouts rewritten',
  replaceTitle: 'Replace with “{file}”?',
  replaceBody:
    'This browser’s saved layouts, received houses, custom sets and settings will match the backup: {changes}. The open house stays as it is, and restore points, kept versions and recovery copies are kept. A safety copy of everything replaced or deleted is taken first; Undo replace in Storage & backup puts it back.',
  replaceConfirm: 'Replace',
  replaceNothing: 'This browser already matches “{file}”: nothing to replace.',
  replaceDone: 'Replaced: {changes}. Undo replace in Storage & backup puts back what was here.',
  replaceDoneNoUndo: 'Replaced: {changes}.',
  replaceChanged: 'Nothing was replaced: this browser’s storage changed after the question. Try again.',
  replaceNoVault: 'Nothing was replaced: this browser couldn’t keep a safety copy first. Use Restore to add what’s missing instead.',
  replaceQuota:
    'Nothing was replaced: the backup doesn’t fit in browser storage, and a Replace never drops restore points to make room. Delete some in Storage & backup, or use Restore to add what’s missing.',
  replaceAutosaveRoom: 'Nothing was replaced: it would leave no room for autosave, so the house you are editing would stop saving.',
  replaceBlocked: 'Nothing was replaced: this browser is blocking site storage.',
  replaceUnknown: 'Nothing was replaced: browser storage refused a write.',
  replaceNotRestored:
    'Browser storage refused a write part-way, and not everything could be put back at once. Undo replace in Storage & backup puts back what was here.',
  putBackTitle: 'Undo the Replace made {age}?',
  putBackAgainTitle: 'Undo the put-back made {age}?',
  putBackBody: 'This browser goes back to what it held before: {changes}. A safety copy of what is here now is taken first.',
  putBackConfirm: 'Put back',
  putBackNothing: 'This browser already holds what the safety copy holds: nothing to put back.',
  putBackDone: 'Put back: {changes}.',
  putBackUnreadable: 'The safety copy can’t be read, so nothing was put back.',

  // lib/backup-reminder.ts
  reminderNever: 'Your houses are only in this browser. A backup file keeps a copy if it clears its data.',
  reminderLast: 'Your last backup was {age}. Back up to keep your latest changes.',
  reminderHomeScreen: 'Add to Home Screen keeps your houses from being cleared.',

  // lib/library.ts: a library save that didn't happen
  libraryRemedy: (p: MessageParams) => {
    const ways = [
      p.kept ? 'unpin a kept version in History' : null,
      p.layouts ? 'delete some saved layouts' : null,
      p.image ? 'remove the floor-plan image' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} or ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toUpperCase()}${listed.slice(1)}, and try again.`
      : 'Free some space in Storage & backup and try again.';
  },
  librarySaveAutosaveRoom:
    'This copy was not saved: it would leave no room for autosave, so the house you are editing would stop saving. {remedy}',
  librarySaveQuota: 'Could not save the layout — browser storage is full. {remedy}',
  librarySaveBlocked: 'Could not save the layout — this browser is blocking site storage.',
  librarySaveUnknown: 'Could not save the layout — browser storage refused it.',

  // lib/persistence.ts: a load that left something out, and what a save evicted
  trimmedOverCap: (p: MessageParams) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const counted = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`;
    const capped = [
      items > 0 ? counted(items, 'item') : null,
      walls > 0 ? counted(walls, 'wall') : null,
      zones > 0 ? counted(zones, 'zone') : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} and ${capped[capped.length - 1]}` : capped[0];
    return `This house had more than the editor keeps on one floor, so ${what} ${items + walls + zones === 1 ? 'was' : 'were'} left out.`;
  },
  trimmedPorchDoors: (p: MessageParams) =>
    n(p) === 1 ? 'A second porch door was left out.' : `${n(p)} extra porch doors were left out.`,
  trimmedWalls: (p: MessageParams) =>
    n(p) === 1
      ? 'A wall with no length, or a second porch back wall, was left out.'
      : `${n(p)} walls with no length, or repeating the porch back wall, were left out.`,
  trimmedOriginalKept: 'The original is kept in Manage → Saved Layouts → History.',
  keptVersionEvicted: 'A kept version, “{label}”, was removed so your house could be saved.',
  keptVersionsUnreadableEvicted: 'Unreadable kept versions were removed so your house could be saved.',
  downloadWithoutPlanImage:
    'The file names its floor-plan image without holding it: the image couldn’t be read from this browser’s storage. The house itself is all there.',

  // lib/version-history.ts: why a version couldn't be kept
  keepMissing: 'That restore point is gone: it was cleared to make room.',
  keepUnreadable: 'That restore point can’t be read, so it can’t be kept.',
  keepFull: '{limit} versions are kept already. Stop keeping one first.',
  keepTooBig: 'There’s no room to keep this version beside the others. Stop keeping one first.',
  keepAutosaveRoom: 'Keeping this version would leave your house no room to save. Free some space in Storage & backup first.',
  keepStorage: 'Couldn’t keep this version: the browser’s storage is full or blocked.',
  keepAlready: 'This version is kept already.',

  // lib/storage-meter.ts: the meter's rows
  tenantMain: 'Open house',
  tenantLibrary: 'Saved layouts',
  tenantRestorePoints: 'Restore points',
  tenantKeptVersions: 'Kept versions',
  tenantRecovery: 'Recovery copies',
  tenantPasteboard: 'Received houses',
  tenantCustomSets: 'Custom sets',
  tenantSettings: 'Settings',
  tenantOther: 'Other sites on this address',
  tenantAlbum: 'Photo album',
  albumPhotos: (p: MessageParams) => plural(n(p), { one: '{count} photo', other: '{count} photos' }, 'en'),
  albumApart: 'Kept in this browser’s database, outside the space above. Backups don’t include photos.',
  sweptBlobs: (p: MessageParams) => plural(n(p), { one: 'Cleared from the database: {count} unused image or model', other: 'Cleared from the database: {count} unused images and models' }, 'en'),

  // lib/plan-image-ref.ts
  planImageGone:
    'The floor-plan image is no longer in this browser’s storage (the browser may have cleared it). Restore a backup that has it, or upload it again.',
  planImageUnreadable:
    'The floor-plan image couldn’t be read from this browser’s storage just now. It stays saved with the house: reload to try again.',

  // lib/share.ts: a link that didn't open
  shareTooLarge: 'This link is far larger than any house, so it was not opened.',
  shareNewerVersion: 'This link was made by a newer version of the app, so it can’t be opened here. Reload the page to get the latest version.',
  shareUnreadable: 'This link is broken or incomplete — it may have been cut off when it was copied.',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'The file was saved without its floor-plan image, which couldn’t be read from this browser’s storage. Reload and export again.',

  // lib/blueprint.ts
  blueprintFailed: 'The blueprint couldn’t be drawn. Close some tabs and try again.',

  // lib/custom-sets.ts: a saved set's line in the sets list
  customSetDescription: (p: MessageParams) => `${n(p)} item${n(p) === 1 ? '' : 's'} · saved set`,

  // lib/view-options.ts: the sound tile
  soundEnable: 'Enable sounds',
  soundAddAmbience: 'Add ambience: rain, footsteps, birds and doors in EXPLORE',
  soundMute: 'Mute sounds and ambience',
  // lib/file-io.ts: why a file didn't open (inside importFailedBecause)
  fileTooLarge: 'This file is {size} MB, far larger than any house layout (the limit is {limit} MB), so it was not opened.',
  fileNotLayout: 'Invalid layout file: structure does not match the expected schema.',
} as const;
