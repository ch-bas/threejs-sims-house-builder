'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCareer } from '../hooks/use-career';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { finishedHouseKey, freeLibraryName, resolveFinishedHouses } from '../lib/career/career-store';
import { levelProgress } from '../lib/career/levels';
import { nextUnlocks, type LevelUnlocks } from '../lib/career/unlocks';
import { notify } from '../lib/editor-notices';
import { formatDate, formatMoney } from '../lib/format';
import { t as translate } from '../lib/i18n';
import { houseLabel } from '../lib/i18n/names';
import { withHouseId } from '../lib/ids';
import { librarySaveFailureMessage, listSavedLayouts, loadNamedLayout, saveNamedLayout, subscribeLibrary } from '../lib/library';
import { listPlain } from '../lib/message-lists';
import { resolvePlanImage } from '../lib/plan-image-ref';
import { confirmReplace } from '../lib/restore-point';
import { encodeShareUrl, isShareUrlReasonablySized } from '../lib/share';
import { isTourSession } from '../lib/tour-session';
import { PlanThumb } from './plan-thumb';
import type { FinishedCommission, LotKind } from '../lib/career/types';
import type { MessageId } from '../lib/i18n';
import type { RoomLayout } from '../lib/types';
import type { ReactNode } from 'react';

const THUMB_WIDTH = 72;
const THUMB_HEIGHT = 54;

export interface CareerPanelProps {
  /** The house on screen: opening a copy asks before it replaces this one. */
  currentLayout: RoomLayout;
  /**
   * Show a house as the open one: the library's load path (restore point,
   * commit, applyLayout, markLayoutLoaded), as `LibraryPanel` takes it.
   */
  onLoad(layout: RoomLayout): void;
  /** The way into the next job (the commission offers), placed under the totals. */
  actions?: ReactNode;
}

/**
 * The career screen (#1025, #1026): earnings, reputation and level with what
 * the next one opens, and every house handed over, each reopened read-only
 * (a share-link tour in a new tab) or as a copy (a new library entry, then
 * opened like a library load). Writes nothing of the career itself.
 */
