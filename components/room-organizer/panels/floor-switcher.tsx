'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useEditorViewActions, useLengthUnit, useViewSettings } from '../contexts';
import { useCareerLocks } from '../hooks/use-career';
import { layoutStore, useActiveFloorIndex, useLayoutActions, useLayoutStore } from '../hooks/use-layout-store';
import { useMediaQuery } from '../hooks/use-media-query';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { floorCloneRefusal, sellBackNoteFor } from '../lib/budget';
import { askConfirm } from '../lib/confirm-dialog';
import { MAX_FLOORS } from '../lib/constants';
import { formatMetres } from '../lib/format';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { floorLabel } from '../lib/i18n/names';
import { MAX_NAME_LENGTH } from '../lib/schema';
import { buildingHeight, storeyHeight } from '../lib/storeys';
import { isComposingKey } from '../lib/walk-input';
import { Icon } from '../plotcraft/icon';
import { holdBack } from './room-transfer-row';
import { DISABLED_TILE } from './wall-display-pill';

/** One floor's row, as a button or while its name is edited. */
const ROW_STYLE = { flex: 1, textAlign: 'left', padding: '6px 10px', borderRadius: 8 } as const;

export function FloorSwitcher(): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  // Layout slices come from the store via atomic selectors; view/toggle stay on
  // the context (mixed consumption — the incremental migration path).
  const floors = useLayoutStore((s) => s.layout.floors);
  const activeFloorIndex = useActiveFloorIndex();
  const actions = useLayoutActions();
  const view = useViewSettings('showAllFloors', 'view2D');
  const { toggle } = useEditorViewActions();
  const refuse = useRefusal();
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  // Keyboard rename closes into the row's rename button (#1307). Blur only
  // commits and leaves focus where the pointer went.
  const renameButtons = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocusTo = useRef<string | null>(null);
  useEffect(() => {
    if (renaming !== null) return;
    const id = restoreFocusTo.current;
    if (!id) return;
    restoreFocusTo.current = null;
    renameButtons.current.get(id)?.focus();
  }, [renaming]);

  // The career's storey limit in game mode (#1026), the app's otherwise.
  const { floorLimit } = useCareerLocks();
  const canAdd = floors.length < floorLimit.max;
  const maxTitle =
    floorLimit.nextLevel !== null && floors.length < MAX_FLOORS
      ? t('careerProgress.floorsLocked', { level: floorLimit.nextLevel })
      : t('aHeader.maxFloors', { max: MAX_FLOORS });
  const canRemove = floors.length > 1;

  const finishRename = (index: number, commit: boolean, restoreFocus: boolean) => {
    const floor = floors[index];
    if (!floor) return;
    if (commit) actions.renameFloor(index, draft.trim() || floor.name);
    if (restoreFocus) restoreFocusTo.current = floor.id;
    setRenaming(null);
  };

  // Render top-to-bottom (highest floor first) — matches real-world expectations.
  const orderedIndices = Array.from(
    { length: floors.length },
    (_, i) => floors.length - 1 - i
  );

  return (
    <div
      className="pc-glass pc-glass--dark"
      style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <div className="pc-floor-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h3
          className="pc-hud-header"
          style={{ fontSize: 12, margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <Icon name="stairs" size={14} />
          {t('aHeader.floors')}
        </h3>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            onClick={() => toggle('showAllFloors')}
            // The plan shows one floor: off in 2D (#444).
            disabled={view.view2D}
            aria-pressed={view.showAllFloors}
            aria-label={t('aHeader.allFloors')}
            className={`pc-tile${view.showAllFloors ? ' pc-tile--active' : ''}`}
            title={view.view2D ? t('aHeader.showAllSwitcher2D') : t('aHeader.showAllSwitcher')}
            style={{
              height: 26,
              padding: '0 10px',
              borderRadius: 8,
              fontFamily: 'var(--pc-font-display)',
              fontWeight: 700,
              fontSize: 10,
              letterSpacing: 'var(--pc-tr-caps)',
              textTransform: 'uppercase',
              ...(view.view2D ? DISABLED_TILE : {}),
            }}
          >
            {t('aHeader.all')}
          </button>
          <button
            type="button"
            onClick={() => {
              // Hard budget: say why instead of the reducer's silent
              // refusal (#588).
              const source = floors[activeFloorIndex];
              const refusal = source ? floorCloneRefusal(layoutStore.getState().layout, floorLabel(source), source.items) : null;
              if (refusal !== null) {
                refuse(refusal);
                return;
              }
              actions.duplicateFloor(activeFloorIndex);
            }}
            disabled={!canAdd}
            className="pc-tile"
            title={canAdd ? t('aHeader.duplicateFloor') : maxTitle}
            style={{
              height: 26,
              padding: '0 8px',
              borderRadius: 8,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontFamily: 'var(--pc-font-display)',
              fontWeight: 700,
              fontSize: 10,
              letterSpacing: 'var(--pc-tr-caps)',
              textTransform: 'uppercase',
              opacity: canAdd ? 1 : 0.35,
              cursor: canAdd ? 'pointer' : 'not-allowed',
            }}
          >
            <Icon name="copy" size={12} />
            {t('aHeader.clone')}
          </button>
          <button
            type="button"
            onClick={() => actions.addFloor()}
            disabled={!canAdd}
            className="pc-tile"
            title={canAdd ? t('aHeader.addEmptyFloor') : maxTitle}
            style={{
              height: 26,
              padding: '0 8px',
              borderRadius: 8,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontFamily: 'var(--pc-font-display)',
              fontWeight: 700,
              fontSize: 10,
              letterSpacing: 'var(--pc-tr-caps)',
              textTransform: 'uppercase',
              opacity: canAdd ? 1 : 0.35,
              cursor: canAdd ? 'pointer' : 'not-allowed',
            }}
          >
            <Icon name="plus" size={12} />
            {t('aHeader.floor')}
          </button>
        </div>
      </div>

      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {orderedIndices.map((index) => {
          const floor = floors[index];
          if (!floor) return null;
          const isActive = activeFloorIndex === index;
          const isRenaming = renaming === index;

          return (
            <li
              key={floor.id}
              className="pc-floor-row"
              style={{ display: 'flex', alignItems: 'center', gap: 4 }}
            >
              {/* The field replaces the button, never sits in it (#557). */}
              {isRenaming ? (
                <div
                  className={`pc-tile${isActive ? ' pc-tile--active' : ''}`}
                  aria-current={isActive ? 'true' : undefined}
                  style={ROW_STYLE}
                  // On press, not click: the field's blur swaps this row for
                  // the button before the release.
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) actions.setActiveFloorIndex(index);
                  }}
                >
                  <Input
                    autoFocus
                    aria-label={t('aHeader.floorName')}
                    value={draft}
                    maxLength={MAX_NAME_LENGTH}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (isComposingKey(event)) return;
                      if (event.key === 'Enter') {
                        // Prevented: focus moves to the rename button, and the
                        // same key press would click it and reopen the field.
                        event.preventDefault();
                        // A repeat is still the press that opened the field.
                        if (event.repeat) return;
                        finishRename(index, true, true);
                      } else if (event.key === 'Escape') {
                        // Handled here: cancel the rename without also closing
                        // the drawer this sits in (#152).
                        event.preventDefault();
                        finishRename(index, false, true);
                      }
                    }}
                    onBlur={() => finishRename(index, true, false)}
                    className="h-6 text-xs"
                  />
                </div>
              ) : (
              <button
                type="button"
                onClick={() => actions.setActiveFloorIndex(index)}
                className={`pc-tile${isActive ? ' pc-tile--active' : ''}`}
                aria-current={isActive ? 'true' : undefined}
                style={ROW_STYLE}
              >
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      setRenaming(index);
                      setDraft(floor.name);
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--pc-font-display)',
                        fontWeight: 700,
                        fontSize: 12,
                      }}
                    >
                      {floorLabel(floor)}
                    </span>
                    {/* Stacked so the storey height (#289) doesn't crowd the
                        name off its line in the 320px drawer. */}
                    <span
                      className="pc-blurb"
                      style={{
                        fontSize: 10,
                        lineHeight: 1.2,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                        textAlign: 'right',
                        display: 'flex',
                        flexDirection: 'column',
                        flexShrink: 0,
                      }}
                    >
                      <span>
                        {t('aHeader.itemCount', { count: floor.items.length })}
                      </span>
                      <span>{formatMetres(storeyHeight(floor), undefined, unit)}</span>
                    </span>
                  </span>
              </button>
              )}
              <Button
                ref={(node) => {
                  if (node) renameButtons.current.set(floor.id, node);
                  else renameButtons.current.delete(floor.id);
                }}
                size="sm"
                variant="ghost"
                // Focus comes back here while Enter may still be held (#1345).
                onKeyDown={holdBack}
                onClick={() => {
                  setRenaming(index);
                  setDraft(floor.name);
                }}
                aria-label={t('aHeader.renameFloor', { name: floorLabel(floor) })}
                className="h-7 w-7 p-0 text-slate-200 hover:text-white hover:bg-white/10"
                title={t('aHeader.rename')}
              >
                <Icon name="build" size={13} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (!canRemove) return;
                  if (floor.items.length === 0) {
                    actions.removeFloor(index);
                    return;
                  }
                  void askConfirm({
                    title: t('aHeader.removeFloorQuestion', { name: floorLabel(floor), count: floor.items.length }),
                    body: t('aHeader.undoBringsFloorBack', { note: sellBackNoteFor(layoutStore.getState().layout, floor.items) }),
                    confirmLabel: t('aHeader.removeFloor'),
                    danger: true,
                  }).then((ok) => {
                    if (!ok) return;
                    // By id: the floors may have moved while it asked.
                    const now = layoutStore.getState().layout.floors.findIndex((entry) => entry.id === floor.id);
                    if (now !== -1) actions.removeFloor(now);
                  });
                }}
                disabled={!canRemove}
                aria-label={t('aHeader.removeNamed', { name: floorLabel(floor) })}
                className="h-7 w-7 p-0 text-slate-200 hover:text-white hover:bg-white/10"
                title={t('aHeader.removeFloor')}
              >
                <Icon name="close" size={12} />
              </Button>
              <div className="pc-floor-move" style={{ display: 'flex', flexDirection: 'column' }}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => actions.reorderFloor(index, index + 1)}
                  disabled={index >= floors.length - 1}
                  aria-label={t('aHeader.moveNamedUp', { name: floorLabel(floor) })}
                  className="h-3.5 w-5 p-0 leading-none text-slate-200 hover:bg-white/10"
                  title={t('aHeader.moveUp')}
                >
                  <Icon name="arrowU" size={10} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => actions.reorderFloor(index, index - 1)}
                  disabled={index <= 0}
                  aria-label={t('aHeader.moveNamedDown', { name: floorLabel(floor) })}
                  className="h-3.5 w-5 p-0 leading-none text-slate-200 hover:bg-white/10"
                  title={t('aHeader.moveDown')}
                >
                  <Icon name="arrowD" size={10} />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {/* Storeys have had their own heights since #202, so the footer quotes
          the real stack instead of a fixed "3m" that a 2.5 m ground floor
          contradicts (#289). */}
      <p
        className="pc-blurb"
        style={{ fontSize: 10, margin: 0 }}
      >
        {t(touch ? 'aHeader.floorsFooterTouch' : 'aHeader.floorsFooter', { height: formatMetres(buildingHeight(floors), undefined, unit) })}
      </p>
    </div>
  );
}
