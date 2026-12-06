'use client';

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useRoomEditor, useSelection } from '../contexts';
import { markLayoutLoaded } from '../hooks/use-achievements';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { useTourPhase } from '../hooks/use-tour-phase';
import { flushPendingSave, noteSwitchedHouse } from '../lib/career/mode-guard';
import { askConfirm } from '../lib/confirm-dialog';
import {
  DESIGN_OPTIONS_KEY,
  commitOptionSwitch,
  deleteOption,
  duringSwitch,
  isAttached,
  listOptions,
  makeOption,
  nextOptionLetter,
  optionLayout,
  optionOpenElsewhere,
  subscribeOptions,
  type OptionLetter,
  type OptionRefusal,
  type OptionSummary,
} from '../lib/design-options';
import { notify } from '../lib/editor-notices';
import { formatAge } from '../lib/format';
import { t as translate } from '../lib/i18n';
import { pendingPlanImageRef, planImageProblem, planImageProblemText, resolvePlanImage } from '../lib/plan-image-ref';
import { confirmReplace, openingHouseNow, snapshotBeforeReplace } from '../lib/restore-point';
import { InlineIcon } from '../plotcraft/icon';
import { PlanThumb } from './plan-thumb';
import type { RoomLayout } from '../lib/types';

/** The compare view, loaded on first use: most houses never fork. */
const OptionCompareDialog = lazy(() => import('./option-compare-dialog').then((module) => ({ default: module.OptionCompareDialog })));

const THUMB_WIDTH = 96;
const THUMB_HEIGHT = 64;

function refusalText(reason: OptionRefusal): string {
  switch (reason) {
    case 'full':
      return translate('options.full');
    case 'quota':
    case 'autosave-room':
      return translate('options.noRoom');
    case 'blocked':
      return translate('options.blocked');
    case 'missing':
      return translate('options.missing');
    case 'opening':
      return translate('options.opening');
    case 'otherTab':
      return translate('options.otherTab');
    case 'otherSave':
      return translate('options.otherSave');
    case 'unsaved':
      return translate('options.unsaved');
    case 'newer':
      return translate('options.newer');
    case 'tour':
    case 'no-id':
    case 'unknown':
      return translate('options.cantNow');
  }
}

interface Note {
  text: () => string;
  error: boolean;
  /** Says why the house let go: outlives the let-go itself. */
  letGo?: true;
}

/**
 * Design options (#1113): "Make an option" forks the open house into
 * Option B (then C), all of one house id family. Opening another option is
 * a whole-house load; Compare shows two plans side by side with a table of
 * what differs. Hidden during a tour: a tour writes nothing.
 */
