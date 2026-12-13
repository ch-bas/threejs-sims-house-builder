'use client';

import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useSelection } from '../contexts';
import { BACK_LAYER, useBackDismiss } from '../hooks/use-back-dismiss';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { useHalfWallGuard } from '../hooks/use-half-wall-guard';
import { useMediaQuery } from '../hooks/use-media-query';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { purchaseRefusal } from '../lib/budget';
import { placedItemVariants, takesColour } from '../lib/catalog-variants';
import { CCTV_MODELS, getCctvModel } from '../lib/cctv-models';
import { DEFAULT_VISION_FOV_DEG, DEFAULT_VISION_RANGE_M, FURNITURE_CATALOG } from '../lib/constants';
import { lockedNote } from '../lib/editor-notices';
import { isLightSwitch } from '../lib/electrical-types';
import { formatMetres, lengthSliderStep } from '../lib/format';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { plainLabel, type MessageId } from '../lib/i18n';
import { itemLabel, openingStyleLabel } from '../lib/i18n/names';
import { isOpening, isWallMounted } from '../lib/opening-snap';
import { doorStyle, opensToASide, openingStylePatch, windowStyle } from '../lib/opening-style';
import { doorTrackRefusalIn, openingOutsideSide } from '../lib/opening-walls';
import { COMPACT_OVERLAY_QUERY } from '../lib/overlay-queue';
import { isLandingShape, MAX_STAIRS_LEAD_IN, stairTurn, type StairTurn } from '../lib/stairs';
import { MAX_SILL_HEIGHT, MIN_SILL_HEIGHT, windowSillHeight } from '../lib/street';
import { PHOTO_TYPES } from '../lib/user-images';
import { halfWallRefusalIn } from '../lib/wall-edit';
import { Icon, iconForItem, type PlotcraftIconName } from '../plotcraft/icon';
import { smallText } from '../plotcraft/type-floor';
import { cctvTypeLabel } from './cctv-menu';
import { COLOR_SWATCHES, ColorSwatchPicker } from './color-swatch-picker';
import { DeliveryCheck, ItemRestRow, SwitchLinks } from './lazy-panels';
import { PersonBodyPicker, PersonPosePicker } from './person-picker';
import { DRAWER_FULL_SCREEN_QUERY } from './sidebar-tabs';
import { SliderRow } from './slider-row';
import { StairHeadroomNote } from './stair-headroom-note';
import type { DoorStyle, FurnitureItem, OpeningStyle, SofaShape, StairsShape, WindowStyle } from '../lib/types';

type ResizableDimension = 'width' | 'depth' | 'height';

interface DimensionConfig {
  label: MessageId;
  key: ResizableDimension;
  min: number;
  max: number;
}

const DIMENSIONS: readonly DimensionConfig[] = [
  { label: 'aItem.dimWidth', key: 'width',  min: 0.1, max: 5 },
  { label: 'aItem.dimDepth', key: 'depth',  min: 0.1, max: 5 },
  { label: 'aItem.dimHeight', key: 'height', min: 0.1, max: 3 },
];

/**
 * A range input clamps its value to `max`, so a Pine Tree (4.5 m) shown on a
 * 3 m slider shrank to 3 m on the first nudge (#547). The slider reaches the
 * item's own size and its catalogue size, whichever is larger.
 */
function sliderMax(dimension: DimensionConfig, item: FurnitureItem): number {
  const catalog = FURNITURE_CATALOG.find((entry) => entry.type === item.type);
  return Math.max(dimension.max, item[dimension.key], catalog?.[dimension.key] ?? 0);
}

export interface ItemContextPopoverProps {
  /** Why the item shows red, as a sentence; null when it stands clear (#627). */
  collision: string | null;
  /** What stands in a door's swing, or whose swing the item stands in: a warning, not a collision (#917). */
  swingNote?: string | null | undefined;
  onRemove(id: string): void;
  onDuplicate(id: string): void;
  onRotate(id: string): void;
  onToggleCameraBracket(id: string): void;
  onClose(): void;
  /** What Android back does while the popover is open: what Escape does; Close when absent (#926). */
  onBack?: (() => void) | undefined;
}

