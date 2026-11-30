import {
  BACKUP_FAILURE_TEXT,
  describeRestore,
  parseBackup,
  restoreBackup,
  storeBackupPlanImages,
  summarizeBackup,
  type BackupSummary,
} from './backup';
import { askConfirm } from './confirm-dialog';
import { createChannel, notify } from './editor-notices';
import { t } from './i18n';
import { listPlain } from './message-lists';
import type { RoomLayout } from './types';

/**
 * Restoring a backup file, from Storage & backup's Restore button or a file
 * dropped on the page (#934): one question, one add-only restore
 * (lib/backup.ts), one notice.
 */

const restored = createChannel<void>();

/**
 * Calls `listener` after a backup restored anything: the storage meter and
 * the saved-layout lists re-read, whichever way the file came in (#934).
 */
export function subscribeBackupRestored(listener: () => void): () => void {
  return restored.subscribe(listener);
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** What a backup holds, leaving out the parts it has none of. */
export function describeContents(summary: BackupSummary): string {
  const parts = [
    summary.hasHouse ? t('storage.contentsHouse') : null,
    summary.library > 0 ? t('storage.countSavedLayouts', { count: summary.library }) : null,
    summary.restorePoints > 0 ? t('storage.countRestorePoints', { count: summary.restorePoints }) : null,
    summary.keptVersions > 0 ? t('storage.countKeptVersions', { count: summary.keptVersions }) : null,
    summary.received > 0 ? t('storage.countReceivedHouses', { count: summary.received }) : null,
    summary.customSets > 0 ? t('storage.countCustomSets', { count: summary.customSets }) : null,
    summary.career !== undefined ? t('careerProgress.backupHoldsCareer', { count: summary.career }) : null,
  ].filter((part): part is string => part !== null);
  const held = parts.length > 0 ? listPlain(parts) : t('storage.contentsOnlySettings');
  return summary.invalid > 0 ? t('storage.contentsUnreadable', { held, count: summary.invalid }) : held;
}

/**
 * Asks, then restores the backup in `text`. `current` is read after the
 * answer, so the house on screen then is the one kept. Resolves true when
 * anything was restored.
 */
export async function offerBackupRestore(text: string, fileName: string, current: () => RoomLayout): Promise<boolean> {
  const parsed = parseBackup(text);
  if (!parsed.ok) {
    notify(BACKUP_FAILURE_TEXT[parsed.reason], 'error');
    return false;
  }
  const ok = await askConfirm({
    title: t('storage.restoreTitle', { file: fileName }),
    body: t('storage.restoreBody', { contents: describeContents(summarizeBackup(parsed.bundle)) }),
    confirmLabel: t('storage.restoreConfirm'),
  });
  if (!ok) return false;
  // Its floor-plan images into the image store first (#936).
  await storeBackupPlanImages(parsed.bundle);
  const report = restoreBackup(parsed.bundle, current());
  const missed =
    report.invalid > 0 ||
    report.skipped.received.length > 0 ||
    report.skipped.customSets + report.skipped.restorePoints + report.skipped.keptVersions + report.skipped.recoveryCopies > 0;
  notify(describeRestore(report), report.failed.length > 0 ? 'error' : missed ? 'info' : 'success');
  restored.emit(undefined);
  return true;
}