export function DesignOptionsPanel(): JSX.Element | null {
  const t = useT();
  const touring = useTourPhase() === 'touring';
  const exploring = useExploring();
  // Held while the drawer is closed (#3): nothing here repaints for edits it can't show.
  const { layout, actions, history, playCue } = useRoomEditor();
  const { selectOnly } = useSelection();
  const [revision, setRevision] = useState(0);
  const [note, setNote] = useState<Note | null>(null);
  const [comparing, setComparing] = useState(false);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => subscribeOptions(refresh), [refresh]);
  // Another tab's change. A switch or fork there takes this tab's option away: say so.
  const shownAttached = useRef(false);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== DESIGN_OPTIONS_KEY) return;
      const id = layoutStore.getState().layout.id;
      if (shownAttached.current && id !== undefined && !isAttached(id)) {
        setNote({ text: () => refusalText('otherTab'), error: false, letGo: true });
      }
      refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refresh]);

  // Read again on a change of the options or of the house, not on an edit.
  const houseId = layout.id;
  const options: OptionSummary[] = useMemo(
    () => (touring ? [] : listOptions(houseId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` is the change signal
    [touring, houseId, revision]
  );
  // One loader per stored option, so a thumbnail repaints only when they change.
  const loaders = useMemo(() => {
    const map = new Map<OptionLetter, () => RoomLayout | null>();
    for (const option of options) map.set(option.letter, () => optionLayout(layoutStore.getState().layout, option.letter));
    return map;
  }, [options]);
  const attachedNow = options.some((option) => option.active);
  useEffect(() => {
    // "Option B is open" no longer holds once the house let go (a load here, a switch elsewhere).
    if (shownAttached.current && !attachedNow) setNote((held) => (held && !held.error && !held.letGo ? null : held));
    shownAttached.current = attachedNow;
  }, [attachedNow]);
  if (touring) return null;

  /** Another tab has an option of this house open: go on here only when asked. Null: declined. */
  const askTakeOver = async (houseId: string | undefined): Promise<boolean | null> => {
    const elsewhere = optionOpenElsewhere(houseId);
    if (elsewhere === null) return false;
    const ok = await askConfirm({
      title: translate('options.takeOverTitle', { letter: elsewhere }),
      body: translate('options.takeOverBody', { letter: elsewhere }),
      confirmLabel: translate('options.takeOverConfirm'),
    });
    return ok ? true : null;
  };

  // A refusal says why in the panel's own line (no toast: one reason) and plays the shared cue.
  const refuse = (reason: OptionRefusal) => {
    playCue('refused');
    setNote({ text: () => refusalText(reason), error: true });
  };

  const handleMake = async () => {
    const asked = layoutStore.getState().layout;
    const takeOver = isAttached(asked.id) ? false : await askTakeOver(asked.id);
    if (takeOver === null) return;
    const current = layoutStore.getState().layout;
    if (current.id !== asked.id) return;
    const result = makeOption(current, { takeOver });
    if (!result.ok) {
      refuse(result.reason);
      return;
    }
    const { letter, previous } = result;
    setNote({
      text: () => (previous === null ? translate('options.keptAs', { letter }) : translate('options.made', { letter, previous })),
      error: false,
    });
  };

  // A switch is a whole-house load committed with the main save, as a mode
  // switch is (#1036): nothing is stored while the saved house still opens,
  // a pending edit is saved first, and the incoming house is the main save
  // before it shows.
  const handleOpen = async (letter: OptionLetter) => {
    if (openingHouseNow() !== null) return refuse('opening');
    const asked = layoutStore.getState().layout;
    const target = optionLayout(asked, letter);
    if (!target) return refuse('missing');
    // The house on screen is none of the options: it is stored nowhere but
    // its restore point, so ask as any load over it asks.
    const attached = isAttached(asked.id);
    const takeOver = attached ? false : await askTakeOver(asked.id);
    if (takeOver === null) return;
    if (!attached && !(await confirmReplace(asked, { title: translate('options.openTitle', { letter }) }))) return;
    // The option's floor-plan image, when its copy names it by ref (#936),
    // before anything is stored: the switch itself must not wait.
    const resolved = await resolvePlanImage(target);
    // The house on screen now, after the waits.
    const current = layoutStore.getState().layout;
    if (current.id !== asked.id) return;
    if (openingHouseNow() !== null) return refuse('opening');
    const flushed = flushPendingSave();
    if (flushed !== 'saved') return refuse(flushed === 'newer' ? 'newer' : 'unsaved');
    const result = commitOptionSwitch(layoutStore.getState().layout, letter, resolved, { expectAttached: attached, takeOver });
    if (!result.ok) {
      // Another tab switched or forked meanwhile: the list shows this tab unattached now.
      if (result.reason === 'otherTab') refresh();
      return refuse(result.reason);
    }
    // The whole-house load: restore point, history commit, load, no goal for it.
    duringSwitch(() => snapshotBeforeReplace(current));
    history.commitNow();
    actions.applyLayout(result.layout);
    // The house a crash flush may write is the incoming one from here on.
    noteSwitchedHouse(layoutStore.getState().layout);
    markLayoutLoaded();
    selectOnly(null);
    // Undo must never carry one option's plan into another.
    history.clear(layoutStore.getState().layout);
    // Opened without its floor-plan image (#936): say why.
    const missing = pendingPlanImageRef(result.layout);
    if (missing !== undefined) notify(translate('notices.openedWithoutPlan', { reason: planImageProblemText(planImageProblem(missing)) }), 'error');
    setNote({ text: () => translate('options.opened', { letter }), error: false });
  };

  const handleDelete = async (letter: OptionLetter) => {
    const ok = await askConfirm({
      title: translate('options.deleteTitle', { letter }),
      body: translate('options.deleteBody'),
      confirmLabel: translate('options.delete'),
      danger: true,
    });
    if (!ok) return;
    const result = deleteOption(layoutStore.getState().layout, letter);
    if (result.ok) setNote(null);
    else refuse(result.reason);
  };

  const lockTitle = exploring ? { title: notWhileExploring() } : {};
  // The house on screen is none of its options: "Make" keeps it as one.
  const unattached = options.length > 0 && !options.some((option) => option.active);
  const keepLetter = unattached ? nextOptionLetter(houseId) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <InlineIcon name="copy" />
          {t('options.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">{t('options.help')}</p>
        <div className="flex gap-2">
          <Button
            size="sm"
            className="flex-1"
            disabled={exploring}
            {...(exploring ? lockTitle : { title: unattached ? t('options.keepAsHelp') : t('options.makeHelp') })}
            onClick={() => void handleMake()}
          >
            {keepLetter !== null ? t('options.keepAs', { letter: keepLetter }) : t('options.make')}
          </Button>
          {options.length >= 2 && (
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => setComparing(true)}>
              {t('options.compare')}
            </Button>
          )}
        </div>
        {unattached && <p className="text-xs text-muted-foreground">{t('options.unattached')}</p>}
        {note && (
          <p role={note.error ? 'alert' : 'status'} className={`text-xs ${note.error ? 'pc-danger-ink' : 'text-muted-foreground'}`}>
            {note.text()}
          </p>
        )}
        {options.length > 0 && (
          <ul className="space-y-1">
            {options.map((option) => (
              <li key={option.letter} className="flex items-center gap-2 rounded border p-2 text-xs">
                <PlanThumb
                  layout={option.active ? layout : (loaders.get(option.letter) ?? layout)}
                  width={THUMB_WIDTH}
                  height={THUMB_HEIGHT}
                  className="rounded border bg-muted shrink-0"
                  label={t('options.planOf', { letter: option.letter })}
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="font-medium">{t('options.optionName', { letter: option.letter })}</div>
                  <div className="text-muted-foreground truncate">
                    {option.active
                      ? t('options.openNow')
                      : option.savedAt !== null
                        ? t('options.savedAge', { age: formatAge(Date.now() - option.savedAt) })
                        : null}
                  </div>
                  {!option.active && (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 px-2"
                        disabled={exploring}
                        {...lockTitle}
                        aria-label={t('options.openNamed', { letter: option.letter })}
                        onClick={() => void handleOpen(option.letter)}
                      >
                        {t('options.open')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2"
                        disabled={exploring}
                        {...lockTitle}
                        aria-label={t('options.deleteNamed', { letter: option.letter })}
                        onClick={() => void handleDelete(option.letter)}
                      >
                        {t('options.delete')}
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {comparing && options.length >= 2 && (
          <Suspense fallback={null}>
            <OptionCompareDialog current={layout} options={options} onClose={() => setComparing(false)} />
          </Suspense>
        )}
      </CardContent>
    </Card>
  );
}
