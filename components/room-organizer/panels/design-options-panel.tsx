'use client';

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useRoomEditor, useSelection } from '../contexts';
import { markLayoutLoaded } from '../hooks/use-achievements';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { useTourPhase } from '../hooks/use-tour-phase';
import { askConfirm } from '../lib/confirm-dialog';
import {
  DESIGN_OPTIONS_KEY,
  deleteOption,
  listOptions,
  makeOption,
  optionLayout,
  subscribeOptions,
  switchOption,
  type OptionLetter,
  type OptionRefusal,
  type OptionSummary,
} from '../lib/design-options';
import { formatAge } from '../lib/format';
import { t as translate } from '../lib/i18n';
import { resolvePlanImage } from '../lib/plan-image-ref';
import { snapshotBeforeReplace } from '../lib/restore-point';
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
    case 'tour':
    case 'no-id':
    case 'unknown':
      return translate('options.cantNow');
  }
}

interface Note {
  text: () => string;
  error: boolean;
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
  const { layout, actions, history } = useRoomEditor();
  const { selectOnly } = useSelection();
  const [revision, setRevision] = useState(0);
  const [note, setNote] = useState<Note | null>(null);
  const [comparing, setComparing] = useState(false);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => subscribeOptions(refresh), [refresh]);
  // Another tab's change.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === DESIGN_OPTIONS_KEY) refresh();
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
  if (touring) return null;

  const handleMake = () => {
    const current = layoutStore.getState().layout;
    const before = listOptions(current.id).find((option) => option.active)?.letter ?? 'A';
    const result = makeOption(current);
    if (!result.ok) {
      setNote({ text: () => refusalText(result.reason), error: true });
      return;
    }
    setNote({ text: () => translate('options.made', { letter: result.letter, previous: before }), error: false });
  };

  const handleOpen = async (letter: OptionLetter) => {
    const asked = layoutStore.getState().layout;
    const target = optionLayout(asked, letter);
    if (!target) {
      setNote({ text: () => refusalText('missing'), error: true });
      return;
    }
    // The option's floor-plan image, when its copy names it by ref (#936),
    // before anything is stored: the switch itself must not wait.
    const resolved = await resolvePlanImage(target);
    // The house on screen now, after the wait.
    const current = layoutStore.getState().layout;
    if (current.id !== asked.id) return;
    const result = switchOption(current, letter);
    if (!result.ok) {
      setNote({ text: () => refusalText(result.reason), error: true });
      return;
    }
    const incoming: RoomLayout = { ...resolved, ...(result.layout.id ? { id: result.layout.id } : {}) };
    // A whole-house load: restore point, history commit, load, no goal for it.
    snapshotBeforeReplace(current);
    history.commitNow();
    actions.applyLayout(incoming);
    markLayoutLoaded();
    selectOnly(null);
    // Undo must never carry one option's plan into another.
    history.clear(layoutStore.getState().layout);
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
    setNote(result.ok ? null : { text: () => refusalText(result.reason), error: true });
  };

  const lockTitle = exploring ? { title: notWhileExploring() } : {};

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
            {...(exploring ? lockTitle : { title: t('options.makeHelp') })}
            onClick={handleMake}
          >
            {t('options.make')}
          </Button>
          {options.length >= 2 && (
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => setComparing(true)}>
              {t('options.compare')}
            </Button>
          )}
        </div>
        {note && (
          <p role={note.error ? 'alert' : 'status'} className={`text-xs ${note.error ? 'text-destructive' : 'text-muted-foreground'}`}>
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
                    {option.active ? t('options.openNow') : t('options.savedAge', { age: formatAge(Date.now() - option.savedAt) })}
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