export function ItemContextPopover(props: ItemContextPopoverProps): JSX.Element {
  const t = useT();
  const { actions, recentColors, pushColor, layout } = useRoomEditor();
  const refuse = useRefusal();
  const refusedByHalfWall = useHalfWallGuard();
  const { selectedItem: item } = useSelection();
  const unit = useLengthUnit();
  // EXPLORE never edits the house, the 2D plan included (#643, #699): the
  // item can still be selected and inspected, but every control that would
  // change it is off, with the reason as its hint.
  const exploring = useExploring();
  const notWhileExploring = useNotWhileExploring();
  const dialogRef = useRef<HTMLDivElement>(null);
  // On a phone or a short screen the popover is a bottom sheet (globals.css,
  // "Overlays"): collapsed to the header and the action row so the selected
  // item stays in view above it, expanded on demand, and collapsed again for
  // each new selection.
  const sheet = useMediaQuery(COMPACT_OVERLAY_QUERY);
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  const expanded = item !== null && expandedFor === item.id;
  const sheetOpen = sheet && item !== null;
  // The phone HUD hides the catalog and build tools while the sheet is up,
  // and the camera framing treats the sheet as an occluder.
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const root = document.documentElement;
    root.dataset.sheetOpen = expanded ? 'expanded' : 'collapsed';
    return () => {
      delete root.dataset.sheetOpen;
    };
  }, [sheetOpen, expanded]);
  // Non-modal: move focus in so screen readers land in the dialog, and hand it
  // back when it closes (Close / Demolish / deselect) instead of dropping it
  // to <body> (#152). The container, not a button, takes focus so Enter/Space
  // can't trigger an action by accident. Escape is left to the global
  // shortcut (deselect), which also cancels an in-progress wall draft first.
  // After the effect above: closing unhides the dock, which may hold the tile
  // that focus returns to (#638). Selected on the scene there is nothing to
  // return to, so a keyboard close goes to the panels toggle.
  // A scene the keyboard is stepping through keeps focus (#650); Enter there
  // brings it in. Only the keyboard focuses the scene (viewport.tsx), so a
  // selection made with a click or a tap still brings focus in.
  useDialogFocus(item !== null, dialogRef, { returnHome: 'keyboard', yieldTo: '[data-scene-canvas]' });
  const underDrawer = useMediaQuery(DRAWER_FULL_SCREEN_QUERY);
  useBackDismiss(item !== null, BACK_LAYER.itemSheet, () => (props.onBack ?? props.onClose)());
  if (!item) return <></>;
  const { onClose } = props;
  const setExpanded = (next: boolean) => setExpandedFor(next ? item.id : null);
  // Why a control is off: exploring first, then the item's lock.
  const offHint = (lockedHint: string): string | undefined =>
    exploring ? notWhileExploring : item.locked ? lockedHint : undefined;
  const lockedOff = exploring || item.locked === true;
  const lockedHere = item.locked === true && !exploring;
  const variants = placedItemVariants(FURNITURE_CATALOG, item);
  // A dearer door or window type is a purchase (#922): the hard budget can refuse it, and says why.
  const changeStyle = (style: OpeningStyle): void => {
    const patch = openingStylePatch(item, style);
    const extra = (patch?.price ?? item.price ?? 0) - (item.price ?? 0);
    // A barn or pocket door needs room along its wall (#1034).
    const refusal =
      (patch ? doorTrackRefusalIn({ ...item, ...patch } as FurnitureItem, layout) ?? halfWallRefusalIn(item, { ...item, ...patch } as FurnitureItem, layout) : null) ??
      (extra > 0 ? purchaseRefusal(layout, extra) : null);
    if (refusal !== null) refuse(refusal);
    else actions.setOpeningStyle(item.id, style);
  };
  const colorPicker = (
    <ColorSwatchPicker
      variant="glass"
      value={item.color}
      // The entry's own colours first (#621); eight dots in all.
      named={variants}
      swatches={COLOR_SWATCHES.slice(0, Math.max(0, 8 - variants.length))}
      recent={recentColors.slice(0, 6)}
      // Guarded too: a disabled fieldset stops the browser's clicks, not a
      // dispatched event.
      onChange={(color) => {
        if (!exploring) actions.setColor(item.id, color);
      }}
      onCommit={(color) => {
        if (!exploring) pushColor(color);
      }}
    />
  );
  const exploreHint = exploring ? notWhileExploring : undefined;
  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="pc-glass pc-glass--dark pc-item-popover"
      role="dialog"
      aria-label={t('aItem.editItem', { item: itemLabel(item) })}
      data-sheet={expanded ? 'expanded' : 'collapsed'}
      data-focus-companion={underDrawer ? undefined : ''}
      style={{
        position: 'absolute',
        top: 130,
        right: 16,
        width: 296,
        padding: 0,
        overflow: 'hidden',
        // Above the drawer's backdrop (35) so its controls stay live while the
        // drawer is open, below the drawer itself (40) (#361).
        zIndex: 36,
      }}
    >
      <SheetHandle expanded={expanded} onExpandedChange={setExpanded} />
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '10px 12px',
          borderBottom: '1px solid var(--pc-glass-inner)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div
            style={{
              height: 32,
              width: 32,
              borderRadius: 10,
              background: 'rgba(127,243,255,0.18)',
              border: '1px solid var(--pc-cyan-glow)',
              display: 'grid',
              placeItems: 'center',
              color: 'var(--pc-cyan-glow)',
              boxShadow: 'var(--pc-halo-cyan-soft)',
            }}
            aria-hidden
          >
            <Icon name={iconForItem(item.type, item.category, item.openingStyle)} size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <p
              className="pc-body"
              style={{
                margin: 0,
                fontWeight: 700,
                fontFamily: 'var(--pc-font-display)',
                fontSize: 14,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {itemLabel(item)}
            </p>
            {sheet && lockedHere ? (
              // On the sheet the note takes this line, so a locked item
              // doesn't cost the scene a row (#635).
              <p role="note" className="pc-blurb" style={{ margin: 0, fontSize: 10 }}>
                {lockedNote(touch)}
              </p>
            ) : item.type === 'security-camera' ? (
              <p
                className="pc-blurb"
                style={{ margin: 0, fontSize: 10, color: 'var(--pc-cyan-glow)' }}
              >
                {(() => {
                  const model = getCctvModel(item.cctvModelId);
                  return model ? `${model.brand} ${model.model}` : t('aItem.customCamera');
                })()}
              </p>
            ) : (
              item.position && (
                <p
                  className="pc-blurb"
                  style={{
                    margin: 0,
                    fontSize: 10,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  }}
                >
                  {t('aItem.position', { x: formatMetres(item.position.x, 2, unit), z: formatMetres(item.position.z, 2, unit) })}
                </p>
              )
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          title={t('common.close')}
          className="pc-tile"
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="close" size={14} />
        </button>
      </header>

      <div
        className="pc-item-popover__body"
        style={{
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          // A door or window's rows (#922) would reach down over the cost
          // panel on a short desktop screen: its body scrolls first.
          maxHeight: isOpening(item.type) && !sheet ? OPENING_BODY_MAX_HEIGHT : 'calc(100vh - 180px)',
          overflowY: 'auto',
        }}
      >
        {exploring && (
          <p role="note" className="pc-body" style={{ margin: 0, fontSize: 11, opacity: 0.85 }}>
            {notWhileExploring}.
          </p>
        )}

        {props.collision !== null && (
          <div
            className="pc-body"
            style={{
              fontSize: 11,
              color: 'var(--pc-paper)',
              background: 'rgba(228,82,72,0.18)',
              border: '1px solid var(--pc-demolish)',
              borderRadius: 8,
              padding: '6px 8px',
            }}
          >
            {props.collision}
          </div>
        )}

        {/* Says why Rotate and Centre are off, which no tooltip does on touch (#635). */}
        {lockedHere && !sheet && (
          <p role="note" className="pc-body" style={{ margin: 0, fontSize: 11 }}>
            {lockedNote(touch)}
          </p>
        )}

        {/* A collapsed sheet shows only the warning and the action row; the
            `pc-sheet-more` wrappers are `display: contents` everywhere else. */}
        <div className="pc-sheet-more">
          {props.swingNote && (
            <div
              role="note"
              className="pc-body"
              style={{
                fontSize: 11,
                color: 'var(--pc-paper)',
                background: 'rgba(245,158,11,0.16)',
                border: '1px solid rgba(245,158,11,0.8)',
                borderRadius: 8,
                padding: '6px 8px',
              }}
            >
              {props.swingNote}
            </div>
          )}

          {item.type === 'security-camera' && (
            <CameraModelCard
              disabled={exploring}
              modelId={item.cctvModelId ?? ''}
              fov={item.visionFov ?? DEFAULT_VISION_FOV_DEG}
              range={item.visionRange ?? DEFAULT_VISION_RANGE_M}
              onPickModel={(modelId) => {
                const model = getCctvModel(modelId);
                if (model) {
                  actions.updateItem(item.id, {
                    cctvModelId: model.id,
                    visionFov: model.fov,
                    visionRange: model.range,
                  });
                } else {
                  actions.updateItem(item.id, { cctvModelId: '' });
                }
              }}
              onSetFov={(value) => actions.updateItem(item.id, { visionFov: value, cctvModelId: '' })}
              onSetRange={(value) => actions.updateItem(item.id, { visionRange: value, cctvModelId: '' })}
            />
          )}

          {item.type === 'security-camera' && (
            <button
              type="button"
              onClick={() => props.onToggleCameraBracket(item.id)}
              aria-pressed={item.cameraBracket === true}
              disabled={lockedOff}
              title={offHint(t('aItem.lockedMount'))}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 8,
                cursor: lockedOff ? 'not-allowed' : 'pointer',
                opacity: lockedOff ? 0.5 : 1,
                border: '1px solid rgba(255,255,255,0.12)',
                background: item.cameraBracket ? 'rgba(56,189,248,0.18)' : 'rgba(255,255,255,0.04)',
                color: 'inherit',
                textAlign: 'left',
                font: 'inherit',
              }}
            >
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>{t('aItem.bracket')}</span>
                <span style={{ fontSize: 10.5, opacity: 0.85 }}>
                  {item.cameraBracket
                    ? t('aItem.bracketOn')
                    : t('aItem.bracketOff')}
                </span>
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.9 }}>
                {item.cameraBracket ? t('aItem.on') : t('aItem.off')}
              </span>
            </button>
          )}

        </div>

        <div className="pc-item-actions" style={{ display: 'grid', gridTemplateColumns: `repeat(${sheet ? 6 : 5}, 1fr)`, gap: 4 }}>
          <ActionTile
            icon="rotate"
            label={t('aItem.rotate')}
            disabled={lockedOff}
            title={offHint(t('aItem.lockedRotate'))}
            onClick={() => props.onRotate(item.id)}
          />
          <ActionTile
            icon="mirror"
            label={t('aItem.mirror')}
            active={item.mirrored}
            disabled={lockedOff}
            title={offHint(t('aItem.lockedMirror'))}
            onClick={() => {
              // A mirrored barn or pocket door runs its track the other way (#1034).
              const refusal = doorTrackRefusalIn({ ...item, mirrored: !item.mirrored }, layout);
              if (refusal !== null) refuse(refusal);
              else actions.toggleMirror(item.id);
            }}
          />
          <ActionTile
            icon={item.locked ? 'lock' : 'unlock'}
            label={item.locked ? t('aItem.unlock') : t('aItem.lock')}
            active={item.locked}
            disabled={exploring}
            title={exploreHint}
            onClick={() => actions.setLocked(item.id, !item.locked)}
          />
          <ActionTile
            icon="copy"
            label={t('aItem.copy')}
            disabled={exploring}
            title={exploreHint}
            onClick={() => props.onDuplicate(item.id)}
          />
          <ActionTile
            icon="target"
            label={t('aItem.centre')}
            disabled={isWallMounted(item.type) || lockedOff}
            title={
              exploring
                ? notWhileExploring
                : isWallMounted(item.type)
                  ? t('aItem.wallMounted')
                  : item.locked
                    ? t('aItem.lockedMove')
                    : undefined
            }
            onClick={() => actions.moveItem(item.id, 0, 0)}
          />
          {/* The bottom sheet's sixth action, one tap from the collapsed
              sheet (#675), in place of the long button below. */}
          {sheet && (
            <ActionTile
              icon="demolish"
              label={t('aItem.demolish')}
              className="pc-sheet-demolish"
              disabled={exploring}
              title={exploreHint}
              onClick={() => props.onRemove(item.id)}
            />
          )}
        </div>

        <div className="pc-sheet-more">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DIMENSIONS.map((dimension) => (
              <SliderRow
                key={dimension.key}
                label={t(dimension.label)}
                min={dimension.min}
                max={sliderMax(dimension, item)}
                step={lengthSliderStep(0.1, unit)}
                value={item[dimension.key]}
                format={(v) => formatMetres(v, 2, unit)}
                onChange={(value) => {
                  if (!refusedByHalfWall(item, { [dimension.key]: value })) actions.resizeItem(item.id, dimension.key, value);
                }}
                labelWidth={14}
                uppercaseLabel={false}
                disabled={lockedOff}
                title={offHint(t('aItem.lockedResize'))}
              />
            ))}
          </div>

          <DeliveryCheck item={item} />

          {item.type === 'sofa' && (
            <SofaShapeSegmented
              value={item.sofaShape ?? 'standard'}
              disabled={lockedOff}
              title={offHint('Locked — unlock to reshape')}
              onChange={(shape) => actions.setSofaShape(item.id, shape)}
            />
          )}

          {/* The type-specific controls the Style tab has, where players
              look first (#458). Locked like W/D/H: they reshape the item. */}
          {item.type === 'stairs' && (
            <>
              <StairHeadroomNote item={item} />
              <SegmentedRow
                label={t('aItem.stairs')}
                compact
                columns={2}
                value={item.stairsShape ?? 'straight'}
                options={STAIRS_SHAPES}
                labelWidth={TYPE_LABEL_WIDTH}
                disabled={lockedOff}
                title={offHint('Locked — unlock to reshape')}
                onChange={(shape) => actions.setStairsShape(item.id, shape)}
              />
              {isLandingShape(item.stairsShape) && (
                <SegmentedRow
                  label={t('stairShapes.turn')}
                  value={stairTurn(item)}
                  options={STAIR_TURNS}
                  labelWidth={TYPE_LABEL_WIDTH}
                  disabled={lockedOff}
                  title={offHint(t('aItem.lockedMirror'))}
                  onChange={(turn) => {
                    if (turn !== stairTurn(item)) actions.toggleMirror(item.id);
                  }}
                />
              )}
              {item.stairsShape === 'winder' && (
                <SliderRow
                  label={t('aItem.leadIn')}
                  min={0}
                  max={MAX_STAIRS_LEAD_IN}
                  step={1}
                  value={item.stairsLeadIn ?? 0}
                  format={(v) => t('aItem.steps', { count: v })}
                  onChange={(value) => actions.setStairsShape(item.id, 'winder', value)}
                  labelWidth={TYPE_LABEL_WIDTH}
                  disabled={lockedOff}
                  title={offHint('Locked — unlock to reshape')}
                />
              )}
            </>
          )}

          {item.type === 'door' && (
            <SegmentedRow
              label={t('aItem.type')}
              compact
              value={doorStyle(item)}
              // A pocket door needs a partition to slide into (#1034).
              options={openingOutsideSide(item, layout) === 0 || doorStyle(item) === 'pocket' ? DOOR_STYLE_OPTIONS : DOOR_STYLE_OPTIONS.filter((option) => option.key !== 'pocket')}
              labelWidth={TYPE_LABEL_WIDTH}
              disabled={lockedOff}
              title={offHint(t('aItem.lockedDoor'))}
              onChange={(style) => changeStyle(style)}
            />
          )}

          {item.type === 'window' && (
            <SegmentedRow
              label={t('aItem.type')}
              compact
              value={windowStyle(item)}
              options={WINDOW_STYLE_OPTIONS}
              labelWidth={TYPE_LABEL_WIDTH}
              disabled={lockedOff}
              title={offHint(t('aItem.lockedWindow'))}
              onChange={(style) => changeStyle(style)}
            />
          )}

          {opensToASide(item) && (
            <SegmentedRow
              label={t('aItem.opens')}
              compact
              value={item.swingOut ? 'out' : 'in'}
              options={DOOR_SWING_SIDES}
              labelWidth={TYPE_LABEL_WIDTH}
              disabled={lockedOff}
              title={offHint(t('aItem.lockedSwing'))}
              onChange={(side) => {
                if ((side === 'out') !== (item.swingOut === true)) actions.toggleSwingOut(item.id);
              }}
            />
          )}

          {item.type === 'window' && (
            <SliderRow
              label={t('aItem.sill')}
              min={MIN_SILL_HEIGHT}
              max={MAX_SILL_HEIGHT}
              step={lengthSliderStep(0.05, unit)}
              value={windowSillHeight(item)}
              format={(v) => formatMetres(v, 2, unit)}
              onChange={(value) => {
                if (!refusedByHalfWall(item, { sillHeight: value })) actions.setSillHeight(item.id, value);
              }}
              labelWidth={TYPE_LABEL_WIDTH}
              disabled={lockedOff}
              title={offHint(t('aItem.lockedSill'))}
            />
          )}

          {(item.isWiFiAccessPoint || item.isCCTV) && (
            <SliderRow
              label={item.isWiFiAccessPoint ? t('aItem.signal') : t('aItem.coverage')}
              value={item.signalRange ?? (item.isWiFiAccessPoint ? 10 : 8)}
              min={2}
              max={item.isWiFiAccessPoint ? 20 : 15}
              step={lengthSliderStep(0.5, unit)}
              format={(v) => formatMetres(v, 1, unit)}
              onChange={(value) => actions.setSignalRange(item.id, value)}
              disabled={exploring}
              title={exploreHint}
            />
          )}

          {/* The electrical layer (#1112): the lights a switch controls. */}
          {isLightSwitch(item.type) && <SwitchLinks item={item} />}

          {/* Free stacking (#1115): what a small item stands on. */}
          <ItemRestRow item={item} />
          {/* The player's own photo (#1111), loaded on first use. */}
          {PHOTO_TYPES.has(item.type) && (
            <Suspense fallback={null}>
              <ItemPhoto item={item} />
            </Suspense>
          )}

          {/* A person wears its body's own clothes: no colour to pick, but who they are (#1201). */}
          {item.type === 'person' && (
            <PersonBodyPicker
              item={item}
              labelWidth={TYPE_LABEL_WIDTH}
              disabled={exploring}
              title={exploring ? notWhileExploring : undefined}
              onPick={(body) => actions.setPersonBody(item.id, body)}
            />
          )}
          {item.type === 'person' && (
            <PersonPosePicker
              item={item}
              labelWidth={TYPE_LABEL_WIDTH}
              disabled={exploring}
              title={exploring ? notWhileExploring : undefined}
              onPick={(pose) => actions.setPersonPose(item.id, pose)}
              onPickSeated={(pose) => actions.setSeatPose(item.id, pose)}
            />
          )}
          {!takesColour(item.type) ? null : exploring ? (
            // The picker has no disabled state of its own; a disabled
            // fieldset turns off its colour input and swatches.
            <fieldset disabled title={notWhileExploring} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, opacity: 0.45 }}>
              {colorPicker}
            </fieldset>
          ) : (
            colorPicker
          )}

          <button
            type="button"
            onClick={() => props.onRemove(item.id)}
            disabled={exploring}
            {...(exploring ? { title: notWhileExploring } : {})}
            className="pc-tile"
            style={{
              ...(exploring ? { opacity: 0.4, cursor: 'not-allowed' } : {}),
              width: '100%',
              height: 34,
              borderRadius: 10,
              display: sheet ? 'none' : 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              color: 'var(--pc-demolish-ink)',
              borderColor: 'rgba(228,82,72,0.5)',
              background: 'rgba(228,82,72,0.10)',
              fontFamily: 'var(--pc-font-display)',
              fontWeight: 700,
              fontSize: 12,
              letterSpacing: 'var(--pc-tr-caps)',
              textTransform: 'uppercase',
            }}
          >
            <Icon name="demolish" size={16} />
            {t('aItem.demolish')}
          </button>
        </div>
      </div>
    </div>
  );
}

