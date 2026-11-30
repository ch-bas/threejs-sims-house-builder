import {
  BACKUP_FAILURE_TEXT,
  describeRestore,
  parseBackup,
  restoreBackup,
  storeBackupPlanImages,
  summarizeBackup,
  type BackupSummary,
} from './backup';
import {
  commitPlan,
  planPutBack,
  planReplace,
  recoveryRecordFor,
  parseRecoveryRecord,
  samePlan,
  type CommitFailure,
  type ReplaceChanges,
  type ReplacePlan,
  type ReplaceRecoveryRecord,
} from './backup-replace';
import { askConfirm } from './confirm-dialog';
import { signalCustomSetsChanged } from './custom-sets';
import { createChannel, notify } from './editor-notices';
import { formatAge } from './format';
import { t } from './i18n';
import { listPlain, listSemicolon, sentences } from './message-lists';
import { localStorageOrNull } from './persistence';
import { MAX_REPLACE_RECOVERY_RECORDS, recoveryVault, type RecoveryVault } from './replace-recovery';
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

// --- #707 Replace restore ---

/** What a plan changes, in words: "2 saved layouts added; received houses: 3 → 1". */
export function describeChanges(changes: ReplaceChanges): string {
  const parts = [
    changes.libraryAdded > 0 ? t('storage.planLibraryAdded', { count: changes.libraryAdded }) : null,
    changes.libraryReplaced > 0 ? t('storage.planLibraryReplaced', { count: changes.libraryReplaced }) : null,
    changes.libraryDeleted > 0 ? t('storage.planLibraryDeleted', { count: changes.libraryDeleted }) : null,
    changes.libraryUnlisted > 0 ? t('storage.planLibraryUnlisted', { count: changes.libraryUnlisted }) : null,
    changes.received ? t('storage.planReceived', changes.received) : null,
    changes.customSets ? t('storage.planCustomSets', changes.customSets) : null,
    changes.settings > 0 ? t('storage.planSettings', { count: changes.settings }) : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? listSemicolon(parts) : t('storage.planOnlyIndex');
}

/** What the backup holds that a Replace leaves out, as a sentence, or null. */
function leftOutText(plan: ReplacePlan): string | null {
  const left: string[] = [];
  const { received, customSets } = plan.skipped;
  if (received.length > 0) {
    left.push(t('storage.skippedReceived', { count: received.length, names: listPlain(received.map((name) => t('storage.quotedName', { name }))) }));
  }
  if (customSets > 0) left.push(t('storage.skippedCustomSets', { count: customSets }));
  const lines = [
    left.length > 0 ? t('storage.restoreNotAdded', { list: listSemicolon(left) }) : null,
    plan.invalid > 0 ? t('storage.restoreInvalid', { count: plan.invalid }) : null,
  ].filter((line): line is string => line !== null);
  return lines.length > 0 ? sentences(lines) : null;
}

const FAILURE_KEYS: Readonly<Record<CommitFailure | 'vault', Parameters<typeof t>[0]>> = {
  changed: 'storage.replaceChanged',
  vault: 'storage.replaceNoVault',
  quota: 'storage.replaceQuota',
  'autosave-room': 'storage.replaceAutosaveRoom',
  blocked: 'storage.replaceBlocked',
  unknown: 'storage.replaceUnknown',
};

type Committed = { ok: true; record: ReplaceRecoveryRecord } | { ok: false; reason: CommitFailure | 'vault'; restored: boolean };

/**
 * The recovery copy, then the commit (#707). Nothing is written to
 * localStorage before the copy is stored and read back; a commit that fails
 * puts every key back and the copy goes, since nothing changed. One that
 * couldn't put everything back keeps the copy: it is the way back.
 */
async function commitWithRecovery(
  plan: ReplacePlan,
  kind: ReplaceRecoveryRecord['kind'],
  storage: Storage,
  vault: RecoveryVault,
  current: (() => RoomLayout) | null
): Promise<Committed> {
  const record = recoveryRecordFor(plan, kind);
  // A copy that couldn't be read back as one is no way back: no Replace.
  if (parseRecoveryRecord(JSON.parse(JSON.stringify(record))) === null) return { ok: false, reason: 'vault', restored: true };
  if (!(await vault.put(record))) return { ok: false, reason: 'vault', restored: true };
  // Synchronous from here: no other code of this page runs between the check and the last write.
  const outcome = commitPlan(plan, storage, current ? { current: current() } : {});
  if (!outcome.ok && outcome.restored) {
    // Nothing changed: the copy has nothing to put back.
    await vault.remove(record.id);
    return outcome;
  }
  // Storage changed (all of the plan, or part of it): from now on the copy is offered.
  await vault.markCommitted(record.id);
  await vault.prune(MAX_REPLACE_RECOVERY_RECORDS, record.id);
  return outcome.ok ? { ok: true, record } : outcome;
}

function tellFailure(reason: CommitFailure | 'vault', restored: boolean): void {
  notify(restored ? t(FAILURE_KEYS[reason]) : t('storage.replaceNotRestored'), 'error');
}

function afterChange(): void {
  signalCustomSetsChanged();
  restored.emit(undefined);
}

/**
 * Asks, then makes this browser's saved layouts, received houses, custom
 * sets and settings match the backup in `text` (#707). The question shows
 * the plan's exact counts; the plan is made again after the answer and must
 * be the same plan over the same stored values, or nothing is written.
 * Resolves true when anything changed.
 */
export async function offerBackupReplace(text: string, fileName: string, current: () => RoomLayout): Promise<boolean> {
  const parsed = parseBackup(text);
  if (!parsed.ok) {
    notify(BACKUP_FAILURE_TEXT[parsed.reason], 'error');
    return false;
  }
  const storage = localStorageOrNull();
  const vault = recoveryVault();
  if (!storage) {
    notify(t('storage.replaceBlocked'), 'error');
    return false;
  }
  if (!vault) {
    notify(t('storage.replaceNoVault'), 'error');
    return false;
  }
  // The backup's floor-plan images into the image store before the first
  // plan (#936): a library house stored by ref then compares as the same
  // house in the question and in the commit alike.
  await storeBackupPlanImages(parsed.bundle);
  // One clock for both plans: the backup's open house is dated the same.
  const now = Date.now();
  const asked = planReplace(parsed.bundle, current(), storage, { now });
  if (asked.ops.length === 0) {
    notify(sentences([t('storage.replaceNothing', { file: fileName }), leftOutText(asked)].filter((line): line is string => line !== null)), 'info');
    return false;
  }
  const ok = await askConfirm({
    title: t('storage.replaceTitle', { file: fileName }),
    body: t('storage.replaceBody', { changes: describeChanges(asked.changes) }),
    confirmLabel: t('storage.replaceConfirm'),
    danger: true,
  });
  if (!ok) return false;
  const plan = planReplace(parsed.bundle, current(), storage, { now });
  if (!samePlan(asked, plan)) {
    notify(t('storage.replaceChanged'), 'error');
    return false;
  }
  const outcome = await commitWithRecovery(plan, 'replace', storage, vault, current);
  if (!outcome.ok) {
    tellFailure(outcome.reason, outcome.restored);
    if (!outcome.restored) afterChange();
    return false;
  }
  const left = leftOutText(plan);
  notify(
    sentences([t('storage.replaceDone', { changes: describeChanges(plan.changes) }), left].filter((line): line is string => line !== null)),
    left ? 'info' : 'success'
  );
  afterChange();
  return true;
}

/** The newest recovery copy a Replace left, for Storage & backup's Undo button. */
export async function latestReplaceRecovery(): Promise<Pick<ReplaceRecoveryRecord, 'id' | 'takenAt' | 'kind'> | null> {
  const record = await (recoveryVault()?.latest() ?? Promise.resolve(null));
  return record ? { id: record.id, takenAt: record.takenAt, kind: record.kind } : null;
}

/**
 * Asks, then puts back what the newest recovery copy holds: the state before
 * the last Replace (or before the last put-back). It takes a recovery copy of
 * its own first, so whatever changed since is kept too.
 */
export async function offerPutBack(): Promise<boolean> {
  const storage = localStorageOrNull();
  const vault = recoveryVault();
  if (!storage || !vault) {
    notify(t(storage ? 'storage.replaceNoVault' : 'storage.replaceBlocked'), 'error');
    return false;
  }
  const record = await vault.latest();
  if (!record) return false;
  const asked = planPutBack(record, storage);
  if (asked.ops.length === 0) {
    await vault.remove(record.id);
    notify(t('storage.putBackNothing'), 'info');
    afterChange();
    return false;
  }
  const age = formatAge(Math.max(0, Date.now() - record.takenAt));
  const ok = await askConfirm({
    title: t(record.kind === 'replace' ? 'storage.putBackTitle' : 'storage.putBackAgainTitle', { age }),
    body: t('storage.putBackBody', { changes: describeChanges(asked.changes) }),
    confirmLabel: t('storage.putBackConfirm'),
    danger: true,
  });
  if (!ok) return false;
  const plan = planPutBack(record, storage);
  if (!samePlan(asked, plan)) {
    notify(t('storage.replaceChanged'), 'error');
    return false;
  }
  // No room check against the open house: a put-back returns storage to a
  // state it held, and refusing it would strand the way back.
  const outcome = await commitWithRecovery(plan, 'put-back', storage, vault, null);
  if (!outcome.ok) {
    tellFailure(outcome.reason, outcome.restored);
    if (!outcome.restored) afterChange();
    return false;
  }
  // Used up: its own copy, of what was here, is now the newest.
  await vault.remove(record.id);
  notify(t('storage.putBackDone', { changes: describeChanges(plan.changes) }), 'success');
  afterChange();
  return true;
}
// --- end #707 ---
