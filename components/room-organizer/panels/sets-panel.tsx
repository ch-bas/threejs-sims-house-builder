'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useRoomEditor } from '../contexts';
import { useLanguage, useT } from '../hooks/use-t';
import { askConfirm } from '../lib/confirm-dialog';
import {
  countUnreadableCustomSets,
  customSetToFurnitureSet,
  deleteCustomSet,
  listCustomSets,
  subscribeCustomSets,
  type CustomFurnitureSet,
} from '../lib/custom-sets';
import { FURNITURE_SETS, buildFurnitureSet, type FurnitureSet } from '../lib/furniture-sets';
import { setDescription, setLabel } from '../lib/i18n/names';
import { Icon, InlineIcon, type PlotcraftIconName } from '../plotcraft/icon';

/** A set's glyph (#438): the built-in sets by key, a player's own set as a box. */
const SET_ICONS: Record<string, PlotcraftIconName> = {
  dining: 'table', bedroom: 'bed', 'home-office': 'desk', 'kitchen-line': 'stove', lounge: 'sofa',
};
function setIcon(key: string): PlotcraftIconName {
  return (Object.hasOwn(SET_ICONS, key) ? SET_ICONS[key] : undefined) ?? 'box';
}

export interface SetsPanelProps {
  onAddSet(set: FurnitureSet): void;
}

export function SetsPanel({ onAddSet }: SetsPanelProps): JSX.Element {
  const t = useT();
  const { layout } = useRoomEditor();

  // Custom sets (#302) live in localStorage; the viewport chip saves them
  // from outside this panel, so re-read on its change signal.
  const [customSets, setCustomSets] = useState<CustomFurnitureSet[]>(() => listCustomSets());
  // Counted when the list is re-read, not on every layout edit (#340).
  const [unreadableSets, setUnreadableSets] = useState(() => countUnreadableCustomSets());
  useEffect(
    () =>
      subscribeCustomSets(() => {
        setCustomSets(listCustomSets());
        setUnreadableSets(countUnreadableCustomSets());
      }),
    []
  );

  // Custom sets place through the same `FurnitureSet` shape as the built-ins;
  // their description ("4 items · saved set") is text in the language shown.
  const language = useLanguage();
  const customTiles = useMemo(
    () => (language ? customSets.map((custom) => ({ custom, set: customSetToFurnitureSet(custom) })) : []),
    [customSets, language]
  );
  const sets = useMemo<readonly FurnitureSet[]>(
    () => [...FURNITURE_SETS, ...customTiles.map((tile) => tile.set)],
    [customTiles]
  );

  // A refused set used to be a silent no-op — the button just looked broken
  // (#135). Probe each set against the current room (pure + cheap: 4-5 items
  // per set) so tiles that can't place are disabled with a reason, including
  // sets that fit by size but would self-collide when squeezed in (#127).
  const placeable = useMemo(() => {
    const result = new Map<string, boolean>();
    for (const set of sets) {
      const probe = buildFurnitureSet(set, {
        idPrefix: 'probe',
        roomWidth: layout.width,
        roomDepth: layout.height,
      });
      result.set(set.key, probe.length > 0);
    }
    return result;
  }, [sets, layout.width, layout.height]);

  const renderTile = (set: FurnitureSet, onDelete?: () => void): JSX.Element => {
    const fits = placeable.get(set.key) ?? true;
    return (
      <div key={set.key} className="relative">
        <button
          type="button"
          disabled={!fits}
          onClick={() => fits && onAddSet(set)}
          title={fits ? undefined : t('panelsBHouse.setTooSmall')}
          className="w-full text-left p-2 rounded border hover:bg-accent transition-colors text-xs disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          <div className="flex items-center gap-2 font-medium">
            <InlineIcon name={setIcon(set.key)} gap={false} />
            {setLabel(set)}
          </div>
          <div className="text-muted-foreground mt-0.5">
            {fits ? setDescription(set) : t('panelsBHouse.roomTooSmall')}
          </div>
        </button>
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            aria-label={t('panelsBHouse.deleteSetNamed', { name: setLabel(set) })}
            title={t('panelsBHouse.deleteSetHint')}
            className="absolute top-1 right-1 h-5 w-5 rounded text-xs text-muted-foreground hover:text-destructive hover:bg-accent"
          >
            <Icon name="close" size={12} />
          </button>
        )}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="box" />{t('panelsBHouse.setsTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-2">
          {FURNITURE_SETS.map((set) => renderTile(set))}
        </div>
        {customTiles.length > 0 && (
          <>
            <div className="text-xs font-medium text-muted-foreground mt-3 mb-1">{t('panelsBHouse.yourSets')}</div>
            <div className="grid grid-cols-1 gap-2">
              {customTiles.map(({ custom, set }) =>
                renderTile(set, () => {
                  void askConfirm({
                    title: t('panelsBHouse.deleteSetTitle', { name: custom.name }),
                    body: t('panelsBHouse.deleteSetBody'),
                    confirmLabel: t('panelsBHouse.delete'),
                    danger: true,
                  }).then((ok) => {
                    if (ok) deleteCustomSet(custom.id);
                  });
                })
              )}
            </div>
          </>
        )}
        {unreadableSets > 0 && (
          <p role="status" className="text-[11px] text-muted-foreground mt-2">
            {t('panelsBHouse.unreadableSets', { count: unreadableSets })}
          </p>
        )}
        <p className="text-[11px] text-muted-foreground mt-2">{t('panelsBHouse.setsHelp')}</p>
      </CardContent>
    </Card>
  );
}