const ItemPhoto = lazy(() => import('./item-photo').then((module) => ({ default: module.ItemPhoto })));

/** Vertical travel on the handle that counts as a swipe rather than a tap. */
const SWIPE_PX = 16;

/**
 * The bottom sheet's grab handle (phones and short screens; hidden by CSS
 * elsewhere). A tap toggles; a swipe up expands, a swipe down collapses.
 */
function SheetHandle({
  expanded,
  onExpandedChange,
}: {
  expanded: boolean;
  onExpandedChange(next: boolean): void;
}): JSX.Element {
  const t = useT();
  const swipe = useRef<{ y: number; handled: boolean } | null>(null);
  const label = expanded ? t('aItem.fewerOptions') : t('aItem.allOptions');
  return (
    <button
      type="button"
      className="pc-sheet-handle"
      aria-expanded={expanded}
      aria-label={label}
      title={label}
      onPointerDown={(event) => {
        swipe.current = { y: event.clientY, handled: false };
      }}
      onPointerUp={(event) => {
        const start = swipe.current;
        if (!start) return;
        const dy = event.clientY - start.y;
        if (Math.abs(dy) < SWIPE_PX) return;
        start.handled = true;
        onExpandedChange(dy < 0);
      }}
      onClick={() => {
        const start = swipe.current;
        swipe.current = null;
        if (start?.handled) return;
        onExpandedChange(!expanded);
      }}
    >
      <span aria-hidden className="pc-sheet-handle__bar" />
    </button>
  );
}

