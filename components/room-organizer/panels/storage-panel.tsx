'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { backUpFromClick } from '../hooks/use-backup-reminder';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useAlbumUsage, useShown } from '../hooks/use-photo-album';
import { browserStorageManager } from '../hooks/use-storage-persist';
import { useT } from '../hooks/use-t';
import { latestReplaceRecovery, offerBackupReplace, offerBackupRestore, offerPutBack, subscribeBackupRestored } from '../lib/backup-file';
import { queryPersistence, readStorageCare, setBackupReminders, subscribeStorageCare, type StorageCare } from '../lib/backup-reminder';
import { readFreedBlobs } from '../lib/blob-sweep';
import { askConfirm } from '../lib/confirm-dialog';
import { subscribeCustomSets } from '../lib/custom-sets';
import { notify, notifyWithUndo } from '../lib/editor-notices';
import { formatAge, formatDateTime } from '../lib/format';
import { houseLabel } from '../lib/i18n/names';
import { LIBRARY_KEY_PREFIX, deleteNamedLayout, deleteUnlistedLayout, listSavedLayouts, putBackUnlistedLayout, subscribeLibrary } from '../lib/library';
import { subscribeMyFurniture } from '../lib/my-furniture';
import { localStorageOrNull } from '../lib/persistence';
import {
  STORAGE_QUOTA_CHARS,
  STORAGE_TENANTS,
  TENANT_LABELS,
  albumMeterLine,
  formatStorageSize,
  measureStorage,
  type StorageTenant,
  type StorageUsage,
} from '../lib/storage-meter';
import { clearSnapshots, subscribeSnapshots } from '../lib/version-history';
import { buildSiteCode, loadUsageCountChoice, saveUsageCountChoice, subscribeUsageCountChoice } from '../lib/visit-count';
import { InlineIcon } from '../plotcraft/icon';
import { capsTracking } from '../plotcraft/type-floor';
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
  myFurniture: 'bg-amber-300',
  garden: 'bg-lime-500',
  settings: 'bg-slate-400',
  other: 'bg-zinc-300',
};

const readUsageCountChoice = (): boolean => loadUsageCountChoice();
const countOnByDefault = (): boolean => true;

/** The autosave is debounced; measuring sooner would show the save before it. */
const REMEASURE_AFTER_EDIT_MS = 2_000;

