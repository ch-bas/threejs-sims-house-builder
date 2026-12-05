'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useRoomEditor } from '../contexts';
import { useT } from '../hooks/use-t';
import { useTourPhase } from '../hooks/use-tour-phase';
import { notify } from '../lib/editor-notices';
import { formatMoney } from '../lib/format';
import { itemLabel } from '../lib/i18n/names';
import { printInPopup, printWhenLoaded } from '../lib/plan-export/print-popup';
import { sheetDocument } from '../lib/plan-export/sheet-html';
import {
  MAX_NOTE_LENGTH,
  placeLabel,
  pruneMarks,
  readHouseMarks,
  shoppingGroups,
  shoppingSheetBody,
  shoppingText,
  shoppingTotals,
  subscribeShoppingList,
  withMark,
  writeHouseMarks,
  type HouseMarks,
  type ShoppingEntry,
} from '../lib/shopping-list';
import { InlineIcon } from '../plotcraft/icon';

/**
 * One house's ticks and notes (#1127), from their own key. While a shared
 * house is toured they are kept for the page only: nothing is written.
 */
function useHouseMarks(houseId: string | undefined, touring: boolean): [HouseMarks, (next: HouseMarks) => void] {
  const [marks, setMarks] = useState<HouseMarks>(() => (touring ? {} : readHouseMarks(houseId)));
  useEffect(() => {
    if (touring) {
      setMarks({});
      return undefined;
    }
    setMarks(readHouseMarks(houseId));
    return subscribeShoppingList(() => setMarks(readHouseMarks(houseId)));
  }, [houseId, touring]);
  const update = useCallback(
    (next: HouseMarks) => {
      setMarks(next);
      if (!touring) writeHouseMarks(houseId, next);
    },
    [houseId, touring]
  );
  return [marks, update];
}

/** A note typed in place, stored on blur or Enter. */
function NoteInput({ entry, onCommit }: { entry: ShoppingEntry; onCommit(note: string): void }): JSX.Element {
  const t = useT();
  const [text, setText] = useState(entry.note);
  useEffect(() => setText(entry.note), [entry.note]);
  return (
    <Input
      type="text"
      className="h-7 px-2 text-xs"
      value={text}
      maxLength={MAX_NOTE_LENGTH}
      placeholder={t('takeoff.notePlaceholder')}
      aria-label={t('takeoff.noteFor', { name: itemLabel(entry.item) })}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (text.trim() !== entry.note) onCommit(text);
      }}
      onKeyDown={(event) => {
        if (event.repeat) return;
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') setText(entry.note);
      }}
    />
  );
}

/**
 * The room-by-room checklist and shopping list (#1127): every item with its
 * price, a bought tick and a note, grouped by room, with what is left to
 * buy. Prints, or copies as plain text to send.
 */
export function ShoppingListPanel(): JSX.Element {
  const t = useT();
  const { layout } = useRoomEditor();
  const touring = useTourPhase() === 'touring';
  const [stored, setStored] = useHouseMarks(layout.id, touring);
  // Ticks for items no longer in the house are not shown, and go on the next write.
  const marks = useMemo(() => pruneMarks(stored, layout), [stored, layout]);
  const groups = useMemo(() => shoppingGroups(layout, marks), [layout, marks]);
  const totals = shoppingTotals(groups);
  const mark = (itemId: string, patch: { bought?: boolean; note?: string }): void => {
    const next = withMark(marks, itemId, patch);
    if (next !== marks) setStored(next);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <InlineIcon name="list" />
          {t('takeoff.shoppingTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <p className="text-muted-foreground">{touring ? t('takeoff.shoppingTourNote') : t('takeoff.shoppingIntro')}</p>
        {groups.length === 0 && <p>{t('takeoff.nothingToBuy')}</p>}
        {groups.map((group) => (
          <details key={group.key} className="space-y-1">
            <summary className="cursor-pointer">
              <span className="font-medium">{placeLabel(group.place, layout)}</span>
              <span className="text-muted-foreground">
                {' · '}
                {t('takeoff.groupProgress', { bought: group.entries.filter((entry) => entry.bought).length, count: group.entries.length })}
              </span>
            </summary>
            {group.entries.map((entry) => {
              const name = itemLabel(entry.item);
              return (
                <div key={entry.item.id} className="space-y-1">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 shrink-0 rounded border-gray-300"
                      checked={entry.bought}
                      aria-label={t('takeoff.boughtItem', { name })}
                      onChange={(event) => mark(entry.item.id, { bought: event.target.checked })}
                    />
                    <span className={`min-w-0 flex-1 truncate ${entry.bought ? 'text-muted-foreground line-through' : ''}`}>{name}</span>
                    <span className="shrink-0 font-medium">{formatMoney(entry.price)}</span>
                  </label>
                  <NoteInput entry={entry} onCommit={(note) => mark(entry.item.id, { note })} />
                </div>
              );
            })}
          </details>
        ))}
        {groups.length > 0 && (
          <p className="border-t pt-2 font-semibold" aria-live="polite">
            {t('takeoff.shoppingTotals', { total: formatMoney(totals.total), bought: formatMoney(totals.bought), left: formatMoney(totals.left) })}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="text-xs"
            disabled={groups.length === 0}
            onClick={() => {
              const text = shoppingText(layout, groups);
              const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
              if (!clipboard?.writeText) {
                notify(t('takeoff.copyFailed'), 'error');
                return;
              }
              clipboard.writeText(text).then(
                () => notify(t('takeoff.copied')),
                () => notify(t('takeoff.copyFailed'), 'error')
              );
            }}
          >
            <InlineIcon name="copy" />
            {t('takeoff.copyText')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-xs"
            disabled={groups.length === 0}
            onClick={() =>
              printInPopup('shopping', () =>
                Promise.resolve((popup: Window) => {
                  popup.document.write(sheetDocument(shoppingSheetBody(layout, groups)));
                  popup.document.close();
                  printWhenLoaded(popup);
                })
              )
            }
          >
            <InlineIcon name="printer" />
            {t('takeoff.print')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