interface ActionTileProps {
  icon: PlotcraftIconName;
  label: string;
  onClick(): void;
  active?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Tooltip override — used to explain why a disabled tile can't act. */
  title?: string | undefined;
  className?: string | undefined;
}

function ActionTile({ icon, label, onClick, active, disabled, title, className }: ActionTileProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      // The visible label may carry break points (U+00AD, #1044); the name and tooltip get the plain word.
      title={title ?? plainLabel(label)}
      aria-label={plainLabel(label)}
      className={`pc-tile${active ? ' pc-tile--active' : ''}${className ? ` ${className}` : ''}`}
      style={{
        padding: 6,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        borderRadius: 10,
        ...(disabled ? { opacity: 0.4, cursor: 'not-allowed' } : {}),
      }}
    >
      <Icon name={icon} size={16} />
      <span
        style={{
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 600,
          fontSize: smallText(9),
          letterSpacing: 'var(--pc-tr-caps)',
          textTransform: 'uppercase',
          color: active ? 'var(--pc-cyan-glow)' : 'var(--pc-paper-soft)',
        }}
      >
        {label}
      </span>
    </button>
  );
}

interface SofaShapeSegmentedProps {
  value: SofaShape;
  onChange(value: SofaShape): void;
  disabled?: boolean | undefined;
  title?: string | undefined;
}

