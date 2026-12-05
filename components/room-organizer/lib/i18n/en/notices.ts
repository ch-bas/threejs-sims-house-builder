/** Notices, confirm dialogs and errors raised by the editor hooks (#1040). */
import type { MessageParams } from '../core';

export const notices = {
  // hooks/use-import-export.ts
  screenshotFailed: 'Could not export the screenshot — the image failed to encode.',
  glbFailed: 'GLB export failed.',
  shareFileButton: 'Share file',
  downloadFileButton: 'Download file',
  shareFileName: 'Share the house as a file',
  downloadFileName: 'Download the house as a file',
  houseFileSent: 'House file sent.',
  tooLargeShareFile: 'This layout is too large to fit in a share link. Share it as a file instead.',
  tooLargeDownloadFile: 'This layout is too large to fit in a share link. Download it as a file and send that instead.',
  linkSent: 'Share link sent.',
  linkSentPlanLeftOut: 'Share link sent. The floor-plan image was left out to keep it short; the file keeps it.',
  linkCopied: 'Share link copied to clipboard.',
  linkCopiedPlanLeftOut: 'Share link copied to clipboard. The floor-plan image was left out to keep it short; the file keeps it.',
  copyLink: 'Copy this share link:',
  shareAction: 'Share',
  shareActionName: 'Share this link',
  importFailedBecause: 'Import failed: {reason}',
  importFailed: 'Failed to import layout. Please check the file format.',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: 'Replace your current house with {incoming}?',
  templateLabel: '{name} template',
  sellBackNote: ' With the hard budget on, the furniture sells back at {rate}%.',
  sellBackNoteOff: ' With the hard budget off, furniture that stood when it went off still sells back at {rate}%, booked for when it comes back on.',
  replaceTitleNamed: 'Replace your current house with “{name}”?',
  replaceTitleNamedFrom: 'Replace your current house with “{name}” from {time}?',
  replaceTitleRestorePoint: 'Replace your current house with the restore point from {time}?',
  replaceTitleRecovered: 'Replace your current house with the recovered copy?',
  replaceTitleImported: 'Replace your current house with the imported “{name}”?',
  replaceTitleTemplate: 'Replace your current house with the {template} template?',
  replaceTitleChallenge: 'Replace your current house with the {challenge} challenge?',
  replaceBody: 'Undo restores it, and it is kept in Manage → Saved Layouts → History.{note}',
  replaceBodyOpening: 'Your saved house is still opening. It is kept in Manage → Saved Layouts → History.{note}',
  replaceConfirm: 'Replace',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'The furniture it replaced sold back at {rate}%: {amount} written off.',
  templateBookedLater: 'The furniture it replaced sold back at {rate}%: {amount} booked for when the hard budget is back on.',
  challengeFundsNote: " The challenge brings its own funds, {funds}, with the hard budget on; this house's funds come back with it.",

  // hooks/use-house-loading.ts
  sharedHouseName: 'the shared house',
  keptTourCopy: 'Kept a copy of “{name}”: it saves here now.',
  keptTourCopyAside:
    'Kept a copy of “{name}”: it saves here now. Your previous house is kept as a recovered copy in Manage → Saved Layouts → History.',

  // hooks/use-layout-persistence.ts
  openingHouseKept: 'Your saved house was still opening, so a copy of it is kept in Manage → Saved Layouts → History.',
  editsWhileOpening: 'Your saved house finished opening, so changes made while it loaded weren’t kept.',
  noRoomToKeepYours:
    'No room to keep a copy of your own house first, so nothing was changed. Free space in Manage → Storage (Build your own opens your house), then open the link again.',
  copyNotSavedQuota: 'Storage full: the copy couldn’t be saved, so nothing was changed. Free space in Manage → Storage, then open the link again.',
  copyNotSavedBlocked: 'This browser blocks site storage, so a copy can’t be kept here. Nothing was changed.',
  copyNotSavedUnknown: 'The copy couldn’t be saved, so nothing was changed. Try again in a moment.',
  copyNotSavedNewer:
    'A newer version of the editor saved your house, so this one didn’t replace it. Choose Save here anyway when asked (or under the save status), then keep the copy again.',
  savedHouseUnreadable: 'Your saved house couldn’t be opened, so a copy was kept in Manage → Saved Layouts → History.',
  openedWithoutPlan: 'The house opened without its floor plan. {reason}',
  sharedHouseCrashed: 'The shared house hit an error and couldn’t be shown, so your own house is open.',
  sharedLinkTooLarge: 'This shared link is far larger than any house, so it was not opened. Your own house is unchanged.',
  shareFailedOwnUnchanged: '{reason} Your own house is unchanged.',

  // hooks/use-update-prompt.ts
  updateNewer: 'A new version is ready',
  updateStale: 'This tab is on an older version',
  updateReload: 'Reload',
  updateActionName: 'Reload to open the new version',
  updateNotSaved: 'Your latest change isn’t saved yet, so the page wasn’t reloaded. Check the save status, then try again.',
  updateNewerSaved:
    'Another tab saved a newer version of your house, so the page wasn’t reloaded. Choose Save here anyway, or reload that tab first.',
  updateStuck: 'The new version didn’t start, so nothing was changed. Try Reload again in a moment.',
  updateNotNow: 'Finish what you’re doing first, then reload to update.',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'Couldn’t load the AR model maker. Check your connection and try again.',
  arModelFailed: 'Couldn’t make the AR model of this house.',

  // hooks/use-photo-mode.ts
  photoFailed: 'Could not save the photo — the image failed to encode.',
  albumFullTitle: 'The album keeps {cap} photos of each house',
  albumFullBody: (p: MessageParams): string =>
    p.count === 1 ? 'Keeping this one removes the oldest photo.' : `Keeping this one removes the ${p.count} oldest photos.`,
  albumFullConfirm: 'Keep and remove',
  albumFullKeepsFirst: 'The house’s first photo always stays, for Before / after.',

  // hooks/use-selection-actions.ts
  setStorageFull: 'Could not save the set — browser storage is full.',
  setSaved: 'Saved “{name}” to Furniture Sets.',

  // hooks/use-room-transfer.ts
  roomCopied: 'Copied {name}: Paste room puts it on any storey.',

  // hooks/use-backup-reminder.ts
  backupFailed: 'Couldn’t write the backup file. Nothing was recorded as backed up.',
  backupLeftOut: (p: MessageParams): string =>
    p.count === 1
      ? '1 saved layout couldn’t be read and is not in the backup. It stays in this browser.'
      : `${p.count} saved layouts couldn’t be read and are not in the backup. They stay in this browser.`,
  backUp: 'Back up',
  backUpName: 'Back up all houses to a file',

  // hooks/use-file-drop.ts
  fileStillOpening: 'A file is still opening.',
  fileUnreadable: 'Couldn’t read that file.',

  // hooks/use-three-scene.ts
  engineFailed: 'Failed to load 3D engine.',
  noWebgl: 'WebGL is not supported in your environment. Please enable hardware acceleration or use a different browser.',
  rendererFailed: 'Failed to initialise WebGL renderer.',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: 'This {price} purchase puts you over the {budget} budget. Place it anyway?',
  overBudgetRun: 'These {count} pieces cost {price} and put you over the {budget} budget. Lay them anyway?',
  placeAnyway: 'Place it anyway',
  layAnyway: 'Lay them anyway',
  surpriseReplaceTitle: 'Replace the furniture on this floor with a surprise layout?',
  surpriseReplaceBody: 'Walls, stairs and the garden stay. Undo brings the furniture back.',
  surpriseMe: 'Surprise me',
  overBudgetSurprise: 'This {price} surprise puts you over the {budget} budget. Place it anyway?',
  surpriseHouseChanged: 'The house changed while you were asked, so nothing was replaced. Try Surprise me again.',

  // lib/saved-by.ts
  newerSaveTitle: 'This house was last saved by version {stamp}, newer than this one ({current}).',
  newerSaveBody: 'Saving here can drop details only the newer version knows.',
  newerSaveBodyReload: 'Saving here can drop details only the newer version knows. A newer version is ready: reloading the page opens it.',
  saveHereAnyway: 'Save here anyway',
  notNow: 'Not now',
  newerLibraryNote: 'It was saved by a newer version ({savedBy}) than this one ({current}), so details only that version knows may be missing.',
} as const;
