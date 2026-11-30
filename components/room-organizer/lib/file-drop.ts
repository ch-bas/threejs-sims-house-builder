import { BACKUP_FORMAT } from './backup';
import { confirmOpen } from './confirm-dialog';
import { ENGLISH, t } from './i18n';

/**
 * A house file dropped anywhere on the page (#934). Without a page-wide drop
 * target the browser opened a dropped file itself, and the editor was lost.
 * Now a drag that carries files shows the drop overlay, every file drop is
 * caught, and a JSON file opens the way Import and Restore do: a house
 * through the import path, a backup through the add-only restore.
 */

/** Whether a drag carries files from outside the page (not the catalogue's own drag). */
export function dragHasFiles(types: readonly string[] | DOMStringList): boolean {
  return Array.prototype.includes.call(types, 'Files');
}

/** A file that may hold a house or a backup: JSON by type or by name. */
export function isJsonFile(file: { name: string; type: string }): boolean {
  return file.type === 'application/json' || /\.json$/i.test(file.name);
}

/**
 * Past this a file can't be a backup (they hold a browser's local storage,
 * a few MB), so it isn't read to find out; the import's own size check
 * refuses it with its usual reason.
 */
export const MAX_SNIFFED_FILE_BYTES = 32 * 1024 * 1024;

export type DroppedFileKind = 'backup' | 'house';

/** How much of a file too large to read whole is read to tell a backup (its format comes first). */
export const SNIFFED_HEADER_BYTES = 4096;

/** Whether the first bytes of a file are a backup's: its `format` key, as a backup writes it first. */
export function headerIsBackup(head: string): boolean {
  return new RegExp(`^\\s*\\{\\s*"format"\\s*:\\s*"${BACKUP_FORMAT}"`).test(head);
}

/** A backup bundle or, for anything else, a house to import (which validates it). */
export function droppedFileKind(text: string): DroppedFileKind {
  try {
    const json: unknown = JSON.parse(text);
    return typeof json === 'object' && json !== null && (json as { format?: unknown }).format === BACKUP_FORMAT ? 'backup' : 'house';
  } catch {
    return 'house';
  }
}

/** The English text, for tests comparing it; shown text is `t('refusals.closeDialogFirst')` (#1040). */
export const MODAL_OPEN_MESSAGE: string = ENGLISH.refusals.closeDialogFirst;

/**
 * Dialogs that hold the page. The drawer (an aside) is not one, and a dialog
 * marked `data-file-drop="open"` takes the file (the start chooser: a house
 * dropped on it answers it).
 */
const BLOCKING_DIALOGS =
  'div[role="dialog"][aria-modal="true"]:not([data-file-drop="open"]), [role="alertdialog"][aria-modal="true"]:not([data-file-drop="open"])';

/** Why no file can open now: a question waiting or a blocking dialog on the page. */
export function modalBlocksFiles(doc: Pick<Document, 'querySelector'> | null): string | null {
  if (confirmOpen()) return t('refusals.closeDialogFirst');
  return doc?.querySelector(BLOCKING_DIALOGS) ? t('refusals.closeDialogFirst') : null;
}

/**
 * Why files are refused, or null when the one JSON file can open. `how` says
 * how they came: dropped on the page, or opened with the installed app.
 */
export function dropRefusal(
  files: readonly { name: string; type: string }[],
  lockedReason: string | null,
  how: 'drop' | 'open' = 'drop'
): string | null {
  if (lockedReason) return lockedReason;
  if (files.length === 0) return null;
  const drop = how === 'drop';
  if (files.length > 1) return t(drop ? 'refusals.dropOneFile' : 'refusals.openOneFile');
  const [file] = files;
  if (file && !isJsonFile(file)) return t(drop ? 'refusals.dropNotHouseFile' : 'refusals.openNotHouseFile', { file: file.name });
  return null;
}