const SOFA_SHAPES: ReadonlyArray<SegmentOption<SofaShape>> = [
  { key: 'standard', label: 'aItem.sofaStandard' },
  { key: 'L-shape', label: 'aItem.sofaL' },
  { key: 'U-shape', label: 'aItem.sofaU' },
];

/** Label column of the stairs and window rows: wide enough for "Lead-in" on one line. */
const TYPE_LABEL_WIDTH = 58;

/** The tallest a door or window popover's body grows on a desktop, clear of the cost panel below it. */
const OPENING_BODY_MAX_HEIGHT = 'max(220px, calc(100vh - 480px))';

const STAIRS_SHAPES: ReadonlyArray<SegmentOption<StairsShape>> = [
  { key: 'straight', label: 'aItem.stairsStraight' },
  { key: 'winder', label: 'aItem.stairsWinder' },
  { key: 'l-landing', label: 'stairShapes.lShaped' },
  { key: 'u-landing', label: 'stairShapes.uShaped' },
];
/** Which way an L or U turns (#1180): the mirror, named the way a climber turns. */
const STAIR_TURNS: ReadonlyArray<SegmentOption<StairTurn>> = [
  { key: 'left', label: 'stairShapes.turnLeft' },
  { key: 'right', label: 'stairShapes.turnRight' },
];

