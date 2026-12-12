'use client';

import { useState } from 'react';
import { useEditorView } from '../contexts';
import { toggleFavouritePiece, useFavouritePieces, useRecentPieces } from '../hooks/catalogue-picks-store';
import { useCatalogShown } from '../hooks/use-app-mode';
import { useCareerLocks } from '../hooks/use-career';
import { armGhostPlacement, useRovingTiles, type RovingTileProps } from '../hooks/use-keyboard-placement';
import { useActiveFloorIndex, useBudgetRemaining } from '../hooks/use-layout-store';
import { useMediaQuery } from '../hooks/use-media-query';
import { useRefusal } from '../hooks/use-refusal';
import { useScrollCue } from '../hooks/use-scroll-cue';
import { useT } from '../hooks/use-t';
import { budgetBlockedReason } from '../lib/budget';
import { CATALOG_DRAG_MIME, catalogKey, catalogTileBlockedReason } from '../lib/catalog-drag';
import { catalogDragKey, withVariant } from '../lib/catalog-variants';
import { favouriteTiles, recentTiles } from '../lib/catalogue-picks';
import { FURNITURE_CATALOG } from '../lib/constants';
import { formatMoney } from '../lib/format';
import { catalogFitsItsTiles, catalogPageSize, COARSE_POINTER_QUERY, COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { catalogueName, personBodyLabel, variantLabel } from '../lib/i18n/names';
import { buildToolLabel, buildToolsTitle } from '../lib/modes';
import { Icon, iconForItem, type PlotcraftIconName } from '../plotcraft/icon';
import { capsTracking, smallText } from '../plotcraft/type-floor';
import { CctvMenu } from './cctv-menu';
import { PersonPortrait, useNextPersonBody, withNextPerson } from './person-picker';
import { useVariantPicks, VariantDots } from './variant-dots';
import type { PickedTile } from '../lib/catalogue-picks';
import type { CatalogItem, FurnitureCategory } from '../lib/types';

const PAGE_SIZE = 8;
const COLUMNS = 4;

export interface CatalogStripProps {
  category: FurnitureCategory | 'all';
  onAdd(item: CatalogItem): void;
}

export function CatalogStrip({ category, onAdd }: CatalogStripProps): JSX.Element {
  const t = useT();
  const activeFloorIndex = useActiveFloorIndex();
  const gameMode = useEditorView((state) => state.gameMode);
  // Hard budget (#463e): tiles over what's left grey out; null when off.
  const remaining = useBudgetRemaining();
  const refuse = useRefusal();
  // Career unlocks (#1026): game mode only; a locked tile shows its level.
  const { lockedLevel, lockReason } = useCareerLocks();
  const { pickOf, setPick } = useVariantPicks();
  const [page, setPage] = useState(0);
  // Favourites and Recent (#1116): the strip's own two lists, over the
  // category the tool picked; a new category opens on its own list.
  const [pickView, setPickView] = useState<PickView>('category');
  const favourites = useFavouritePieces();
  const recent = useRecentPieces();
  const choosePickView = (next: PickView) => {
    setPickView((current) => (current === next ? 'category' : next));
    setPage(0);
  };
  const [collapsed, setCollapsed] = useState(false);
  // Docked on a phone (#395): one row of every item, scrolled sideways,
  // instead of a two-row page with a pager.
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  // A tooltip never shows on touch, so tiles name their item there (#423).
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const showNames = touch || compact;

  // Game mode leaves CCTV and Wi-Fi out (#1028).
  const shown = useCatalogShown();
  const nextBody = useNextPersonBody();
  const listed: readonly PickedTile[] =
    pickView === 'favourites'
      ? favouriteTiles(FURNITURE_CATALOG, favourites)
      : pickView === 'recent'
        ? recentTiles(FURNITURE_CATALOG, recent)
        : (category === 'all' ? FURNITURE_CATALOG : FURNITURE_CATALOG.filter((item) => item.category === category)).map((entry) => ({ entry, variant: 0 }));
  const items = listed.filter((tile) => shown.item(tile.entry));
  const pageSize = catalogPageSize(items.length, compact, PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const visible = items.slice(safePage * pageSize, (safePage + 1) * pageSize);
  // No empty slots, no pager with nowhere to go (#684). The strip keeps its
  // frame: a resize per category would move the tool row under the finger and
  // reframe the scene on every tap. Favourites and Recent always show a full
  // page, so a short list never changes the strip's height (#1116).
  const fitted = pickView === 'category' && catalogFitsItsTiles(pages, touch);
  const emptyHint =
    items.length > 0 ? null : pickView === 'favourites' ? t('catalogueThree.favouritesEmpty') : pickView === 'recent' ? t('catalogueThree.recentEmpty') : null;

  // Keyboard placement (#168): one tile in the Tab order, arrows rove the grid.
  const { gridRef, tileProps } = useRovingTiles(visible.length, compact ? visible.length : COLUMNS);
  // The docked row scrolls sideways; its edges fade while it does.
  useScrollCue(gridRef, `${compact}:${category}:${pickView}`, 'x');

  const tileFor = (tile: PickedTile, index: number, docked: boolean) => {
    const { entry } = tile;
    // The tile places the colour its dots picked (#621). A Recent tile is the
    // piece in the colour it was placed in, its dots its own (#1116).
    const pickKey = pickView === 'recent' ? `recent:${catalogDragKey(entry, tile.variant)}` : catalogKey(entry);
    const picked = pickOf(entry, tile.variant, pickKey);
    // A person tile places, and shows, the storey's next body (#1201).
    const item = withNextPerson(withVariant(entry, picked), nextBody);
    const blockedReason =
      catalogTileBlockedReason(item, activeFloorIndex) ?? lockReason(item.type) ?? budgetBlockedReason(item.price, remaining);
    const add = () => {
      // A greyed tile says why rather than doing nothing (#642).
      if (blockedReason) refuse(blockedReason);
      else onAdd(item);
    };
    return (
      <CatalogTile
        key={pickView === 'recent' ? catalogDragKey(entry, tile.variant) : catalogKey(entry)}
        item={item}
        entry={entry}
        picked={picked}
        onPick={(pick) => setPick(entry, pick, pickKey)}
        blockedReason={blockedReason}
        onAdd={add}
        roving={tileProps(index, add)}
        lockedLevel={lockedLevel(item.type)}
        overBudget={budgetBlockedReason(item.price, remaining) !== null}
        favourite={favourites.includes(catalogKey(entry))}
        showName={docked || showNames}
        {...(docked ? { docked: true } : {})}
      />
    );
  };

  // Cameras get a dedicated, type-grouped menu rather than the paged grid.
  if (category === 'security' && pickView === 'category' && shown.category('security')) {
    return (
      <div
        className={`pointer-events-auto pc-glass pc-catalog-strip${collapsed ? '' : ' pc-catalog-strip--menu'}`}
        data-scene-occluder=""
        style={{ width: 540, maxWidth: '100%', padding: '10px 14px 12px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: collapsed ? 0 : 8 }}>
          <StripToggle
            label={t('aCatalogue.securityCameras')}
            collapsed={collapsed}
            onToggle={() => setCollapsed((c) => !c)}
          />
          <div style={{ flex: 1, height: 1, background: 'var(--pc-glass-inner)' }} />
          <PickViewSwitch view={pickView} onChoose={choosePickView} />
        </div>
        {!collapsed && (
        <div
          style={{
            flex: 1,
            background: 'rgba(0, 0, 0, 0.20)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: 14,
            padding: 8,
            boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.35)',
          }}
        >
          <CctvMenu variant="strip" onAdd={onAdd} />
        </div>
        )}
      </div>
    );
  }

  if (compact) {
    return (
      <div className="pointer-events-auto pc-glass pc-catalog-strip pc-catalog-strip--docked" data-scene-occluder="">
        <div
          ref={gridRef}
          role="group"
          aria-label={t('aCatalogue.catalogue')}
          className="pc-catalog-row"
          style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}
        >
          <PickViewSwitch view={pickView} onChoose={choosePickView} docked />
          {emptyHint && <EmptyHint text={emptyHint} docked />}
          {visible.map((tile, index) => tileFor(tile, index, true))}
        </div>
      </div>
    );
  }

  const categoryLabel =
    pickView === 'favourites'
      ? t('catalogueThree.favourites')
      : pickView === 'recent'
        ? t('catalogueThree.recent')
        : category === 'all'
          ? t('aCatalogue.all')
          : buildToolLabel(category);

  return (
    <div
      className="pointer-events-auto pc-glass pc-catalog-strip"
        data-scene-occluder=""
      style={{ width: 540, maxWidth: '100%', padding: '10px 14px 12px' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginBottom: collapsed ? 0 : 8,
        }}
      >
        <StripToggle
          label={t('common.labelledValue', { label: buildToolsTitle(gameMode), value: categoryLabel })}
          collapsed={collapsed}
          onToggle={() => setCollapsed((c) => !c)}
        />
        <div
          style={{ flex: 1, height: 1, background: 'var(--pc-glass-inner)' }}
        />
        <PickViewSwitch view={pickView} onChoose={choosePickView} />
        {!fitted && (
        <div
          className="pc-blurb"
          style={{
            fontSize: 11,
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {safePage + 1} / {pages}
        </div>
        )}
      </div>

      {!collapsed && (
      <div
        className="pc-catalog-pager"
        style={{
          display: 'grid',
          gridTemplateColumns: fitted ? '1fr' : '28px 1fr 28px',
          gap: 8,
          alignItems: 'stretch',
        }}
      >
        {!fitted && (
        <PageButton
          icon="chevL"
          label={t('aCatalogue.previous')}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          disabled={safePage === 0}
        />
        )}

        {/* Recessed inner panel — the catalog "well" that holds the tiles */}
        <div
          style={{
            background: 'rgba(0, 0, 0, 0.20)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: 14,
            padding: 8,
            boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.35)',
          }}
        >
          <div
            className="pc-hud-header"
            style={{
              fontSize: smallText(9),
              marginBottom: 6,
              opacity: 0.9,
              paddingLeft: 2,
            }}
          >
            {t('aCatalogue.catalogueSelection')}
          </div>
          <div
            ref={gridRef}
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${COLUMNS}, 1fr)`,
              gridTemplateRows: 'repeat(2, 1fr)',
              gap: 6,
            }}
          >
            {/* An empty Favourites or Recent says how to fill it, in the first row's place. */}
            {emptyHint && <EmptyHint text={emptyHint} />}
            {Array.from({ length: fitted ? visible.length : emptyHint ? COLUMNS : PAGE_SIZE }).map((_, index) => {
              const tile = visible[index];
              if (!tile) {
                return (
                  <div
                    key={index}
                    aria-hidden
                    className="pc-tile pc-tile--ghost"
                    style={{ height: 56 }}
                  />
                );
              }
              return tileFor(tile, index, false);
            })}
          </div>
        </div>

        {!fitted && (
        <PageButton
          icon="chevR"
          label={t('aCatalogue.next')}
          onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
          disabled={safePage >= pages - 1}
        />
        )}
      </div>
      )}
    </div>
  );
}

interface StripToggleProps {
  label: string;
  collapsed: boolean;
  onToggle(): void;
}

/** Strip header that doubles as the show/hide toggle. */
function StripToggle({ label, collapsed, onToggle }: StripToggleProps): JSX.Element {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      title={collapsed ? t('aCatalogue.showCatalogue') : t('aCatalogue.hideCatalogue')}
      className="pc-hud-header"
      style={{
        fontSize: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: 'inherit',
        padding: 0,
      }}
    >
      <span>{label}</span>
      <span
        aria-hidden
        className="pc-tile"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 24,
          height: 24,
          borderRadius: 6,
          fontSize: 12,
          color: 'var(--pc-cyan-glow)',
        }}
      >
        {collapsed ? '▸' : '▾'}
      </span>
    </button>
  );
}

interface PageButtonProps {
  icon: PlotcraftIconName;
  label: string;
  disabled: boolean;
  onClick(): void;
}

function PageButton({ icon, label, disabled, onClick }: PageButtonProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="pc-tile"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      <Icon name={icon} size={18} />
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
  /** Why the tile can't place on the active floor (#347); it stays focusable so the roving grid keeps working. */
  blockedReason: string | null;
  onAdd(): void;
  roving: RovingTileProps;
  /** Name the item under its icon: on touch, where the tooltip never shows (#423). */
  showName?: boolean;
  /** A tile on the docked phone row: fixed width so the row scrolls. */
  docked?: boolean;
  /** Greyed by the hard budget (#463e): where names show (touch), the price says so. */
  overBudget?: boolean;
  /** Locked by the career (#1026): the level that opens it, shown on the tile. */
  lockedLevel?: number | null;
  /** Starred into Favourites (#1116). */
  favourite?: boolean;
}

function CatalogTile({ item, entry, picked, onPick, blockedReason, onAdd, roving, showName, docked, overBudget, lockedLevel = null, favourite = false }: CatalogTileProps): JSX.Element {
  const t = useT();
  const icon = iconForItem(item.type, item.category, item.openingStyle);
  const blocked = blockedReason !== null;
  const name = catalogueName(item.type, item.name, item.openingStyle);
  const price = showName && overBudget ? t('aCatalogue.overBudget') : formatMoney(item.price);
  // The colour the tile places, named (#621): "Sofa, Rust, $650".
  const variant = entry.variants?.[picked]?.name;
  // A person names the body it places (#1201), as a colour does: "Adult, Woman, pink blouse".
  const colour = item.personBody ? personBodyLabel(item.personBody) : variant === undefined ? undefined : variantLabel(variant);
  const named = colour ? `${name}, ${colour}` : name;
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
      aria-label={`${named}, ${price}`}
      title={
        blocked
          ? `${name} — ${blockedReason}`
          : t('aCatalogue.stripTileHint', { item: name, price: formatMoney(item.price) })
      }
      {...roving}
      draggable={!blocked}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(CATALOG_DRAG_MIME, catalogDragKey(entry, picked));
        event.dataTransfer.setData('text/plain', item.name);
      }}
      // Docked: Hindi opens the name's lines for matras (#1160, globals.css).
      className={docked ? 'pc-tile pc-strip-tile' : 'pc-tile'}
      style={{
        height: 56,
        // Docked: wide and tall enough for a two-line name.
        ...(docked ? { width: 80, height: 64, flexShrink: 0 } : {}),
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        padding: 4,
        cursor: blocked ? 'not-allowed' : 'grab',
        opacity: blocked ? 0.35 : 1,
      }}
    >
      {item.personBody ? <PersonPortrait body={item.personBody} size={showName ? 22 : 26} /> : <Icon name={icon} size={showName ? 18 : 20} />}
      {showName && (
        <span
          className="pc-strip-name"
          style={{
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 600,
            fontSize: 10,
            color: 'var(--pc-paper)',
            lineHeight: 1.1,
            maxWidth: '100%',
            overflow: 'hidden',
            ...(docked
              ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', textAlign: 'center' }
              : { textOverflow: 'ellipsis', whiteSpace: 'nowrap' }),
          }}
        >
          {name}
        </span>
      )}
      <span
        style={{
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 700,
          // 10px where the names show (touch); the desktop grid keeps 9.
          fontSize: showName ? 10 : smallText(9),
          letterSpacing: capsTracking(0.03),
          color: 'var(--pc-money)',
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1,
        }}
      >
        {price}
      </span>
    </button>
  );
  // Locked by the career (#1026): the badge sits outside the tile's fade.
  const badge = lockedLevel === null ? null : <CareerLockBadge level={lockedLevel} />;
  return (
    <div className="pc-variant-tile" style={docked ? { flexShrink: 0 } : undefined}>
      {tile}
      {badge}
      {entry.variants && <VariantDots entry={entry} picked={picked} onPick={onPick} />}
      <FavouriteStar entry={entry} name={name} favourite={favourite} />
    </div>
  );
}

type PickView = 'category' | 'favourites' | 'recent';

/**
 * The star in a tile's bottom-right corner (#1116). Beside the tile button,
 * not in it, so starring never picks the item up; like the colour dots it
 * stays out of the Tab order, the grid's arrows rove the tiles.
 */
function FavouriteStar({ entry, name, favourite }: { entry: CatalogItem; name: string; favourite: boolean }): JSX.Element {
  const t = useT();
  const label = t(favourite ? 'catalogueThree.removeFavourite' : 'catalogueThree.addFavourite', { item: name });
  return (
    <button
      type="button"
      tabIndex={-1}
      className="pc-fav-star"
      aria-pressed={favourite}
      aria-label={label}
      title={label}
      onClick={() => toggleFavouritePiece(catalogKey(entry))}
    >
      <Icon name={favourite ? 'star-filled' : 'star'} size={12} />
    </button>
  );
}

/** The Favourites and Recent switches (#1116): each shows its list, pressed again the category. */
function PickViewSwitch({ view, onChoose, docked = false }: { view: PickView; onChoose(view: PickView): void; docked?: boolean }): JSX.Element {
  const t = useT();
  const switches: ReadonlyArray<{ key: Exclude<PickView, 'category'>; icon: PlotcraftIconName; label: string; title: string }> = [
    { key: 'favourites', icon: 'star', label: t('catalogueThree.favourites'), title: t('catalogueThree.showFavourites') },
    { key: 'recent', icon: 'clock', label: t('catalogueThree.recent'), title: t('catalogueThree.showRecent') },
  ];
  return (
    <div style={{ display: 'flex', gap: docked ? 6 : 4, flexShrink: 0 }}>
      {switches.map(({ key, icon, label, title }) => (
        <button
          key={key}
          type="button"
          className="pc-tile"
          aria-pressed={view === key}
          aria-label={label}
          title={title}
          onClick={() => onChoose(key)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: docked ? 40 : 24,
            height: docked ? 64 : 24,
            borderRadius: 6,
            padding: 0,
            cursor: 'pointer',
            color: view === key ? 'var(--pc-cyan-glow)' : 'inherit',
          }}
        >
          <Icon name={view === key && key === 'favourites' ? 'star-filled' : icon} size={docked ? 18 : 14} />
        </button>
      ))}
    </div>
  );
}

/** What an empty Favourites or Recent says, in a tile row's height. */
function EmptyHint({ text, docked = false }: { text: string; docked?: boolean }): JSX.Element {
  return (
    <p
      className="pc-blurb"
      style={{
        ...(docked ? { width: 200, flexShrink: 0 } : { gridColumn: `1 / span ${COLUMNS}` }),
        height: docked ? 64 : 56,
        margin: 0,
        display: 'flex',
        alignItems: 'center',
        padding: '0 8px',
        fontSize: 11,
        lineHeight: 1.3,
      }}
    >
      {text}
    </p>
  );
}

/** The level a locked tile opens at (#1026), on the tile and outside its fade. */
export function CareerLockBadge({ level }: { level: number }): JSX.Element {
  const t = useT();
  return (
    <span aria-hidden className="pc-career-lock">
      <Icon name="lock" size={8} />
      {t('careerProgress.lockedBadge', { level })}
    </span>
  );
}