export function CareerPanel({ currentLayout, onLoad, actions }: CareerPanelProps): JSX.Element {
  const t = useT();
  const career = useCareer();
  const refuse = useRefusal();
  const progress = levelProgress(career.reputation);
  const opens = nextUnlocks(career.reputation);
  // Re-read when the library changes here or in another tab (a deleted house).
  const [revision, setRevision] = useState(0);
  useEffect(() => subscribeLibrary(() => setRevision((n) => n + 1)), []);
  useEffect(() => {
    const onStorage = (): void => setRevision((n) => n + 1);
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  // Library names by slot, and the slot that still holds each finished house.
  const names = useMemo(() => libraryNames(), [revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const houses = useMemo(() => resolveFinishedHouses(career.history), [career.history, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const history = [...career.history].reverse();

  const view = useCallback(
    async (entry: FinishedCommission) => {
      const slot = currentSlot(entry);
      const house = slot === null ? null : loadNamedLayout(slot);
      if (!house) {
        refuse(translate('careerProgress.houseGone'));
        return;
      }
      // Opened inside the tap, so no pop-up blocker stops it; the link follows.
      const tab = window.open('', '_blank');
      if (!tab) {
        refuse(translate('careerProgress.noNewTab'));
        return;
      }
      tab.opener = null;
      let url: string;
      try {
        ({ url } = await encodeShareUrl(house, window.location.origin + window.location.pathname));
      } catch {
        url = '';
      }
      if (url === '' || !isShareUrlReasonablySized(url)) {
        tab.close();
        refuse(translate('careerProgress.tooBigToView'));
        return;
      }
      tab.location.href = url;
    },
    [refuse]
  );

  const openCopy = useCallback(
    async (entry: FinishedCommission) => {
      // A shared-link tour edits nothing and saves nothing (#722).
      if (isTourSession()) {
        refuse(translate('careerProgress.notWhileTouring'));
        return;
      }
      const slot = currentSlot(entry);
      if (slot === null) {
        refuse(translate('careerProgress.houseGone'));
        return;
      }
      const name = names.get(slot) ?? translate('careerProgress.commissionFallback');
      if (!(await confirmReplace(currentLayout, { title: translate('careerProgress.copyQuestion', { name: houseLabel(name) }) }))) return;
      // Read again: another tab may have changed it while it asked.
      const again = currentSlot(entry);
      const read = again === null || isTourSession() ? null : loadNamedLayout(again);
      if (!read) {
        refuse(translate('careerProgress.houseGone'));
        return;
      }
      const copyName = freeLibraryName(translate('careerProgress.copyName', { name }));
      // A house of its own: a fresh id, so the copy and its later edits never
      // stand in for the finished house in the history.
      const { id: _id, ...rest } = withoutCommission(read);
      const copy = withHouseId<RoomLayout>({ ...rest, name: copyName });
      // A copy is a library entry of its own, under the library's rules (#565).
      const saved = saveNamedLayout(copy, copyName);
      if (!saved.ok) {
        refuse(librarySaveFailureMessage(saved.reason, copy));
        return;
      }
      const fresh = await resolvePlanImage(loadNamedLayout(saved.entry.id) ?? copy);
      onLoad(fresh);
      notify(translate('careerProgress.openedCopy', { name: houseLabel(copyName) }));
    },
    [currentLayout, names, onLoad, refuse]
  );

  return (
    <Card className="shrink-0" data-career-panel="">
      <CardHeader>
        <CardTitle className="text-base flex items-center justify-between gap-2">
          <span>{t('careerProgress.title')}</span>
          <span className="text-xs font-semibold rounded-full bg-amber-300 text-slate-900 px-2 py-0.5">
            {t('careerProgress.level', { level: progress.level.level })}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded border p-2">
            <dt className="text-muted-foreground">{t('careerProgress.earnings')}</dt>
            <dd className="text-base font-semibold tabular-nums">{formatMoney(career.money)}</dd>
          </div>
          <div className="rounded border p-2">
            <dt className="text-muted-foreground">{t('careerProgress.reputation')}</dt>
            <dd className="text-base font-semibold tabular-nums">{career.reputation}</dd>
          </div>
        </dl>
        <div className="space-y-1">
          <div
            role="progressbar"
            aria-label={t('careerProgress.towardsNext')}
            aria-valuemin={0}
            aria-valuemax={progress.span || 1}
            aria-valuenow={progress.next ? progress.into : 1}
            aria-valuetext={
              progress.next
                ? t('careerProgress.progressText', { into: progress.into, span: progress.span, level: progress.next.level })
                : t('careerProgress.topLevel')
            }
            className="h-1.5 w-full bg-muted rounded-full overflow-hidden"
          >
            <div className="h-full bg-emerald-500" style={{ width: `${progress.fraction * 100}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">
            {progress.next
              ? t('careerProgress.progressText', { into: progress.into, span: progress.span, level: progress.next.level })
              : t('careerProgress.topLevel')}
          </p>
          {opens && <p className="text-xs">{t('careerProgress.nextOpens', { level: opens.level, list: unlockList(opens) })}</p>}
        </div>
        {actions}
        <section aria-labelledby="pc-career-history" className="space-y-2">
          <h3 id="pc-career-history" className="text-sm font-semibold">
            {t('careerProgress.history')}
          </h3>
          {history.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('careerProgress.historyEmpty')}</p>
          ) : (
            <ul className="space-y-1.5 max-h-80 overflow-y-auto">
              {history.map((entry) => (
                <HistoryRow
                  key={`${entry.ref.id}-${entry.ref.startedAt}`}
                  entry={entry}
                  slot={houses.get(finishedHouseKey(entry)) ?? null}
                  name={names.get(houses.get(finishedHouseKey(entry)) ?? '') ?? null}
                  onView={() => void view(entry)}
                  onCopy={() => void openCopy(entry)}
                />
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

interface HistoryRowProps {
  entry: FinishedCommission;
  /** The library slot that still holds the house, or null once it is gone. */
  slot: string | null;
  /** The library entry's name, or null once it is gone. */
  name: string | null;
  onView(): void;
  onCopy(): void;
}

function HistoryRow({ entry, slot, name: listedName, onView, onCopy }: HistoryRowProps): JSX.Element {
  const t = useT();
  const load = useCallback(() => (slot === null ? null : loadNamedLayout(slot)), [slot]);
  const name = slot === null ? null : listedName;
  const shown = name === null ? t('careerProgress.commissionFallback') : houseLabel(name);
  const kind = entry.ref.daily ? t('careerProgress.dailyTag') : entry.ref.quick ? t('careerProgress.quickTag') : null;
  return (
    <li className="flex items-start gap-2 rounded border p-2 text-xs">
      {name === null ? (
        <div aria-hidden className="rounded border bg-muted shrink-0" style={{ width: THUMB_WIDTH, height: THUMB_HEIGHT }} />
      ) : (
        <PlanThumb layout={load} width={THUMB_WIDTH} height={THUMB_HEIGHT} className="rounded border bg-muted shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">{shown}</div>
        <div className="flex flex-wrap items-center gap-x-2">
          <span role="img" aria-label={t('careerProgress.starsLabel', { count: entry.stars })} className="text-amber-600 dark:text-amber-300">
            {'★'.repeat(entry.stars)}
            <span className="text-muted-foreground">{'☆'.repeat(3 - entry.stars)}</span>
          </span>
          <span className="tabular-nums">{t('careerProgress.paid', { amount: formatMoney(entry.paid) })}</span>
          <span className="tabular-nums text-muted-foreground">
            {t('careerProgress.reputationChange', { delta: entry.reputationDelta })}
          </span>
        </div>
        <div className="text-muted-foreground">
          {kind ? `${kind} · ` : ''}
          {formatDate(entry.finishedAt)}
        </div>
        {name === null ? (
          <p className="text-muted-foreground mt-1">{t('careerProgress.houseGone')}</p>
        ) : (
          <div className="flex flex-wrap gap-1 mt-1">
            <Button size="sm" variant="ghost" className="h-6 px-2" onClick={onView} title={t('careerProgress.viewHint')} aria-label={t('careerProgress.viewNamed', { name: shown })}>
              {t('careerProgress.view')}
            </Button>
            <Button size="sm" variant="ghost" className="h-6 px-2" onClick={onCopy} title={t('careerProgress.copyHint')} aria-label={t('careerProgress.copyNamed', { name: shown })}>
              {t('careerProgress.copy')}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

/** The slot that holds the finished house now, checked afresh at the tap. */
function currentSlot(entry: FinishedCommission): string | null {
  return resolveFinishedHouses([entry]).get(finishedHouseKey(entry)) ?? null;
}

function libraryNames(): ReadonlyMap<string, string> {
  return new Map(listSavedLayouts().map((entry) => [entry.id, entry.name]));
}

/** A finished house reopened as a copy is free build: its brief stays with the original. */
function withoutCommission(layout: RoomLayout): RoomLayout {
  const { commission: _commission, ...rest } = layout as RoomLayout & { commission?: unknown };
  return rest;
}

const LOT_KEYS: Readonly<Record<LotKind, MessageId>> = {
  starter: 'careerProgress.lotStarter',
  narrow: 'careerProgress.lotNarrow',
  corner: 'careerProgress.lotCorner',
  sloped: 'careerProgress.lotSloped',
  wideGarden: 'careerProgress.lotWideGarden',
};

/** What a level opens, as one list in the language shown. */
export function unlockList(opens: LevelUnlocks): string {
  const parts: string[] = opens.lots.map((kind) => translate(LOT_KEYS[kind]));
  if (opens.catalogueTier === 2) parts.push(translate('careerProgress.unlockTier2'));
  if (opens.catalogueTier === 3) parts.push(translate('careerProgress.unlockTier3'));
  if (opens.maxFloors !== null) parts.push(translate('careerProgress.unlockFloors', { count: opens.maxFloors }));
  if (opens.wishes !== null) parts.push(translate('careerProgress.unlockWishes', { count: opens.wishes }));
  return listPlain(parts);
}