/** Door and window types (#922). */
const DOOR_STYLE_OPTIONS: ReadonlyArray<SegmentOption<DoorStyle>> = [
  { key: 'single', label: () => openingStyleLabel('door', 'single') },
  { key: 'double', label: () => openingStyleLabel('door', 'double') },
  { key: 'sliding', label: () => openingStyleLabel('door', 'sliding') },
  { key: 'arch', label: () => openingStyleLabel('door', 'arch') },
  // Catalogue II (#1034)
  { key: 'french', label: () => openingStyleLabel('door', 'french') },
  { key: 'glazed', label: () => openingStyleLabel('door', 'glazed') },
  { key: 'barn', label: () => openingStyleLabel('door', 'barn') },
  { key: 'pocket', label: () => openingStyleLabel('door', 'pocket') },
  { key: 'bifold', label: () => openingStyleLabel('door', 'bifold') },
  { key: 'garage', label: () => openingStyleLabel('door', 'garage') },
  { key: 'sidelights', label: () => openingStyleLabel('door', 'sidelights') },
];
const WINDOW_STYLE_OPTIONS: ReadonlyArray<SegmentOption<WindowStyle>> = [
  { key: 'standard', label: () => openingStyleLabel('window', 'standard') },
  { key: 'tall', label: () => openingStyleLabel('window', 'tall') },
  { key: 'fixed', label: () => openingStyleLabel('window', 'fixed') },
  // Catalogue II (#1034)
  { key: 'round', label: () => openingStyleLabel('window', 'round') },
  { key: 'casement', label: () => openingStyleLabel('window', 'casement') },
  { key: 'arched', label: () => openingStyleLabel('window', 'arched') },
  { key: 'strip', label: () => openingStyleLabel('window', 'strip') },
  { key: 'shuttered', label: () => openingStyleLabel('window', 'shuttered') },
  // #621
  { key: 'sash', label: () => openingStyleLabel('window', 'sash') },
  { key: 'slider', label: () => openingStyleLabel('window', 'slider') },
];

