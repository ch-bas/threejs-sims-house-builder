'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { layoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { subscribeBackupRestored } from '../lib/backup-file';
import { budgetSpent } from '../lib/budget';
import { askConfirm } from '../lib/confirm-dialog';
import { formatAge, formatClock, formatDate, formatDateTime, formatMoney } from '../lib/format';
import { t } from '../lib/i18n';
import { houseLabel } from '../lib/i18n/names';
import {
  countUnreadableSavedLayouts,
  deleteNamedLayout,
  keepRoomShortfall,
  layoutSlugExists,
  librarySaveFailureMessage,
  listSavedLayouts,
  loadNamedLayout,
  saveNamedLayout,
} from '../lib/library';
import {
  MAX_RECEIVED_LAYOUTS,
  PASTEBOARD_STORAGE_KEY,
  addReceivedLayout,
  countUnreadableReceivedLayouts,
  listReceivedLayouts,
  removeReceivedLayout,
  shareHashFromText,
} from '../lib/pasteboard';
import { pendingPlanImageRef, planImageProblem, planImageProblemText, resolvePlanImage } from '../lib/plan-image-ref';
import { confirmReplace, subscribeHouseReplaced } from '../lib/restore-point';
import { newerLibraryNote } from '../lib/saved-by';
import { MAX_NAME_LENGTH } from '../lib/schema';
import { isShareHashWithinBudget, readShareHash, shareFailureMessage } from '../lib/share';
import {
  KEEP_REFUSAL_TEXT,
  KEPT_LABEL_MAX_LENGTH,
  VERSION_HISTORY_STORAGE_KEY,
  VERSION_KEPT_STORAGE_KEY,
  getKeptVersion,
  getSnapshot,
  keepLayout,
  keepSnapshot,
  listKeptVersions,
  listSnapshots,
  renameKeptVersion,
  snapshotBelongsTo,
  snapshotIsLayout,
  snapshotsShareHouse,
  subscribeSnapshots,
  unkeepOutcome,
  unkeepVersion,
  withSnapshotPlans,
} from '../lib/version-history';
import { isComposingKey } from '../lib/walk-input';
import { Icon, InlineIcon } from '../plotcraft/icon';
import { PlanThumb } from './plan-thumb';
import { RecoveryEntry } from './recovery-entry';
import type { ConfirmOptions } from '../lib/confirm-dialog';
import type { PasteboardEntry } from '../lib/pasteboard';
import type { RoomLayout, SavedLayoutEntry } from '../lib/types';
import type { KeepResult, KeptVersionSummary, UnkeepPlan, VersionSummary } from '../lib/version-history';

export interface LibraryPanelProps {
  currentLayout: RoomLayout;
  /**
   * Replace the house with `layout`. Takes the forced restore point of the
   * outgoing house itself, so the handlers here don't (#352).
   */
  onLoad(layout: RoomLayout): void;
}

/** Row thumbnails (#303): wide enough to tell two houses apart, not a preview. */
const THUMB_WIDTH = 96;
const THUMB_HEIGHT = 64;

/**
 * What a restore point changed relative to the one before it (#303),
 * computed from the two summaries alone — no layout is parsed. Null when
 * there is no older restore point of the same house to compare against.
 */
function describeChange(summary: VersionSummary, older: VersionSummary | undefined): string | null {
  if (!older || !snapshotsShareHouse(summary, older)) return null;
  const parts: string[] = [];
  const items = summary.itemCount - older.itemCount;
  const floors = summary.floorCount - older.floorCount;
  if (items !== 0) parts.push(t('panelsBHouse.changeItems', { count: items }));
  if (floors !== 0) parts.push(t('panelsBHouse.changeFloors', { count: floors }));
  // Identical snapshots are never recorded twice (#297), so equal counts
  // still mean something changed — a move, a colour, the roof.
  return parts.length > 0 ? parts.join(' · ') : t('panelsBHouse.changeNone');
}

/** The slots of a message about the restore points an Unpin clears: how many, and the oldest one's time. */
function clearedPoints(clears: readonly number[]): { count: number; time: string } {
  const [first] = clears;
  return { count: clears.length, time: first === undefined ? '' : formatClock(first) };
}