export function StoragePanel({ currentLayout, onStorageChanged }: StoragePanelProps): JSX.Element {
  const t = useT();
  const exploring = useExploring();
  const editHint = exploring ? notWhileExploring() : undefined;
  const [usage, setUsage] = useState<StorageUsage>(() => measureStorage(null));
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Which restore the file chooser was opened for (#707).
  const restoreModeRef = useRef<'merge' | 'replace'>('merge');
  // The newest safety copy a Replace left (#707), offered as Undo replace.
  const [undoCopy, setUndoCopy] = useState<{ takenAt: number; kind: 'replace' | 'put-back' } | null>(null);
  // Whether the browser keeps this site's storage (#928); null where it can't say.
  const [kept, setKept] = useState<boolean | null>(null);
  const [care, setCare] = useState<StorageCare>(() => readStorageCare());
  // The anonymous visit count's switch (#1037), per device; none in a build without a counter.
  const counted = useSyncExternalStore(subscribeUsageCountChoice, readUsageCountChoice, countOnByDefault);
  const [hasCounter] = useState(() => buildSiteCode() !== null);
  // #912: the album is measured only while this card shows (drawer open on
  // Manage), never at boot behind the closed drawer.
  const cardRef = useRef<HTMLDivElement>(null);
  const albumUsage = useAlbumUsage(useShown(cardRef));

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
    const unsubscribePieces = subscribeMyFurniture(measure);
    const unsubscribeLibrary = subscribeLibrary(measure);
    // A backup dropped on the page (#934) restores settings and sets too.
    const unsubscribeRestored = subscribeBackupRestored(measure);
    return () => {
      window.removeEventListener('storage', onStorage);
      unsubscribeSnapshots();
      unsubscribeSets();
      unsubscribePieces();
      unsubscribeLibrary();
      unsubscribeRestored();
    };
  }, [measure]);

  useEffect(() => {
    let live = true;
    const read = (): void => {
      void latestReplaceRecovery().then((copy) => {
        if (live) setUndoCopy(copy);
      });
    };
    read();
    const unsubscribe = subscribeBackupRestored(read);
    return () => {
      live = false;
      unsubscribe();
    };
  }, []);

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
      title: t('panelsBHouse.deleteAllPointsTitle'),
      body: t('panelsBHouse.deleteAllPointsBody'),
      confirmLabel: t('panelsBHouse.delete'),
      danger: true,
    });
    if (!ok) return;
    clearSnapshots();
    changed();
    notify(t('panelsBHouse.restorePointsDeleted'), 'success');
  };

  const handleDeleteLibraryHouse = async (slot: string): Promise<void> => {
    const name = shownName(names, slot);
    if (!names.has(slot)) {
      await deleteUnlisted(slot, name);
      return;
    }
    const ok = await askConfirm({
      title: t('panelsBHouse.deleteSavedTitle', { name }),
      body: t('panelsBHouse.cantUndo'),
      confirmLabel: t('panelsBHouse.delete'),
      danger: true,
    });
    if (!ok) return;
    if (deleteNamedLayout(slot)) notify(t('panelsBHouse.deletedNamed', { name }), 'success');
    else notify(t('panelsBHouse.cantDeleteNamed', { name }), 'error');
    changed();
  };

  // A house no listed entry names (#707): its blob goes, and Undo puts it back.
  const deleteUnlisted = async (slot: string, name: string): Promise<void> => {
    const ok = await askConfirm({
      title: t('panelsBHouse.deleteSavedTitle', { name }),
      confirmLabel: t('panelsBHouse.delete'),
      danger: true,
    });
    if (!ok) return;
    const removed = deleteUnlistedLayout(slot);
    if (removed === null) {
      notify(t('panelsBHouse.cantDeleteNamed', { name }), 'error');
      changed();
      return;
    }
    const key = `${LIBRARY_KEY_PREFIX}${slot}`;
    const read = (): string | null => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    };
    notifyWithUndo(t('panelsBHouse.deletedNamed', { name }), {
      current: read,
      undo: () => {
        if (!putBackUnlistedLayout(slot, removed)) notify(t('panelsBHouse.cantPutBackNamed', { name }), 'error');
        changed();
      },
    });
    changed();
  };

  // #928: shared with the backup reminder's Back up button.
  const handleBackup = (): void => backUpFromClick(currentLayout);

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const offer = restoreModeRef.current === 'replace' ? offerBackupReplace : offerBackupRestore;
    void file.text().then(
      async (text) => {
        // The house on screen after the answer, not when it asked.
        if (await offer(text, file.name, () => layoutStore.getState().layout)) changed();
      },
      () => notify(t('panelsBHouse.cantReadFile'), 'error')
    );
  };

  const used = usage.total;
  const fill = Math.min(1, used / STORAGE_QUOTA_CHARS);
  const restorePointChars = usage.byTenant.restorePoints;
  const albumLine = albumMeterLine(albumUsage);
  // Read with every render: the clean-up runs once a load at most.
  const freed = readFreedBlobs();

  return (
    <Card ref={cardRef}>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="save" />{t('panelsBHouse.storageTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            {t('panelsBHouse.usedInBrowser', { used: formatStorageSize(used), quota: formatStorageSize(STORAGE_QUOTA_CHARS) })}
          </p>
          <div
            role="meter"
            aria-label={t('panelsBHouse.storageUsed')}
            aria-valuemin={0}
            aria-valuemax={STORAGE_QUOTA_CHARS}
            aria-valuenow={used}
            aria-valuetext={t('panelsBHouse.usedOf', { used: formatStorageSize(used), quota: formatStorageSize(STORAGE_QUOTA_CHARS) })}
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
            <p className="text-xs pc-danger-ink">{t('panelsBHouse.nearlyFull')}</p>
          )}
        </div>

        <ul className="space-y-1 text-xs" aria-label={t('panelsBHouse.byPart')}>
          {STORAGE_TENANTS.filter((tenant) => usage.byTenant[tenant] > 0).map((tenant) => (
            <li key={tenant} className="flex items-center gap-2">
              <span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-full ${TENANT_COLOURS[tenant]}`} />
              <span className="flex-1">{TENANT_LABELS[tenant]}</span>
              <span className="tabular-nums text-muted-foreground">{formatStorageSize(usage.byTenant[tenant])}</span>
            </li>
          ))}
        </ul>

        {albumLine && (
          // #912: the photo album is IndexedDB, apart from the bar's localStorage quota.
          <div className="space-y-0.5 text-xs" data-testid="storage-album">
            <p className="flex items-center gap-2">
              <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full border border-slate-400" />
              <span className="flex-1">{albumLine.label}</span>
              {albumLine.count !== null && <span className="tabular-nums text-muted-foreground">{albumLine.count}</span>}
              {albumLine.size !== null && <span className="tabular-nums text-muted-foreground">{albumLine.size}</span>}
            </p>
            <p className="text-muted-foreground">{albumLine.note}</p>
          </div>
        )}

        {freed.count > 0 && (
          // #1269: what the clean-up of unused images and models has freed in IndexedDB.
          <p className="flex items-center gap-2 text-xs" data-testid="storage-freed">
            <span className="flex-1">{t('storage.sweptBlobs', { count: freed.count })}</span>
            <span className="tabular-nums text-muted-foreground">{formatStorageSize(freed.bytes)}</span>
          </p>
        )}

        {usage.libraryHouses.length > 0 && (
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase text-muted-foreground" style={{ letterSpacing: capsTracking(0.05) }}>{t('panelsBHouse.savedLayoutsHeading')}</p>
            <ul className="space-y-1 text-xs">
              {usage.libraryHouses.map(({ slot, chars }) => (
                <li key={slot} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate" title={shownName(names, slot)}>
                    {shownName(names, slot)}
                  </span>
                  <span className="tabular-nums text-muted-foreground">{formatStorageSize(chars)}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 min-w-8 px-2 text-xs"
                    aria-label={t('panelsBHouse.deleteSavedNamed', { name: shownName(names, slot) })}
                    disabled={exploring}
                    title={editHint ?? t('panelsBHouse.deleteSavedHint')}
                    onClick={() => void handleDeleteLibraryHouse(slot)}
                  >
                    <InlineIcon name="demolish" gap={false} />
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
          <InlineIcon name="demolish" />
          {restorePointChars > 0
            ? t('panelsBHouse.deleteAllPointsSize', { size: formatStorageSize(restorePointChars) })
            : t('panelsBHouse.deleteAllPoints')}
        </Button>

        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground" style={{ letterSpacing: capsTracking(0.05) }}>{t('panelsBHouse.backup')}</p>
          <div className="space-y-0.5 text-xs text-muted-foreground" data-testid="storage-care">
            {kept !== null && (
              <p title={kept ? undefined : t('panelsBHouse.mayClearHint')}>
                {kept ? t('panelsBHouse.keptByBrowser') : t('panelsBHouse.mayBeCleared')}
              </p>
            )}
            <p title={care.lastBackupAt === null ? undefined : formatDateTime(care.lastBackupAt)}>
              {care.lastBackupAt === null
                ? t('panelsBHouse.noBackup')
                : t('panelsBHouse.lastBackup', { age: formatAge(Math.max(0, Date.now() - care.lastBackupAt)) })}
            </p>
            {/* #928: the reminder can be turned off for good. */}
            <label className="flex items-center gap-2" title={t('panelsBHouse.remindHint')}>
              <input type="checkbox" checked={!care.remindersOff} onChange={(event) => setBackupReminders(event.target.checked)} />
              {t('panelsBHouse.remind')}
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              className="pc-fit-button text-xs"
              title={t('panelsBHouse.backupAllHint')}
              onClick={handleBackup}
            >
              <InlineIcon name="download" />{t('panelsBHouse.backupAll')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="pc-fit-button text-xs"
              disabled={exploring}
              title={editHint ?? t('panelsBHouse.restoreFileHint')}
              onClick={() => {
                restoreModeRef.current = 'merge';
                fileInputRef.current?.click();
              }}
            >
              <InlineIcon name="upload" />{t('panelsBHouse.restoreFile')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={exploring}
              title={editHint ?? t('panelsBHouse.replaceFileHint')}
              onClick={() => {
                restoreModeRef.current = 'replace';
                fileInputRef.current?.click();
              }}
            >
              <InlineIcon name="upload" />{t('panelsBHouse.replaceFile')}
            </Button>
            {undoCopy && (
              <Button
                variant="outline"
                size="sm"
                className="col-span-2 text-xs"
                disabled={exploring}
                title={editHint ?? t('panelsBHouse.undoReplaceHint')}
                onClick={() => {
                  void offerPutBack().then((done) => {
                    if (done) changed();
                  });
                }}
              >
                <InlineIcon name="undo" />
                {t(undoCopy.kind === 'replace' ? 'panelsBHouse.undoReplace' : 'panelsBHouse.undoPutBack', {
                  age: formatAge(Math.max(0, Date.now() - undoCopy.takenAt)),
                })}
              </Button>
            )}
          </div>
        </div>

        {hasCounter && (
          <div className="space-y-1 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={counted} onChange={(event) => saveUsageCountChoice(event.target.checked)} />
              {t('panelsBHouse.usageCount')}
            </label>
            <p className="text-muted-foreground">{t('panelsBHouse.usageCountHelp')}</p>
          </div>
        )}

        <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleFile} className="hidden" />
      </CardContent>
    </Card>
  );
}

/** A library house's name as shown (a default or career name in the language shown), or its slot once it is gone from the list. */
function shownName(names: ReadonlyMap<string, string>, slot: string): string {
  const name = names.get(slot);
  return name === undefined ? slot : houseLabel(name);
}