/** Which side of its wall a door opens to (#917): into the room it faces, or out of it. */
const DOOR_SWING_SIDES: ReadonlyArray<SegmentOption<'in' | 'out'>> = [
  { key: 'in', label: 'aItem.swingIn' },
  { key: 'out', label: 'aItem.swingOut' },
];

function SofaShapeSegmented({ value, onChange, disabled, title }: SofaShapeSegmentedProps): JSX.Element {
  const t = useT();
  return (
    <SegmentedRow label={t('aItem.sofa')} value={value} options={SOFA_SHAPES} onChange={onChange} disabled={disabled} title={title} />
  );
}

/** A compact row of more than four choices wraps onto rows of this many, so every label fits (#1034). */
const COMPACT_ROW_COLUMNS = 3;

interface SegmentOption<T extends string> {
  key: T;
  /** A message, or the shown name when one comes from the catalogue (door and window types). */
  label: MessageId | (() => string);
}

interface SegmentedRowProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange(value: T): void;
  /** Label column width (px). */
  labelWidth?: number;
  disabled?: boolean | undefined;
  /** Tooltip explaining why the row is disabled. */
  title?: string | undefined;
  /**
   * Door and window rows (#922): the label keeps its width and the choices
   * share what is left, untracked, so a row of four lines up with a row of two.
   * Past four choices they wrap onto rows of three (#1034).
   */
  compact?: boolean;
  /** A compact row's choices per line, when not the default (the stair shapes' two, #1180). */
  columns?: number;
}