/** The question before an Unpin (#935), saying what will happen. */
function unkeepQuestion(label: string, plan: UnkeepPlan): ConfirmOptions {
  if (plan.outcome === 'deleted') {
    return {
      title: t('panelsBHouse.unkeepDeleteTitle', { label }),
      body: t('panelsBHouse.unkeepDeleteBody'),
      confirmLabel: t('panelsBHouse.delete'),
      danger: true,
    };
  }
  return {
    title: t('panelsBHouse.unkeepTitle', { label }),
    body:
      plan.clears.length > 0
        ? t('panelsBHouse.unkeepBodyClears', clearedPoints(plan.clears))
        : t('panelsBHouse.unkeepBody'),
    confirmLabel: t('panelsBHouse.stopKeeping'),
    danger: true,
  };
}

function samePlan(a: UnkeepPlan, b: UnkeepPlan): boolean {
  return a.outcome === b.outcome && a.clears.join() === b.clears.join();
}

function unkeptNote(label: string, plan: UnkeepPlan & { lost?: true }): string {
  if (plan.lost) return t('panelsBHouse.unkeptLost', { label });
  if (plan.outcome === 'deleted') return t('panelsBHouse.unkeptDeleted', { label });
  return plan.clears.length > 0
    ? t('panelsBHouse.unkeptBackCleared', { label, ...clearedPoints(plan.clears) })
    : t('panelsBHouse.unkeptBack', { label });
}

/** The header's figure (#463e): porch door excluded, sale losses included under the hard budget. */
function layoutCost(layout: RoomLayout): number {
  return budgetSpent(layout);
}

interface PasteStatus {
  kind: 'error' | 'info';
  text: () => string;
}

type LoadSection = 'saved' | 'received' | 'history';

/**
 * What the last load from this panel put on screen (#364), or why a save,
 * load or restore failed: inline, never a blocking alert (#607).
 */
interface LoadedNote {
  section: LoadSection;
  text: () => string;
  error?: true;
}

function LoadedStatus({ note, section }: { note: LoadedNote | null; section: LoadSection }): JSX.Element | null {
  if (note?.section !== section) return null;
  return (
    <p role={note.error ? 'alert' : 'status'} className={`text-xs ${note.error ? 'pc-danger-ink' : 'text-muted-foreground'}`}>
      {note.text()}
    </p>
  );
}

