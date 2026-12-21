'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useEditorView, useEditorViewActions } from '../contexts';
import { useCatalogShown } from '../hooks/use-app-mode';
import { useCareerLocks } from '../hooks/use-career';
import { armGhostPlacement, useRovingTiles, type RovingTileProps } from '../hooks/use-keyboard-placement';
import { useActiveFloorIndex, useBudgetRemaining } from '../hooks/use-layout-store';
import { useRefusal } from '../hooks/use-refusal';
import { useLanguage, useT } from '../hooks/use-t';
import { budgetBlockedReason } from '../lib/budget';
import { CATALOG_DRAG_MIME, catalogKey, catalogTileBlockedReason } from '../lib/catalog-drag';
import { catalogDragKey, withVariant } from '../lib/catalog-variants';
import { CCTV_MODELS } from '../lib/cctv-models';
import { CATEGORIES, FURNITURE_CATALOG } from '../lib/constants';
import { formatMoney } from '../lib/format';
import { catalogueName, categoryLabel, personBodyLabel, variantLabel } from '../lib/i18n/names';
import { Icon, iconForCategory, iconForItem, type PlotcraftIconName } from '../plotcraft/icon';
import { smallText } from '../plotcraft/type-floor';
import { CareerLockBadge } from './catalog-strip';
import { CctvMenu } from './cctv-menu';
import { PersonPortrait, useNextPersonBody, withNextPerson } from './person-picker';
import { useVariantPicks, VariantDots } from './variant-dots';
import type { CatalogItem, CategoryMeta, FurnitureCategory } from '../lib/types';

type FilterKey = 'all' | FurnitureCategory;

const COLUMNS = 3;

const COUNTS_BY_CATEGORY: ReadonlyMap<FurnitureCategory, number> = (() => {
  const counts = new Map<FurnitureCategory, number>();
  for (const item of FURNITURE_CATALOG) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  return counts;
})();

export interface FurnitureCatalogPanelProps {
  onAdd(item: CatalogItem): void;
}