function SegmentedRow<T extends string>({ label, value, options, onChange, labelWidth = 48, disabled, title, compact = false, columns }: SegmentedRowProps<T>): JSX.Element {
  const t = useT();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span
        className="pc-row-label"
        style={{
          width: labelWidth,
          ...(compact ? { flexShrink: 0 } : {}),
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 600,
          fontSize: 10,
          letterSpacing: 'var(--pc-tr-caps)',
          textTransform: 'uppercase',
          color: 'var(--pc-paper-soft)',
        }}
      >
        {label}
      </span>
      <div
        role="group"
        aria-label={label}
        style={{ flex: 1, display: 'grid', gridTemplateColumns: compact ? `repeat(${columns ?? (options.length > 4 ? COMPACT_ROW_COLUMNS : options.length)}, minmax(0, 1fr))` : `repeat(${options.length}, 1fr)`, gap: 4 }}
      >
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => onChange(option.key)}
            aria-pressed={value === option.key}
            disabled={disabled}
            title={title}
            className={`pc-tile${value === option.key ? ' pc-tile--active' : ''}`}
            style={{
              // No opacity: the shape is a value to read, locked or not (#640).
              // The choice keeps its active look; the others step back.
              ...(disabled ? { cursor: 'not-allowed' } : {}),
              ...(disabled && value !== option.key
                ? { borderStyle: 'dashed', boxShadow: 'none', background: 'transparent', color: 'rgba(255, 255, 255, 0.62)' }
                : {}),
              padding: compact ? '4px 2px' : '4px 6px',
              // One line per choice (#1034): a hyphen must not break "Bi-fold".
              ...(compact ? { whiteSpace: 'nowrap' as const } : {}),
              borderRadius: 8,
              fontFamily: 'var(--pc-font-display)',
              fontWeight: 700,
              fontSize: 10,
              letterSpacing: compact ? 0 : 'var(--pc-tr-caps)',
              textTransform: 'uppercase',
            }}
          >
            {typeof option.label === 'function' ? option.label() : t(option.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

interface CameraModelCardProps {
  /** Off while exploring (#699). */
  disabled: boolean;
  modelId: string;
  fov: number;
  range: number;
  onPickModel(modelId: string): void;
  onSetFov(value: number): void;
  onSetRange(value: number): void;
}

function CameraModelCard({ disabled, modelId, fov, range, onPickModel, onSetFov, onSetRange }: CameraModelCardProps): JSX.Element {
  const t = useT();
  const notWhileExploring = useNotWhileExploring();
  const hint = disabled ? notWhileExploring : undefined;
  const unit = useLengthUnit();
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 10,
        borderRadius: 12,
        background: 'rgba(127,243,255,0.08)',
        border: '1px solid var(--pc-cyan-glow)',
        boxShadow: 'var(--pc-halo-cyan-soft)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Icon name="vision" size={14} style={{ color: 'var(--pc-cyan-glow)' }} />
        <span
          style={{
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 700,
            fontSize: 11,
            letterSpacing: 'var(--pc-tr-caps)',
            textTransform: 'uppercase',
            color: 'var(--pc-cyan-glow)',
          }}
        >
          {t('aItem.chooseCamera')}
        </span>
      </div>
      <CctvModelRow value={modelId} onChange={onPickModel} disabled={disabled} />
      <SliderRow
        label={t('aItem.fov')}
        value={fov}
        min={20}
        max={140}
        step={1}
        format={(v) => `${Math.round(v)}°`}
        onChange={onSetFov}
        disabled={disabled}
        title={hint}
      />
      <SliderRow
        label={t('aItem.range')}
        value={range}
        min={2}
        max={100}
        step={lengthSliderStep(0.5, unit)}
        format={(v) => formatMetres(v, 1, unit)}
        onChange={onSetRange}
        disabled={disabled}
        title={hint}
      />
    </div>
  );
}

const CCTV_TYPES = ['Dome', 'Bullet', 'PTZ', 'Indoor', 'Battery'] as const;

interface CctvModelRowProps {
  value: string;
  onChange(modelId: string): void;
  disabled: boolean;
}

function CctvModelRow({ value, onChange, disabled }: CctvModelRowProps): JSX.Element {
  const t = useT();
  const notWhileExploring = useNotWhileExploring();
  const id = useId();
  const unit = useLengthUnit();
  const selected = getCctvModel(value);
  // The IR range in the unit shown (#725), to the foot; the maker's note stays as written.
  const range = unit === 'imperial' ? formatMetres(selected?.range ?? 0, 0, unit) : `${selected?.range ?? 0} m`;
  const spec = selected
    ? `${cctvTypeLabel(selected.type)} · ${selected.resolution} · ${selected.fov}° · ${range} IR${selected.note ? ` · ${selected.note}` : ''}`
    : t('aItem.customSpec');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label
        htmlFor={id}
        style={{
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 600,
          fontSize: 10,
          letterSpacing: 'var(--pc-tr-caps)',
          textTransform: 'uppercase',
          color: 'var(--pc-paper-soft)',
        }}
      >
        {t('aItem.cameraModel')}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        {...(disabled ? { title: notWhileExploring } : {})}
        style={{
          ...(disabled ? { opacity: 0.45, cursor: 'not-allowed' } : {}),
          width: '100%',
          padding: '6px 8px',
          borderRadius: 8,
          background: 'rgba(0,0,0,0.30)',
          border: '1px solid rgba(255,255,255,0.12)',
          color: 'var(--pc-paper)',
          fontFamily: 'var(--pc-font-display)',
          fontSize: 11,
        }}
      >
        <option value="">{t('aItem.custom')}</option>
        {CCTV_TYPES.map((type) => {
          const models = CCTV_MODELS.filter((entry) => entry.type === type);
          if (models.length === 0) return null;
          return (
            <optgroup key={type} label={cctvTypeLabel(type)}>
              {models.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.brand} {entry.model}
                </option>
              ))}
            </optgroup>
          );
        })}
      </select>
      <span
        style={{
          fontFamily: 'var(--pc-font-body)',
          fontSize: smallText(9.5),
          lineHeight: 1.3,
          color: 'var(--pc-paper-soft)',
        }}
      >
        {spec}
      </span>
    </div>
  );
}

