'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { backUpFromClick } from '../hooks/use-backup-reminder';
import { NOT_WHILE_EXPLORING, useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { browserStorageManager } from '../hooks/use-storage-persist';
import { offerBackupRestore, subscribeBackupRestored } from '../lib/backup-file';
import { queryPersistence, readStorageCare, setBackupReminders, subscribeStorageCare, type StorageCare } from '../lib/backup-reminder';
import { askConfirm } from '../lib/confirm-dialog';
import { subscribeCustomSets } from '../lib/custom-sets';
import { notify } from '../lib/editor-notices';
import { formatAge } from '../lib/format';
import { deleteNamedLayout, listSavedLayouts, subscribeLibrary } from '../lib/library';
import { localStorageOrNull } from '../lib/persistence';
import {
  STORAGE_QUOTA_CHARS,
  STORAGE_TENANTS,
  TENANT_LABELS,
  formatStorageSize,
  measureStorage,
  type StorageTenant,
  type StorageUsage,
} from '../lib/storage-meter';
import { clearSnapshots, subscribeSnapshots } from '../lib/version-history';
import { buildSiteCode, loadUsageCountChoice, saveUsageCountChoice, subscribeUsageCountChoice } from '../lib/visit-count';
import type { RoomLayout } from '../lib/types';

export interface StoragePanelProps {
  currentLayout: RoomLayout;
  /** The library changed behind the Saved Layouts panel's back. */
  onStorageChanged(): void;
}

/** Meter colours per tenant; `other` stays grey — it isn't ours to free. */
const TENANT_COLOURS: Record<StorageTenant, string> = {
  main: 'bg-emerald-500',
  library: 'bg-sky-500',
  restorePoints: 'bg-violet-500',
  keptVersions: 'bg-indigo-400',
  recovery: 'bg-amber-500',
  pasteboard: 'bg-pink-500',
  customSets: 'bg-teal-500',
  settings: 'bg-slate-400',
  other: 'bg-zinc-300',
};

const readUsageCountChoice = (): boolean => loadUsageCountChoice();
const countOnByDefault = (): boolean => true;

/** The autosave is debounced; measuring sooner would show the save before it. */
const REMEASURE_AFTER_EDIT_MS = 2_000;

export function StoragePanel({ currentLayout, onStorageChanged }: StoragePanelProps): JSX.Element {
  const exploring = useExploring();
  const editHint = exploring ? NOT_WHILE_EXPLORING : undefined;
  const [usage, setUsage] = useState<StorageUsage>(() => measureStorage(null));
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Whether the browser keeps this site's storage (#928); null where it can't say.
  const [kept, setKept] = useState<boolean | null>(null);
  const [care, setCare] = useState<StorageCare>(() => readStorageCare());
  // The anonymous visit count's switch (#1037), per device; none in a build without a counter.
  const counted = useSyncExternalStore(subscribeUsageCountChoice, readUsageCountChoice, countOnByDefault);
  const [hasCounter] = useState(() => buildSiteCode() !== null);

  useEffect(() => {
    let live = true;
    const read = (): void => {
      setCare(readStorageCare());
      void queryPersistence(browserStorageManager()).then((answer) => {
        if (live) setKept(answer);
      });
    };
    read();
    const unsubscribe = subscribeStorageCare(read);
    return () => {
      live = false;
      unsubscribe();
    };
  }, []);

  const measure = useCallback(() => {
    setUsage(measureStorage(localStorageOrNull()));
    setNames(new Map(listSavedLayouts().map((entry) => [entry.id, entry.name])));
  }, []);

  useEffect(() => {
    measure();
    const onStorage = (): void => measure();
    window.addEventListener('storage', onStorage);
    const unsubscribeSnapshots = subscribeSnapshots(measure);
    const unsubscribeSets = subscribeCustomSets(measure);
    const unsubscribeLibrary = subscribeLibrary(measure);
    // A backup dropped on the page (#934) restores settings and sets too.
    const unsubscribeRestored = subscribeBackupRestored(measure);
    return () => {
      window.removeEventListener('storage', onStorage);
      unsubscribeSnapshots();
      unsubscribeSets();
      unsubscribeLibrary();
      unsubscribeRestored();
    };
  }, [measure]);

  useEffect(() => {
    const timer = window.setTimeout(measure, REMEASURE_AFTER_EDIT_MS);
    return () => window.clearTimeout(timer);
  }, [currentLayout, measure]);

  const changed = (): void => {
    measure();
    onStorageChanged();
  };

  const handleClearRestorePoints = async (): Promise<void> => {
    const ok = await askConfirm({
      title: 'Delete every restore point?',
      body: 'Saved layouts and the open house are kept.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    clearSnapshots();
    changed();
    notify('Restore points deleted.', 'success');
  };

  const handleDeleteLibraryHouse = async (slot: string): Promise<void> => {
    const name = names.get(slot) ?? slot;
    const ok = await askConfirm({
      title: `Delete the saved layout “${name}”?`,
      body: 'This can’t be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    if (deleteNamedLayout(slot)) notify(`Deleted “${name}”.`, 'success');
    else notify(`Couldn’t delete “${name}”.`, 'error');
    changed();
  };

  // #928: shared with the backup reminder's Back up button.
  const handleBackup = (): void => backUpFromClick(currentLayout);

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void file.text().then(
      async (text) => {
        // The house on screen after the answer, not when it asked.
        if (await offerBackupRestore(text, file.name, () => layoutStore.getState().layout)) changed();
      },
      () => notify('Couldn’t read that file.', 'error')
    );
  };

  const used = usage.total;
  const fill = Math.min(1, used / STORAGE_QUOTA_CHARS);
  const restorePointChars = usage.byTenant.restorePoints;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">💽 Storage &amp; backup</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            {formatStorageSize(used)} of about {formatStorageSize(STORAGE_QUOTA_CHARS)} used in this browser
          </p>
          <div
            role="meter"
            aria-label="Browser storage used"
            aria-valuemin={0}
            aria-valuemax={STORAGE_QUOTA_CHARS}
            aria-valuenow={used}
            aria-valuetext={`${formatStorageSize(used)} of about ${formatStorageSize(STORAGE_QUOTA_CHARS)}`}
            className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            {STORAGE_TENANTS.map((tenant) =>
              usage.byTenant[tenant] > 0 ? (
                <div
                  key={tenant}
                  className={TENANT_COLOURS[tenant]}
                  // At least a sliver, so a small part still shows on the bar.
                  style={{ width: `${(usage.byTenant[tenant] / Math.max(used, STORAGE_QUOTA_CHARS)) * 100}%`, minWidth: 2 }}
                />
              ) : null
            )}
          </div>
          {fill > 0.85 && (
            <p className="text-xs text-red-600">Storage is nearly full — saves may start failing. Free some space below.</p>
          )}
        </div>

        <ul className="space-y-1 text-xs" aria-label="Storage by part">
          {STORAGE_TENANTS.filter((tenant) => usage.byTenant[tenant] > 0).map((tenant) => (
            <li key={tenant} className="flex items-center gap-2">
              <span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-full ${TENANT_COLOURS[tenant]}`} />
              <span className="flex-1">{TENANT_LABELS[tenant]}</span>
              <span className="tabular-nums text-muted-foreground">{formatStorageSize(usage.byTenant[tenant])}</span>
            </li>
          ))}
        </ul>

        {usage.libraryHouses.length > 0 && (
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Saved layouts</p>
            <ul className="space-y-1 text-xs">
              {usage.libraryHouses.map(({ slot, chars }) => (
                <li key={slot} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate" title={names.get(slot) ?? slot}>
                    {names.get(slot) ?? slot}
                  </span>
                  <span className="tabular-nums text-muted-foreground">{formatStorageSize(chars)}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 min-w-8 px-2 text-xs"
                    aria-label={`Delete saved layout ${names.get(slot) ?? slot}`}
                    disabled={exploring}
                    title={editHint ?? 'Delete this saved layout…'}
                    onClick={() => void handleDeleteLibraryHouse(slot)}
                  >
                    🗑
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <Button
          variant="outline"
          size="sm"
          className="w-full text-xs"
          disabled={restorePointChars === 0 || exploring}
          title={editHint}
          onClick={() => void handleClearRestorePoints()}
        >
          🧹 Delete all restore points{restorePointChars > 0 ? ` (${formatStorageSize(restorePointChars)})` : ''}
        </Button>

        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Backup</p>
          <div className="space-y-0.5 text-xs text-muted-foreground" data-testid="storage-care">
            {kept !== null && (
              <p title={kept ? undefined : 'The browser may clear this site’s data when space runs low, or after weeks without a visit. A backup file keeps a copy.'}>
                {kept ? 'Kept by the browser' : 'May be cleared by the browser'}
              </p>
            )}
            <p title={care.lastBackupAt === null ? undefined : new Date(care.lastBackupAt).toLocaleString()}>
              {care.lastBackupAt === null ? 'No backup yet' : `Last backup ${formatAge(Math.max(0, Date.now() - care.lastBackupAt))}`}
            </p>
            {/* #928: the reminder can be turned off for good. */}
            <label className="flex items-center gap-2" title="At most once a week, after edits on three days with no backup, or two weeks after the last one">
              <input type="checkbox" checked={!care.remindersOff} onChange={(event) => setBackupReminders(event.target.checked)} />
              Remind me to back up
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              title="Download the house, saved layouts, restore points, sets and settings as one file"
              onClick={handleBackup}
            >
              ⬇ Back up all
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={exploring}
              title={editHint ?? 'Add what this browser lacks from a backup file'}
              onClick={() => fileInputRef.current?.click()}
            >
              ⬆ Restore…
            </Button>
          </div>
        </div>

        {hasCounter && (
          <div className="space-y-1 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={counted} onChange={(event) => saveUsageCountChoice(event.target.checked)} />
              Anonymous usage count
            </label>
            <p className="text-muted-foreground">Counts visits and a few actions, anonymously: no cookies, no house data.</p>
          </div>
        )}

        <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleFile} className="hidden" />
      </CardContent>
    </Card>
  );
}