export function LibraryPanel({ currentLayout, onLoad }: LibraryPanelProps): JSX.Element {
  const t = useT();
  const [entries, setEntries] = useState<SavedLayoutEntry[]>([]);
  const [snapshots, setSnapshots] = useState<VersionSummary[]>([]);
  const [kept, setKept] = useState<KeptVersionSummary[]>([]);
  // Where focus goes once a Keep or Unpin re-renders the list: the button
  // that had it is gone (#935).
  const [focusTarget, setFocusTarget] = useState<{ kept: string } | 'heading' | null>(null);
  const historyHeadingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTarget !== 'heading') return;
    // After the confirm dialog hands focus back to the opener, now gone.
    const timer = window.setTimeout(() => {
      historyHeadingRef.current?.focus();
      setFocusTarget(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focusTarget]);
  // Where a saved house deleted by keyboard was in the list: focus goes to the
  // row that took its place, else the previous one, else the name field (#1337).
  const [deletedIndex, setDeletedIndex] = useState<number | null>(null);
  const savedListRef = useRef<HTMLUListElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (deletedIndex === null) return;
    // After the confirm dialog hands focus back to the opener, now gone.
    const timer = window.setTimeout(() => {
      const buttons = savedListRef.current?.querySelectorAll<HTMLElement>('[data-delete-saved]');
      const next = buttons?.[Math.min(deletedIndex, buttons.length - 1)] ?? nameRef.current;
      next?.focus();
      setDeletedIndex(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [deletedIndex]);
  const [received, setReceived] = useState<PasteboardEntry[]>([]);
  // Counted when the lists are re-read from storage, not on every render:
  // this panel re-renders on each layout edit (#340, #348).
  const [unreadableSaved, setUnreadableSaved] = useState(0);
  const [unreadableReceived, setUnreadableReceived] = useState(0);
  const [name, setName] = useState(currentLayout.name);
  const [pasteText, setPasteText] = useState('');
  const [pasteStatus, setPasteStatus] = useState<PasteStatus | null>(null);
  const [pasting, setPasting] = useState(false);
  const [loaded, setLoaded] = useState<LoadedNote | null>(null);

  const refresh = useCallback(() => {
    setEntries(listSavedLayouts());
    setUnreadableSaved(countUnreadableSavedLayouts());
    setSnapshots(listSnapshots());
    setKept(listKeptVersions());
    setReceived(listReceivedLayouts());
    setUnreadableReceived(countUnreadableReceivedLayouts());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Another tab writes to the same ring (#296) or board; `key` is null on clear().
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === VERSION_HISTORY_STORAGE_KEY) setSnapshots(listSnapshots());
      if (event.key === null || event.key === VERSION_KEPT_STORAGE_KEY) setKept(listKeptVersions());
      if (event.key === null || event.key === PASTEBOARD_STORAGE_KEY) {
        setReceived(listReceivedLayouts());
        setUnreadableReceived(countUnreadableReceivedLayouts());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // This tab's own restore points — autosave cadence, and the forced one
  // every replacement takes — have no `storage` event (#367).
  useEffect(
    () =>
      subscribeSnapshots(() => {
        setSnapshots(listSnapshots());
        setKept(listKeptVersions());
      }),
    []
  );
  // A backup dropped on the page restores behind this panel's back (#934).
  useEffect(() => subscribeBackupRestored(refresh), [refresh]);

  // A note about an earlier load is out of date once another house comes in;
  // a load from this panel writes its own note after this (#647).
  useEffect(() => subscribeHouseReplaced(() => setLoaded(null)), []);

  // The newest restore point when it is the house on screen, as the first
  // autosave after a load leaves it: restoring it would do nothing, so it is
  // not listed until the house moves on (#647). Counts first: only a likely
  // match pays for reading the snapshot, on a panel that renders on each edit.
  const [newest] = snapshots;
  const liveSnapshotId = useMemo(() => {
    if (!newest || !snapshotBelongsTo(newest, currentLayout)) return null;
    const items = currentLayout.floors.reduce((sum, floor) => sum + floor.items.length, 0);
    if (newest.floorCount !== currentLayout.floors.length || newest.itemCount !== items) return null;
    return snapshotIsLayout(newest.id, currentLayout) ? newest.id : null;
  }, [newest, currentLayout]);

  // A layout effect: while the drawer is closed its contexts are held (#3), so
  // a rename made then reaches this field only on open, and it must land
  // before that first paint.
  useLayoutEffect(() => {
    setName(currentLayout.name);
  }, [currentLayout.name]);

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setLoaded({ section: 'saved', text: () => t('panelsBHouse.enterName'), error: true });
      return;
    }
    if (
      layoutSlugExists(trimmed) &&
      !(await askConfirm({
        title: t('panelsBHouse.overwriteTitle', { name: trimmed }),
        body: t('panelsBHouse.overwriteBody'),
        confirmLabel: t('panelsBHouse.overwrite'),
        danger: true,
      }))
    ) {
      return;
    }
    const result = saveNamedLayout(currentLayout, trimmed);
    if (!result.ok) {
      setLoaded({ section: 'saved', text: () => librarySaveFailureMessage(result.reason, currentLayout), error: true });
      return;
    }
    // A save that worked clears the reason an earlier one failed.
    setLoaded((note) => (note?.error ? null : note));
    refresh();
  };

  const handleDelete = async (entry: SavedLayoutEntry, byKeyboard: boolean) => {
    const ok = await askConfirm({
      title: t('panelsBHouse.deleteSavedTitle', { name: houseLabel(entry.name) }),
      body: t('panelsBHouse.deleteSavedBody'),
      confirmLabel: t('panelsBHouse.delete'),
      danger: true,
    });
    if (!ok) return;
    const index = listSavedLayouts().findIndex((saved) => saved.id === entry.id);
    deleteNamedLayout(entry.id);
    refresh();
    if (byKeyboard) setDeletedIndex(Math.max(index, 0));
  };

  const handleLoad = async (entry: SavedLayoutEntry) => {
    const loaded = loadNamedLayout(entry.id);
    if (!loaded) {
      setLoaded({ section: 'saved', text: () => t('panelsBHouse.cantOpen', { name: houseLabel(entry.name) }), error: true });
      refresh();
      return;
    }
    if (!(await confirmReplace(currentLayout, { title: t('notices.replaceTitleNamed', { name: houseLabel(entry.name) }) }))) return;
    // Read again: another tab may have saved over it while it asked.
    const read = loadNamedLayout(entry.id);
    if (!read) {
      setLoaded({ section: 'saved', text: () => t('panelsBHouse.cantOpen', { name: houseLabel(entry.name) }), error: true });
      refresh();
      return;
    }
    // Its floor-plan image, when the copy names it by ref (#936).
    const fresh = await resolvePlanImage(read);
    onLoad(fresh);
    // Written by a newer version (#933): say what may be missing.
    // Any storey's (#936).
    const pendingRef = pendingPlanImageRef(fresh);
    const imageProblem = pendingRef === undefined ? null : planImageProblem(pendingRef);
    setLoaded({
      section: 'saved',
      text: () => {
        const newer = newerLibraryNote(entry.savedBy);
        const noImage = imageProblem === null ? '' : ` ${planImageProblemText(imageProblem)}`;
        return `${t('panelsBHouse.loadedNamed', { name: houseLabel(entry.name) })}${newer ? ` ${newer}` : ''}${noImage} ${t('panelsBHouse.undoBringsBack')}`;
      },
    });
  };

  const handleRestore = async (summary: VersionSummary, read: (id: string) => RoomLayout | null = getSnapshot) => {
    const time = formatClock(summary.savedAt);
    const title =
      summary.name === null
        ? t('notices.replaceTitleRestorePoint', { time })
        : t('notices.replaceTitleNamedFrom', { name: houseLabel(summary.name), time });
    if (!(await confirmReplace(currentLayout, { title }))) return;
    const snapshot = read(summary.id);
    if (!snapshot) {
      setLoaded({
        section: 'history',
        text: () => t('panelsBHouse.cantRestore'),
        error: true,
      });
      refresh();
      return;
    }
    // Snapshots are stored without the floor-plan images to spare the
    // localStorage quota (#231): each storey's comes back from the house on
    // screen when it is the very image the snapshot was taken with (#296),
    // or from the image store by ref (#936). The house on screen after the
    // answer, not when it asked.
    const restored = await withSnapshotPlans(snapshot, summary, layoutStore.getState().layout);
    // `onLoad` takes the forced restore point of the house on screen (#298,
    // #352) and applies via the same undoable path as a library/template
    // load (applyLayout without history.clear, #222) — one Ctrl+Z away.
    onLoad(restored);
    setLoaded({
      section: 'history',
      text: () => `${
        summary.name === null
          ? t('panelsBHouse.restoredHouse', { age: formatAge(Date.now() - summary.savedAt) })
          : t('panelsBHouse.restoredNamed', { name: houseLabel(summary.name), age: formatAge(Date.now() - summary.savedAt) })
      } ${t('panelsBHouse.undoBringsBack')}`,
    });
  };

  // Kept versions (#935): pinned out of the ring, so they outlive it. A keep
  // is refused when it would leave the open house no room to save.
  const roomCheck = (chars: number) => keepRoomShortfall(layoutStore.getState().layout, chars);

  const afterKeep = (result: KeepResult, note: () => string) => {
    refresh();
    if (result.ok) {
      setLoaded({ section: 'history', text: note });
      setFocusTarget({ kept: result.id });
    } else {
      setLoaded({ section: 'history', text: () => KEEP_REFUSAL_TEXT[result.reason], error: true });
      // The row stays; the button keeps focus.
    }
  };

  const handleKeep = (summary: VersionSummary) => {
    afterKeep(keepSnapshot(summary.id, { roomCheck }), () => t('panelsBHouse.keptNote'));
  };

  const handleKeepCurrent = () => {
    afterKeep(
      keepLayout(layoutStore.getState().layout, { roomCheck }),
      () => t('panelsBHouse.keptCurrentNote')
    );
  };

  const handleUnkeep = async (version: KeptVersionSummary) => {
    const plan = unkeepOutcome(version.id);
    if (plan === null) {
      refresh();
      return;
    }
    const ok = await askConfirm(unkeepQuestion(version.label, plan));
    if (!ok) return;
    // The ring may have moved on while the question was up (an autosave,
    // another tab): what was agreed to must still be what happens.
    const now = unkeepOutcome(version.id);
    if (now === null || !samePlan(plan, now)) {
      refresh();
      setLoaded({
        section: 'history',
        text: () => t('panelsBHouse.historyChanged', { label: version.label }),
        error: true,
      });
      return;
    }
    const result = unkeepVersion(version.id);
    refresh();
    setFocusTarget('heading');
    if (result.removed) {
      setLoaded({ section: 'history', text: () => unkeptNote(version.label, result) });
      return;
    }
    setLoaded({
      section: 'history',
      text: () =>
        result.reason === 'missing'
          ? t('panelsBHouse.noLongerKept', { label: version.label })
          : result.reason === 'no-room'
            ? t('panelsBHouse.staysKeptNoRoom', { label: version.label })
            : t('panelsBHouse.staysKeptBlocked', { label: version.label }),
      error: true,
    });
  };

  const handleRenameKept = (version: KeptVersionSummary, label: string): boolean => {
    const ok = renameKeptVersion(version.id, label);
    if (!ok) setLoaded({ section: 'history', text: () => t('panelsBHouse.enterVersionName'), error: true });
    else setLoaded((note) => (note?.error ? null : note));
    refresh();
    return ok;
  };

  const handlePaste = async () => {
    const hash = shareHashFromText(pasteText);
    if (!hash) {
      setPasteStatus({
        kind: 'error',
        text: () => t('panelsBHouse.notShareLink'),
      });
      return;
    }
    // Refused before decoding: a hash this long is no house, and inflating
    // it could take the tab down (#332).
    if (!isShareHashWithinBudget(hash)) {
      setPasteStatus({
        kind: 'error',
        text: () => t('panelsBHouse.linkTooLarge'),
      });
      return;
    }
    setPasting(true);
    try {
      // The same hardened decode → schema pipeline the share-link loader uses.
      const decoded = await readShareHash(hash);
      if (!decoded.ok) {
        // Says which: cut off, or from a newer app (#607).
        setPasteStatus({ kind: 'error', text: () => shareFailureMessage(decoded.reason) });
        return;
      }
      const layout = decoded.layout;
      const result = addReceivedLayout(layout);
      if (!result) {
        setPasteStatus({
          kind: 'error',
          text: () => t('panelsBHouse.cantKeepFull'),
        });
        return;
      }
      setPasteStatus(
        result.duplicate
          ? { kind: 'info', text: () => t('panelsBHouse.alreadyOnBoard', { name: houseLabel(result.entry.name) }) }
          : {
              kind: 'info',
              text: () =>
                result.dropped.length > 0
                  ? t('panelsBHouse.addedDropped', {
                      name: houseLabel(result.entry.name),
                      max: MAX_RECEIVED_LAYOUTS,
                      dropped: result.dropped.join(t('panelsBHouse.quotedListSeparator')),
                    })
                  : t('panelsBHouse.added', { name: houseLabel(result.entry.name) }),
            }
      );
      setPasteText('');
      refresh();
    } finally {
      setPasting(false);
    }
  };

  const handleLoadReceived = async (entry: PasteboardEntry) => {
    if (!(await confirmReplace(currentLayout, { title: t('notices.replaceTitleNamed', { name: houseLabel(entry.name) }) }))) return;
    // Same undoable path as a library load; `onLoad` takes the restore point
    // (#298, #352). The board keeps its copy, so this can be tried freely.
    onLoad(entry.layout);
    setLoaded({
      section: 'received',
      text: () => `${t('panelsBHouse.loadedNamed', { name: houseLabel(entry.name) })} ${t('panelsBHouse.undoBringsBack')}`,
    });
  };

  const handleRemoveReceived = async (entry: PasteboardEntry) => {
    const ok = await askConfirm({
      title: t('panelsBHouse.removeReceivedTitle', { name: houseLabel(entry.name) }),
      body: t('panelsBHouse.removeReceivedBody'),
      confirmLabel: t('panelsBHouse.remove'),
      danger: true,
    });
    if (!ok) return;
    removeReceivedLayout(entry.id);
    refresh();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="bookshelf" />{t('panelsBHouse.savedLayoutsTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input
            ref={nameRef}
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setName(event.target.value)}
            aria-label={t('panelsBHouse.layoutName')}
            placeholder={t('panelsBHouse.layoutName')}
            className="text-xs"
          />
          <Button onClick={() => void handleSave()} size="sm">
            <InlineIcon name="save" />{t('panelsBHouse.save')}
          </Button>
        </div>
        <LoadedStatus note={loaded} section="saved" />
        {unreadableSaved > 0 && (
          <p role="status" className="text-xs text-muted-foreground">
            {t('panelsBHouse.unreadableSaved', { count: unreadableSaved })}
          </p>
        )}
        {entries.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2 text-center">{t('panelsBHouse.noSaved')}</p>
        ) : (
          <ul ref={savedListRef} className="space-y-1 max-h-64 overflow-y-auto">
            {entries.map((entry) => (
              <LibraryRow
                // A re-save under the same name remounts the row so its
                // thumbnail reloads the new blob.
                key={`${entry.id}:${entry.savedAt}`}
                entry={entry}
                onLoad={() => void handleLoad(entry)}
                onDelete={(byKeyboard) => void handleDelete(entry, byKeyboard)}
              />
            ))}
          </ul>
        )}
        <div className="border-t pt-3 space-y-2">
          <div className="text-sm font-semibold"><InlineIcon name="clipboard" />{t('panelsBHouse.pasteboardTitle')}</div>
          <p className="text-xs text-muted-foreground">{t('panelsBHouse.pasteboardHelp')}</p>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void handlePaste();
            }}
          >
            <Input
              value={pasteText}
              onChange={(event) => {
                setPasteText(event.target.value);
                if (pasteStatus) setPasteStatus(null);
              }}
              placeholder={t('panelsBHouse.pastePlaceholder')}
              aria-label={t('panelsBHouse.shareLink')}
              className="text-xs"
              spellCheck={false}
            />
            <Button type="submit" size="sm" disabled={pasting || pasteText.trim() === ''}>
              {pasting ? t('panelsBHouse.reading') : t('panelsBHouse.add')}
            </Button>
          </form>
          {pasteStatus && (
            <p
              role={pasteStatus.kind === 'error' ? 'alert' : 'status'}
              className={`text-xs ${pasteStatus.kind === 'error' ? 'pc-danger-ink' : 'text-muted-foreground'}`}
            >
              {pasteStatus.text()}
            </p>
          )}
          <LoadedStatus note={loaded} section="received" />
          {unreadableReceived > 0 && (
            <p role="status" className="text-xs text-muted-foreground">
              {t('panelsBHouse.unreadableReceived', { count: unreadableReceived })}
            </p>
          )}
          {received.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2 text-center">{t('panelsBHouse.noReceived')}</p>
          ) : (
            <ul className="space-y-1 max-h-72 overflow-y-auto">
              {received.map((entry) => (
                <li key={entry.id} className="flex items-center gap-2 rounded border p-2 text-xs">
                  <PlanThumb
                    layout={entry.layout}
                    width={THUMB_WIDTH}
                    height={THUMB_HEIGHT}
                    className="rounded border bg-muted shrink-0"
                    label={t('panelsBHouse.planOf', { name: houseLabel(entry.name) })}
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="font-medium truncate" title={houseLabel(entry.name)}>
                      {houseLabel(entry.name)}
                    </div>
                    <div className="text-muted-foreground truncate">
                      {t('panelsBHouse.countFloors', { count: entry.layout.floors.length })} · {formatMoney(layoutCost(entry.layout))}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 px-2"
                        onClick={() => void handleLoadReceived(entry)}
                        aria-label={t('panelsBHouse.loadNamed', { name: houseLabel(entry.name) })}
                      >
                        {t('panelsBHouse.load')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2"
                        onClick={() => void handleRemoveReceived(entry)}
                        aria-label={t('panelsBHouse.removeNamed', { name: houseLabel(entry.name) })}
                      >
                        {t('panelsBHouse.remove')}
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="border-t pt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 ref={historyHeadingRef} tabIndex={-1} className="text-sm font-semibold outline-none">
              <InlineIcon name="clock" />{t('panelsBHouse.historyTitle')}
            </h3>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={handleKeepCurrent}
              title={t('panelsBHouse.keepCurrentHint')}
            >
              <InlineIcon name="pin" />{t('panelsBHouse.keepCurrent')}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('panelsBHouse.historyHelp')}</p>
          <LoadedStatus note={loaded} section="history" />
          <RecoveryEntry currentLayout={currentLayout} onLoad={onLoad} />
          {kept.length > 0 && (
            <ul className="space-y-1" aria-label={t('panelsBHouse.keptVersions')}>
              {kept.map((version) => (
                <KeptRow
                  key={version.id}
                  version={version}
                  takeFocus={focusTarget !== null && focusTarget !== 'heading' && focusTarget.kept === version.id}
                  onFocused={() => setFocusTarget(null)}
                  onRestore={() => void handleRestore(version, getKeptVersion)}
                  onRename={(label) => handleRenameKept(version, label)}
                  onUnkeep={() => void handleUnkeep(version)}
                />
              ))}
            </ul>
          )}
          {snapshots.every((summary) => summary.id === liveSnapshotId) ? (
            <p className="text-xs text-muted-foreground py-2 text-center">
              {snapshots.length === 0 ? t('panelsBHouse.noRestorePoints') : t('panelsBHouse.nothingOlder')}
            </p>
          ) : (
            <ul className="space-y-1 max-h-64 overflow-y-auto">
              {snapshots.map((summary, index) =>
                summary.id === liveSnapshotId ? null : (
                  <HistoryRow
                    key={summary.id}
                    summary={summary}
                    // Newest first, so the row below is the older neighbour.
                    change={describeChange(summary, snapshots[index + 1])}
                    onRestore={() => void handleRestore(summary)}
                    onKeep={() => handleKeep(summary)}
                  />
                )
              )}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

interface LibraryRowProps {
  entry: SavedLayoutEntry;
  onLoad(): void;
  onDelete(byKeyboard: boolean): void;
}

function LibraryRow({ entry, onLoad, onDelete }: LibraryRowProps): JSX.Element {
  const t = useT();
  // Read and validate the stored blob only once the row scrolls into view (#303).
  const load = useCallback(() => loadNamedLayout(entry.id), [entry.id]);
  return (
    <li className="flex items-center justify-between gap-2 rounded border p-2 text-xs">
      <PlanThumb
        layout={load}
        width={THUMB_WIDTH}
        height={THUMB_HEIGHT}
        className="rounded border bg-muted shrink-0"
      />
      <button
        type="button"
        onClick={onLoad}
        className="flex-1 min-w-0 text-left hover:underline"
        title={t('panelsBHouse.savedAt', { date: formatDateTime(entry.savedAt) })}
      >
        <div className="font-medium truncate">{houseLabel(entry.name)}</div>
        <div className="text-muted-foreground">
          {t('panelsBHouse.countItems', { count: entry.itemCount })} · {formatDate(entry.savedAt)}
        </div>
      </button>
      <Button
        size="sm"
        variant="ghost"
        data-delete-saved=""
        // A key press clicks with a detail of 0.
        onClick={(event) => onDelete(event.detail === 0)}
        aria-label={t('panelsBHouse.deleteNamed', { name: houseLabel(entry.name) })}
      >
        <Icon name="close" size={12} />
      </Button>
    </li>
  );
}

interface HistoryRowProps {
  summary: VersionSummary;
  change: string | null;
  onRestore(): void;
  onKeep(): void;
}

function HistoryRow({ summary, change, onRestore, onKeep }: HistoryRowProps): JSX.Element {
  const t = useT();
  const date = formatDateTime(summary.savedAt);
  // The ring is parsed lazily, per row, when it scrolls into view (#303) —
  // never all ten snapshots at once.
  const load = useCallback(() => getSnapshot(summary.id), [summary.id]);
  return (
    <li className="flex items-center gap-2 rounded border p-2 text-xs">
      <PlanThumb
        layout={load}
        width={THUMB_WIDTH}
        height={THUMB_HEIGHT}
        className="rounded border bg-muted shrink-0"
      />
      <div className="flex-1 min-w-0" title={formatDateTime(summary.savedAt)}>
        <div className="font-medium">{formatAge(Date.now() - summary.savedAt)}</div>
        <div className="text-muted-foreground truncate">{summary.name === null ? t('panelsBHouse.unknownHouse') : houseLabel(summary.name)}</div>
        <div className="text-muted-foreground">
          {t('panelsBHouse.countItems', { count: summary.itemCount })} · {t('panelsBHouse.countFloors', { count: summary.floorCount })}
        </div>
        {change && <div className="text-muted-foreground/80 truncate">{change}</div>}
        {/* Under the text, not beside it: the thumbnail already takes a third
            of the 320px drawer (#303). */}
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 mt-1"
          onClick={onRestore}
          aria-label={
            summary.name === null
              ? t('panelsBHouse.restoreVersionFrom', { date })
              : t('panelsBHouse.restoreNamedFrom', { name: houseLabel(summary.name), date })
          }
        >
          <InlineIcon name="undo" />{t('panelsBHouse.restore')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 mt-1"
          onClick={onKeep}
          title={t('panelsBHouse.keepHint')}
          aria-label={
            summary.name === null
              ? t('panelsBHouse.keepVersionFrom', { date })
              : t('panelsBHouse.keepNamedFrom', { name: houseLabel(summary.name), date })
          }
        >
          <InlineIcon name="pin" />{t('panelsBHouse.keep')}
        </Button>
      </div>
    </li>
  );
}

interface KeptRowProps {
  version: KeptVersionSummary;
  /** Move focus to this row's first control (after a Keep), then call `onFocused`. */
  takeFocus: boolean;
  onFocused(): void;
  onRestore(): void;
  /** False when the name was refused: the field stays open. */
  onRename(label: string): boolean;
  onUnkeep(): void;
}

function KeptRow({ version, takeFocus, onFocused, onRestore, onRename, onUnkeep }: KeptRowProps): JSX.Element {
  const t = useT();
  const load = useCallback(() => getKeptVersion(version.id), [version.id]);
  const [draft, setDraft] = useState<string | null>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);
  const renameRef = useRef<HTMLButtonElement>(null);
  // Set when the field closes: focus goes back to Rename, never to <body>.
  const refocusRename = useRef(false);
  const when = formatDateTime(version.savedAt);

  useEffect(() => {
    if (!takeFocus) return;
    restoreRef.current?.focus();
    onFocused();
  }, [takeFocus, onFocused]);

  useEffect(() => {
    if (draft !== null || !refocusRename.current) return;
    refocusRename.current = false;
    renameRef.current?.focus();
  }, [draft]);

  const close = (): void => {
    refocusRename.current = true;
    setDraft(null);
  };
  const save = (): void => {
    if (draft !== null && onRename(draft)) close();
  };
  return (
    <li className="flex items-center gap-2 rounded border border-primary/40 bg-primary/5 p-2 text-xs">
      <PlanThumb layout={load} width={THUMB_WIDTH} height={THUMB_HEIGHT} className="rounded border bg-muted shrink-0" />
      <div className="flex-1 min-w-0" title={when}>
        {draft === null ? (
          <div className="font-medium truncate"><InlineIcon name="pin" />{version.label}</div>
        ) : (
          <Input
            value={draft}
            maxLength={KEPT_LABEL_MAX_LENGTH}
            autoFocus
            aria-label={t('panelsBHouse.keptName')}
            className="h-7 text-xs"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.repeat || isComposingKey(event)) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                save();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                close();
              }
            }}
          />
        )}
        <div className="text-muted-foreground truncate">
          {version.name ? houseLabel(version.name) : t('panelsBHouse.unknownHouse')} · {formatAge(Date.now() - version.savedAt)}
        </div>
        <div className="text-muted-foreground">
          {t('panelsBHouse.countItems', { count: version.itemCount })} · {t('panelsBHouse.countFloors', { count: version.floorCount })}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-1">
          {draft === null ? (
            <>
              <Button ref={restoreRef} size="sm" variant="ghost" className="h-6 px-2" onClick={onRestore} aria-label={t('panelsBHouse.restoreNamedFrom', { name: version.label, date: when })}>
                <InlineIcon name="undo" />{t('panelsBHouse.restore')}
              </Button>
              <Button ref={renameRef} size="sm" variant="ghost" className="h-6 px-2" onClick={() => setDraft(version.label)} aria-label={t('panelsBHouse.renameNamed', { label: version.label })}>
                <InlineIcon name="build" />{t('panelsBHouse.rename')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2"
                onClick={onUnkeep}
                title={t('panelsBHouse.unpinHint')}
                aria-label={t('panelsBHouse.stopKeepingNamed', { label: version.label })}
              >
                {t('panelsBHouse.unpin')}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" className="h-6 px-2" onClick={save}>
                {t('panelsBHouse.saveName')}
              </Button>
              <Button size="sm" variant="ghost" className="h-6 px-2" onClick={close}>
                {t('common.cancel')}
              </Button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