export function FurnitureCatalogPanel({ onAdd }: FurnitureCatalogPanelProps): JSX.Element {
  const t = useT();
  const language = useLanguage();
  const activeFloorIndex = useActiveFloorIndex();
  // Hard budget (#463e): tiles over what's left grey out; null when off.
  const remaining = useBudgetRemaining();
  const refuse = useRefusal();
  // Career unlocks (#1026): game mode only; a locked tile shows its level.
  const { lockedLevel, lockReason } = useCareerLocks();
  const { pickOf, setPick } = useVariantPicks();
  const nextBody = useNextPersonBody();
  const [filter, setFilter] = useState<FilterKey>('all');
  // The search lives in the editor view store, shared with the 3D highlight;
  // subscribing here keeps a keystroke from re-rendering the drawer (#148).
  const query = useEditorView((state) => state.catalogQuery);
  const { setCatalogQuery: setQuery } = useEditorViewActions();
  // Game mode leaves CCTV and Wi-Fi out (#1028).
  const shown = useCatalogShown();

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return FURNITURE_CATALOG.filter((item: CatalogItem) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (!shown.item(item)) return false;
      if (!normalizedQuery) return true;
      // The shown name matches too, in the language shown (#1039).
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.type.toLowerCase().includes(normalizedQuery) ||
        catalogueName(item.type, item.name, item.openingStyle).toLowerCase().includes(normalizedQuery)
      );
    });
    // The shown names change with the language, which `catalogueName` reads itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, query, language, shown]);

  // Keyboard placement (#168): one tile in the Tab order, arrows rove the grid.
  const { gridRef, tileProps } = useRovingTiles(filtered.length, COLUMNS);

  return (
    // shrink-0: overflow-hidden gives a flex item min-height 0, so in the
    // drawer's flex column this card used to collapse to a sliver (#360).
    <Card className="shrink-0 overflow-hidden">
      <CardHeader className="space-y-3">
        <CardTitle className="flex items-center justify-between">
          <span>{t('aCatalogue.catalogue')}</span>
          <span className="text-[10px] font-normal text-muted-foreground">{t('aCatalogue.itemCount', { count: filtered.length })}</span>
        </CardTitle>
        <div className="relative">
          <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={t('aCatalogue.searchFurniture')}
            placeholder={t('aCatalogue.searchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="text-xs pl-8"
          />
        </div>
        <CategoryRail filter={filter} onSelect={setFilter} />
      </CardHeader>
      <CardContent className="pt-3">
        {filter === 'security' && shown.category('security') ? (
          <CctvMenu variant="panel" onAdd={onAdd} />
        ) : filtered.length === 0 ? (
          <p className="text-xs text-muted-foreground py-8 text-center">
            {t('aCatalogue.noMatch')}
            <br />
            {t('aCatalogue.tryBroader')}
          </p>
        ) : (
          <div ref={gridRef} className="grid grid-cols-3 gap-2 max-h-[460px] overflow-y-auto pr-1">
            {filtered.map((entry, index) => {
              // The tile places the colour its dots picked (#621).
              // A person tile places, and shows, the storey's next body (#1201).
              const item = withNextPerson(withVariant(entry, pickOf(entry)), nextBody);
              const blockedReason =
                catalogTileBlockedReason(item, activeFloorIndex) ?? lockReason(item.type) ?? budgetBlockedReason(item.price, remaining);
              const add = () => {
                // A greyed tile says why rather than doing nothing (#642).
                if (blockedReason) refuse(blockedReason);
                else onAdd(item);
              };
              return (
                <CatalogTile
                  key={catalogKey(entry)}
                  item={item}
                  entry={entry}
                  picked={pickOf(entry)}
                  onPick={(pick) => setPick(entry, pick)}
                  blockedReason={blockedReason}
                  onAdd={add}
                  roving={tileProps(index, add)}
                  lockedLevel={lockedLevel(item.type)}
                  overBudget={budgetBlockedReason(item.price, remaining) !== null}
                />
              );
            })}
          </div>
        )}
        <p className="text-[10px] text-muted-foreground mt-3 text-center">
          {t('aCatalogue.panelHint')}
        </p>
      </CardContent>
    </Card>
  );
}

interface CategoryRailProps {
  filter: FilterKey;
  onSelect(filter: FilterKey): void;
}

function CategoryRail({ filter, onSelect }: CategoryRailProps): JSX.Element {
  const t = useT();
  const shown = useCatalogShown();
  return (
    <div className="grid grid-cols-6 gap-1">
      <CategoryButton
        active={filter === 'all'}
        icon="sparkle"
        label={t('aCatalogue.all')}
        count={FURNITURE_CATALOG.filter((item) => shown.item(item)).length}
        onClick={() => onSelect('all')}
      />
      {CATEGORIES.filter((category) => shown.category(category.key)).map((category) => (
        <CategoryButton
          key={category.key}
          active={filter === category.key}
          icon={iconForCategory(category.key)}
          label={categoryLabel(category.key)}
          count={category.key === 'security' ? CCTV_MODELS.length : (COUNTS_BY_CATEGORY.get(category.key) ?? 0)}
          onClick={() => onSelect(category.key)}
        />
      ))}
    </div>
  );
}

interface CategoryButtonProps {
  active: boolean;
  icon: PlotcraftIconName;
  label: string;
  count: number;
  onClick(): void;
}

function CategoryButton({ active, icon, label, count, onClick }: CategoryButtonProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${label} (${count})`}
      aria-pressed={active}
      className={`flex flex-col items-center justify-center rounded-lg py-1.5 transition-all motion-reduce:transition-none ${
        active
          ? 'bg-amber-300 text-slate-900 shadow-md scale-[1.05]'
          : 'bg-muted/50 hover:bg-muted text-muted-foreground'
      }`}
    >
      <Icon name={icon} size={16} />
      <span className="pc-fit-clamp pc-fit-clamp--3 mt-0.5 truncate w-full text-center" style={{ fontSize: smallText(9) }}>{label}</span>
    </button>
  );
}

interface CatalogTileProps {
  /** The entry in the picked colour: what the tile places. */
  item: CatalogItem;
  /** The catalogue entry itself, with its colours (#621). */
  entry: CatalogItem;
  picked: number;
  onPick(index: number): void;
  /** Why the tile can't place on the active floor; it stays focusable so the roving grid keeps working. */
  blockedReason: string | null;
  onAdd(): void;
  roving: RovingTileProps;
  /** Greyed by the hard budget (#463e): the price line says so (no tooltip on touch). */
  overBudget?: boolean;
  /** Locked by the career (#1026): the level that opens it, shown on the tile. */
  lockedLevel?: number | null;
}

function CatalogTile({ item, entry, picked, onPick, blockedReason, onAdd, roving, overBudget, lockedLevel = null }: CatalogTileProps): JSX.Element {
  const t = useT();
  const blocked = blockedReason !== null;
  const name = catalogueName(item.type, item.name, item.openingStyle);
  const price = overBudget ? t('aCatalogue.overBudget') : formatMoney(item.price);
  // The colour the tile places, named (#621): "Sofa, Rust, $650".
  const variant = entry.variants?.[picked]?.name;
  // A person names the body it places (#1201), as a colour does.
  const colour = item.personBody ? personBodyLabel(item.personBody) : variant === undefined ? undefined : variantLabel(variant);
  const tile = (
    <button
      type="button"
      // A click or tap picks the item up as a placement ghost (#463 d).
      onClick={(event) => {
        if (!blocked) {
          armGhostPlacement();
          // Hand the keys to the ghost: a focused tile's Enter/Space would
          // start a second placement.
          event.currentTarget.blur();
        }
        onAdd();
      }}
      aria-disabled={blocked || undefined}
      {...(colour ? { 'aria-label': `${name}, ${colour}, ${price}` } : {})}
      title={
        blocked
          ? `${name} — ${blockedReason}`
          : t('aCatalogue.panelTileHint', { item: name })
      }
      {...roving}
      draggable={!blocked}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'copy';
        // The full key, not the bare type: Stairs and Winder Stairs share one (#370).
        event.dataTransfer.setData(CATALOG_DRAG_MIME, catalogDragKey(entry, picked));
        event.dataTransfer.setData('text/plain', item.name);
      }}
      className={`group relative flex flex-col items-stretch overflow-hidden rounded-xl border bg-card transition-all motion-reduce:transition-none shadow-sm ${
        blocked
          ? 'opacity-40 cursor-not-allowed'
          : 'hover:bg-muted hover:border-amber-300 active:scale-[0.97] cursor-grab active:cursor-grabbing hover:shadow-md'
      }`}
    >
      <div className="flex items-center justify-center aspect-square text-3xl bg-muted/40">
        {item.personBody ? (
          <PersonPortrait body={item.personBody} size={44} />
        ) : (
          <Icon name={iconForItem(item.type, item.category, item.openingStyle)} size={30} />
        )}
      </div>
      <div className="px-1.5 py-1 text-center">
        <p className="pc-fit-clamp text-[10px] leading-tight font-medium truncate">{name}</p>
        <p className="text-amber-400 font-semibold" style={{ fontSize: smallText(9) }}>
          {price}
        </p>
      </div>
    </button>
  );
  const badge = lockedLevel === null ? null : <CareerLockBadge level={lockedLevel} />;
  if (!entry.variants && !badge) return tile;
  return (
    <div className="pc-variant-tile">
      {tile}
      {badge}
      {entry.variants && <VariantDots entry={entry} picked={picked} onPick={onPick} />}
    </div>
  );
}

// Re-export so the existing TS surface area stays unchanged for unrelated callers.
export type { CategoryMeta };
