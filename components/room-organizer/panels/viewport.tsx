'use client';

import { useEffect, useRef, useState } from 'react';
import { useEditorViewStore, useLengthUnit } from '../contexts';
import { useAppleKeys } from '../hooks/use-apple-keys';
import { useMediaQuery } from '../hooks/use-media-query';
import { useT } from '../hooks/use-t';
import { announce, withdrawAnnouncement } from '../lib/announce';
import { CATALOG_DRAG_MIME } from '../lib/catalog-drag';
import { CURRENCY_SYMBOL } from '../lib/constants';
import { MAX_CUSTOM_SET_NAME_LENGTH } from '../lib/custom-sets';
import { formatMetres, formatNumber, formatSize } from '../lib/format';
import { COARSE_POINTER_QUERY, COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { floorLabel, itemLabel, shownHouseName } from '../lib/i18n/names';
import { cycleItem, selectionAnnouncement } from '../lib/item-cycle';
import { EDIT_KEYS, formatBinding, keyBinding, withShortcut } from '../lib/keymap';
import { Icon, iconForItem } from '../plotcraft/icon';
import { capsTracking } from '../plotcraft/type-floor';
import { ChipButton, ChipNameField } from './chip-controls';
import { Minimap } from './minimap';
import { WalkHud, type WalkHudProps } from './walk-hud';
import { WallDrawChip, type WallDrawStatus } from './wall-draw-chip';
import type { FurnitureItem, RoomLayout, Vec2 } from '../lib/types';
import type { FloorLayout } from '../lib/types';

/** The status line's tag for a selection Tab made, by item id. */
const SELECT_TAG = 'select:';

export interface HoverState {
  item: FurnitureItem;
  clientX: number;
  clientY: number;
}

export interface ViewportProps {
  isReady: boolean;
  /** #730: the 3D view's first frame waits for its shaders; the loading overlay stays meanwhile. */
  shadersWarming?: boolean;
  error: string | null;
  view2D: boolean;
  layout: RoomLayout;
  activeFloor: FloorLayout;
  selectedItem: FurnitureItem | null;
  selectionCount?: number;
  /** Copy the current multi-selection to the furniture clipboard (#153). */
  onCopySelection?(): void;
  /** The selection is exactly one persistent group (#154) — the chip says so. */
  selectionGrouped?: boolean;
  /** Group the selection; absent when it is already one whole group (#154). */
  onGroupSelection?: (() => void) | undefined;
  /** Ungroup the selection; absent when nothing in it is grouped (#154). */
  onUngroupSelection?: (() => void) | undefined;
  /** Save the selection as a reusable custom set under `name` (#302); true when saved. */
  onSaveSelectionAsSet?(name: string): boolean;
  showMeasurements: boolean;
  showMinimap: boolean;
  /** The walkthrough HUD's state, while walking (#454). */
  walkHud?: WalkHudProps | null;
  hover?: HoverState | null;
  measurementDistance?: number | null;
  /** Points placed with the distance tool; absent while the tool is off. */
  measurementPointsPlaced?: number;
  /** Pin the measurement as a dimension on the plan (#921); absent where nothing may be pinned. */
  onPinMeasurement?(): void;
  /** The pinned dimension picked on the plan (#921), and its Unpin where the house may be edited. */
  measurePin?: { label: string; onUnpin?: () => void } | null;
  /** When set, a HUD chip shows the current wall-drawing status. */
  wallDrawStatus?: WallDrawStatus | null;
  /** A typed wall length (#723): see `WallDrawChipProps.onLength`. */
  onWallLength?(length: number, direction: Vec2 | null): boolean;
  onWallLengthField?(open: boolean): void;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  canvas2DRef: React.RefObject<HTMLCanvasElement>;
  onCatalogDrop?(clientX: number, clientY: number, type: string): void;
  /** Tab on the focused scene picked this item (#650): select it as a click would. */
  onKeyboardSelect?(id: string): void;
  /** A keyboard placement is pending or a catalogue ghost is in hand: Tab and Enter are theirs. */
  placing?: boolean;
}

const SCENE_KEYS_HINT_ID = 'pc-scene-keys-hint';
/** A focus this soon (ms) after a press on the scene came from that press, a finger's included. */
const POINTER_FOCUS_MS = 1000;

export function Viewport(props: ViewportProps): JSX.Element {
  // The 2D plan needs no shaders: it shows as soon as the editor is ready.
  const showLoading = !props.error && (!props.isReady || (props.shadersWarming === true && !props.view2D));
  const showError = Boolean(props.error);
  // Named images for assistive technology (#436); the lot badge's fallback name.
  const t = useT();
  // Read at the key press: the walking pet's id (#1123), never rendered.
  const viewStore = useEditorViewStore();
  const houseName = props.layout.name ? shownHouseName(props.layout.name, props.layout.commission, props.layout.challenge, props.layout.cozy) : t('panelsBWalk.untitledHome');

  // Foreign-drag guard (#166): only the app's own catalog payload is accepted.
  // Without the types check, dragover preventDefault advertised a drop target
  // to ANY drag (files, text, images), showing a fake copy affordance.
  const handleDragOver = (event: React.DragEvent<HTMLCanvasElement>) => {
    if (!props.onCatalogDrop) return;
    if (!event.dataTransfer.types.includes(CATALOG_DRAG_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };
  // Keyboard selection (#650): Tab and Shift+Tab on the focused scene step
  // through the floor's items in plan order and say which, in the status
  // region below; past either end Tab leaves the scene. Enter takes focus
  // into the item's popover, which leaves it on the scene while stepping.
  // The line goes to the editor's one status region (lib/announce, #929).
  // The selection changed some other way: the line would describe what isn't.
  const selectedId = props.selectedItem?.id ?? null;
  useEffect(() => {
    withdrawAnnouncement((tag) => tag !== null && tag.startsWith(SELECT_TAG) && tag !== `${SELECT_TAG}${selectedId}`);
  }, [selectedId]);
  // Only the keyboard focuses the scene: a press with a mouse or a finger
  // leaves focus where a click on the old, unfocusable canvas did (on the
  // page). So a selection made by pointer opens its popover with focus inside
  // and a key closing it goes to the panels toggle (#638), with no ring on
  // the scene; and the popover can always leave a focused scene its focus.
  const { canvasRef, canvas2DRef } = props;
  const focusable = props.onKeyboardSelect !== undefined;
  useEffect(() => {
    if (!focusable) return undefined;
    const canvases = [canvasRef.current, canvas2DRef.current].filter((canvas): canvas is HTMLCanvasElement => canvas !== null);
    let pressedAt = -Infinity;
    // The scene last pressed, while nothing has taken focus since: Tab there
    // steps from it as if it had kept focus, as a click on it suggests.
    let pressed: HTMLCanvasElement | null = null;
    /** The focus below is the keyboard's. */
    let keyFocus = false;
    const onPress = (event: Event): void => {
      pressedAt = event.timeStamp;
      const canvas = event.currentTarget as HTMLCanvasElement;
      if (document.activeElement === canvas) canvas.blur();
      pressed = canvas;
    };
    const onPressElsewhere = (event: Event): void => {
      if (!canvases.includes(event.target as HTMLCanvasElement)) pressed = null;
    };
    const onFocusElsewhere = (event: Event): void => {
      if (!canvases.includes(event.target as HTMLCanvasElement)) pressed = null;
    };
    const onTabAfterPress = (event: KeyboardEvent): void => {
      if (event.key !== EDIT_KEYS.tab || !pressed || !pressed.isConnected || getComputedStyle(pressed).display === 'none') return;
      const active = document.activeElement;
      if (active && active !== document.body) return;
      keyFocus = true;
      pressed.focus({ preventScroll: true });
      keyFocus = false;
      pressed = null;
      sceneKeyRef.current(event);
    };
    document.addEventListener('pointerdown', onPressElsewhere, true);
    document.addEventListener('focusin', onFocusElsewhere);
    document.addEventListener('keydown', onTabAfterPress);
    // A finger's focus comes with the compatibility mousedown after its release.
    const onFocus = (event: Event): void => {
      if (!keyFocus && event.timeStamp - pressedAt < POINTER_FOCUS_MS) (event.currentTarget as HTMLCanvasElement).blur();
    };
    for (const canvas of canvases) {
      canvas.addEventListener('pointerdown', onPress, true);
      canvas.addEventListener('focus', onFocus);
    }
    return () => {
      for (const canvas of canvases) {
        canvas.removeEventListener('pointerdown', onPress, true);
        canvas.removeEventListener('focus', onFocus);
      }
      document.removeEventListener('pointerdown', onPressElsewhere, true);
      document.removeEventListener('focusin', onFocusElsewhere);
      document.removeEventListener('keydown', onTabAfterPress);
    };
  }, [focusable, canvasRef, canvas2DRef]);
  type SceneKey = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey' | 'repeat' | 'preventDefault' | 'stopPropagation'>;
  const handleSceneKey = (event: SceneKey) => {
    if (props.walkHud || props.placing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === EDIT_KEYS.confirm) {
      if (event.repeat || !props.selectedItem) return;
      const popover = document.querySelector<HTMLElement>('.pc-item-popover');
      if (!popover) return;
      event.preventDefault();
      event.stopPropagation();
      popover.focus();
      return;
    }
    if (event.key !== EDIT_KEYS.tab) return;
    // The placed pet is hidden while its figure walks (#1123): Tab passes it by.
    const walkingPetId = viewStore.getState().walkingPetId;
    const cyclable = walkingPetId === null ? props.activeFloor.items : props.activeFloor.items.filter((item) => item.id !== walkingPetId);
    const next = cycleItem(cyclable, props.selectedItem?.id ?? null, event.shiftKey ? -1 : 1);
    if (!next) return;
    event.preventDefault();
    // A held Tab steps once: focus stays on the scene meanwhile.
    if (event.repeat) return;
    props.onKeyboardSelect?.(next.id);
    announce(selectionAnnouncement(cyclable, next.id), { tag: `${SELECT_TAG}${next.id}` });
  };
  const sceneKeyRef = useRef(handleSceneKey);
  sceneKeyRef.current = handleSceneKey;
  // Focusable, the scene is a widget that takes keys (Tab steps, arrows
  // nudge, R turns, Delete sells): `application` makes a screen reader pass
  // them through instead of reading the page with them, which it would do on
  // an `img`. Its label stays the picture's name.
  const sceneKeys = focusable
    ? { tabIndex: 0, role: 'application', onKeyDown: handleSceneKey, 'aria-describedby': SCENE_KEYS_HINT_ID, 'data-scene-canvas': '' }
    : { role: 'img' };

  const handleDrop = (event: React.DragEvent<HTMLCanvasElement>) => {
    if (!props.onCatalogDrop) return;
    const type = event.dataTransfer.getData(CATALOG_DRAG_MIME);
    if (!type) return;
    event.preventDefault();
    props.onCatalogDrop(event.clientX, event.clientY, type);
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
      }}
    >
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        {/*
         * Both canvases are mounted at all times so that useThreeScene
         * can attach its renderer before isReady becomes true. The
         * inactive canvas is hidden, not unmounted.
         */}
        {/*
         * No fixed width/height attributes: the 2D backing store is sized to
         * clientWidth/clientHeight × devicePixelRatio by a ResizeObserver in
         * use-scene-effects, so the canvas stays crisp on retina and its aspect
         * ratio matches the container (circles stay circular). CSS stretches the
         * element to fill the viewport.
         */}
        {/*
         * The 2D plan takes the same catalog drops as the 3D canvas (#166) and
         * pointer select/drag via use-canvas-2d-interaction (#219); touchAction
         * none, as on the 3D canvas, so touch drags aren't eaten by scrolling.
         */}
        <canvas
          ref={props.canvas2DRef}
          aria-label={t('panelsBWalk.planCanvasLabel', { house: houseName, floor: floorLabel(props.activeFloor) })}
          // pc-plan-canvas: no text selection from a plan drag (#442).
          className={props.view2D ? 'pc-plan-canvas' : 'pc-plan-canvas hidden'}
          style={{
            width: '100%',
            height: '100%',
            display: props.view2D ? 'block' : 'none',
            background: 'var(--pc-grass)',
            touchAction: 'none',
          }}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          {...sceneKeys}
        />
        <canvas
          ref={props.canvasRef}
          aria-label={t('panelsBWalk.sceneCanvasLabel', { house: houseName })}
          // pc-scene-canvas: what photo mode keeps on screen (#626).
          className={props.view2D ? 'pc-scene-canvas hidden' : 'pc-scene-canvas'}
          style={{
            width: '100%',
            height: '100%',
            display: props.view2D ? 'none' : 'block',
            touchAction: 'none',
          }}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          {...sceneKeys}
        />
        {props.onKeyboardSelect && (
          <p id={SCENE_KEYS_HINT_ID} className="sr-only">
            {t('panelsBWalk.sceneKeysHint')}
          </p>
        )}

        {showLoading && <LoadingOverlay />}
        {showError && <ErrorOverlay message={props.error ?? ''} />}

        {props.isReady && !showLoading && !showError && <ViewportOverlays {...props} />}
      </div>
    </div>
  );
}

function LoadingOverlay(): JSX.Element {
  const t = useT();
  return (
    <div
      className="absolute inset-0 flex items-center justify-center pc-world"
      style={{ background: 'var(--pc-grass)' }}
    >
      <div
        className="pc-glass pc-glass--dark"
        style={{ padding: '18px 24px', textAlign: 'center' }}
      >
        <p
          className="pc-hud-header"
          style={{ fontSize: 13, marginBottom: 4 }}
        >
          {t('panelsBWalk.loadingTitle')}
        </p>
        <p className="pc-blurb" style={{ fontSize: 11, margin: 0 }}>
          {t('panelsBWalk.loadingBody')}
        </p>
      </div>
    </div>
  );
}

function ErrorOverlay({ message }: { message: string }): JSX.Element {
  const t = useT();
  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{ background: 'rgba(20, 30, 40, 0.6)' }}
    >
      <div
        className="pc-glass pc-glass--dark"
        style={{
          maxWidth: 480,
          padding: 24,
          textAlign: 'center',
        }}
      >
        <div
          aria-hidden
          style={{
            margin: '0 auto 12px',
            height: 48,
            width: 48,
            borderRadius: 14,
            background: 'rgba(228,82,72,0.18)',
            border: '1px solid var(--pc-demolish)',
            color: 'var(--pc-demolish-ink)',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Icon name="demolish" size={24} />
        </div>
        <p
          className="pc-hud-header"
          style={{ fontSize: 16, marginBottom: 8 }}
        >
          {t('panelsBWalk.webglTitle')}
        </p>
        <p
          className="pc-blurb"
          style={{ fontSize: 12, marginBottom: 16 }}
        >
          {message}
        </p>
        <ul
          style={{
            textAlign: 'left',
            padding: 12,
            margin: 0,
            listStyle: 'none',
            background: 'rgba(0,0,0,0.18)',
            borderRadius: 10,
            border: '1px solid var(--pc-glass-inner)',
          }}
        >
          {[
            t('panelsBWalk.webglTipAcceleration'),
            t('panelsBWalk.webglTipDrivers'),
            t('panelsBWalk.webglTipBrowser'),
          ].map((tip) => (
            <li
              key={tip}
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
                fontFamily: 'var(--pc-font-body)',
                fontSize: 12,
                color: 'var(--pc-paper-soft)',
                padding: '4px 0',
              }}
            >
              <span
                aria-hidden
                style={{
                  marginTop: 6,
                  height: 6,
                  width: 6,
                  borderRadius: 999,
                  background: 'var(--pc-cyan-glow)',
                  flexShrink: 0,
                }}
              />
              {tip}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="pc-tile"
          style={{
            marginTop: 16,
            padding: '8px 16px',
            borderRadius: 10,
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 700,
            fontSize: 12,
            letterSpacing: 'var(--pc-tr-caps)',
            textTransform: 'uppercase',
          }}
        >
          {t('panelsBWalk.reloadPage')}
        </button>
      </div>
    </div>
  );
}

interface HoverTooltipProps {
  hover: HoverState;
  containerRef: React.RefObject<HTMLCanvasElement>;
}

function HoverTooltip({ hover, containerRef }: HoverTooltipProps): JSX.Element | null {
  const unit = useLengthUnit();
  const canvas = containerRef.current;
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const x = Math.max(8, Math.min(rect.width - 220, hover.clientX - rect.left + 14));
  const y = Math.max(8, Math.min(rect.height - 70, hover.clientY - rect.top + 14));

  return (
    <div
      className="pointer-events-none pc-glass pc-glass--dark"
      style={{
        position: 'absolute',
        left: x,
        top: y,
        padding: '8px 12px',
        borderRadius: 12,
        minWidth: 140,
      }}
    >
      <p
        style={{
          margin: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 700,
          fontSize: 12,
          color: 'var(--pc-paper)',
        }}
      >
        <Icon name={iconForItem(hover.item.type, hover.item.category, hover.item.openingStyle)} size={14} />
        {itemLabel(hover.item)}
      </p>
      {hover.item.price !== undefined && (
        <p
          style={{
            margin: '2px 0 0',
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 700,
            fontSize: 12,
            color: 'var(--pc-money)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {CURRENCY_SYMBOL}
          {formatNumber(hover.item.price)}
        </p>
      )}
      <p
        className="pc-blurb"
        style={{
          margin: '2px 0 0',
          fontSize: 11,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {formatSize(hover.item.width, hover.item.depth, 2, unit)}
      </p>
    </div>
  );
}

function StatusChip({
  children,
  intent = 'normal',
}: {
  children: React.ReactNode;
  intent?: 'normal' | 'accent' | 'success' | 'info';
}): JSX.Element {
  const tones: Record<string, React.CSSProperties> = {
    normal:  { color: 'var(--pc-paper)' },
    accent:  { color: 'var(--pc-cyan-glow)' },
    success: { color: 'var(--pc-confirm-green)' },
    info:    { color: 'var(--pc-sky)' },
  };
  return (
    <div
      className="pc-glass pc-glass--dark"
      style={{
        padding: '6px 12px',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        borderRadius: 999,
        fontFamily: 'var(--pc-font-display)',
        fontWeight: 600,
        fontSize: 11,
        letterSpacing: capsTracking(0.02),
        ...tones[intent],
      }}
    >
      {children}
    </div>
  );
}

function ViewportOverlays(props: ViewportProps): JSX.Element {
  // A finger taps and there is no Escape key on a phone.
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const unit = useLengthUnit();
  const t = useT();
  return (
    <>
      {!props.view2D && props.showMinimap && (
        <Minimap
          layout={props.layout}
          floor={props.activeFloor}
          selectedItemId={props.selectedItem?.id ?? null}
        />
      )}

      {props.selectionCount !== undefined && props.selectionCount > 1 && (
        <SelectionChip {...props} selectionCount={props.selectionCount} />
      )}

      {props.walkHud && <WalkHud {...props.walkHud} />}

      {props.measurementPointsPlaced !== undefined && (
          // Top-centre under the header: the top-right corner is the floor
          // and wall pills, which covered this chip (#341).
          <div className="pc-top-chip absolute left-1/2" style={{ top: 104, transform: 'translateX(-50%)', zIndex: 31 }}>
            <StatusChip intent="info">
              <Icon name="ruler" size={14} />
              {props.measurePin
                ? t('panelsBWalk.measurePinned', { label: props.measurePin.label })
                : props.measurementPointsPlaced === 0
                ? touch
                  ? t('panelsBWalk.measureFirstTouch')
                  : t('panelsBWalk.measureFirstMouse')
                : props.measurementPointsPlaced === 1
                ? touch
                  ? t('panelsBWalk.measureSecondTouch')
                  : t('panelsBWalk.measureSecondMouse')
                : t('panelsBWalk.measureDistance', { distance: formatMetres(props.measurementDistance ?? 0, 2, unit) })}
              {/* Pin and unpin (#921): reducer edits, so undo takes them back. */}
              {props.measurePin?.onUnpin ? (
                <span className="pointer-events-auto">
                  <ChipButton title={t('panelsBWalk.unpinTitle')} onClick={props.measurePin.onUnpin}>
                    {t('panelsBWalk.unpin')}
                  </ChipButton>
                </span>
              ) : !props.measurePin && props.measurementPointsPlaced === 2 && props.onPinMeasurement ? (
                <span className="pointer-events-auto">
                  <ChipButton title={t('panelsBWalk.pinTitle')} onClick={props.onPinMeasurement}>
                    {t('panelsBWalk.pin')}
                  </ChipButton>
                </span>
              ) : null}
            </StatusChip>
          </div>
        )}

      {props.wallDrawStatus && (
        <WallDrawChip
          status={props.wallDrawStatus}
          {...(props.onWallLength ? { onLength: props.onWallLength } : {})}
          {...(props.onWallLengthField ? { onFieldOpen: props.onWallLengthField } : {})}
        />
      )}

      {props.hover && props.hover.item.id !== props.selectedItem?.id && (
        <HoverTooltip hover={props.hover} containerRef={props.canvasRef} />
      )}
    </>
  );
}

/**
 * The multi-select chip. Save as set names the set right here (#374): the
 * button turns into a name field, in place of a blocking prompt.
 */
function SelectionChip(props: ViewportProps & { selectionCount: number }): JSX.Element {
  const [namingSet, setNamingSet] = useState(false);
  const onSaveSet = props.onSaveSelectionAsSet;
  const mac = useAppleKeys();
  const t = useT();
  const paste = keyBinding('paste');
  const copyTitle = t('panelsBWalk.copyTitle', {
    copy: withShortcut(t('panelsBWalk.copySelection'), 'copy', mac),
    paste: paste ? formatBinding(paste, mac) : t('panelsBWalk.pasteFallback'),
  });
  // On a phone the count alone, on one line: a whole fenced lot is 40-odd items (#915).
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  return (
    <div
      className="pc-top-chip absolute left-1/2"
      // Below the header stats box, which can wrap to two lines at
      // narrow desktop widths and covered a top-16 chip (#299, #154).
      style={{ top: 104, transform: 'translateX(-50%)', zIndex: 31, maxWidth: 'calc(100vw - 32px)' }}
    >
      <StatusChip intent="accent">
        <Icon name="copy" size={14} />
        {namingSet && onSaveSet ? (
          <>
            {t('panelsBWalk.saveSetHeading', { count: props.selectionCount })}
            <ChipNameField
              label={t('panelsBWalk.setNameLabel')}
              initialValue={props.selectedItem ? t('panelsBWalk.setNameFrom', { item: itemLabel(props.selectedItem) }) : t('panelsBWalk.setNameDefault')}
              submitLabel={t('panelsBWalk.save')}
              maxLength={MAX_CUSTOM_SET_NAME_LENGTH}
              onSubmit={(name) => {
                // A failed save (storage full) keeps the field open; the
                // status toast says why.
                if (onSaveSet(name)) setNamingSet(false);
              }}
              onCancel={() => setNamingSet(false)}
            />
          </>
        ) : (
          <>
            {compact ? (
              <span style={{ whiteSpace: 'nowrap' }}>
                {props.selectionGrouped
                  ? t('panelsBWalk.countGrouped', { count: props.selectionCount })
                  : t('panelsBWalk.countSelected', { count: props.selectionCount })}
              </span>
            ) : (
              <>
                {props.selectionGrouped
                  ? t('panelsBWalk.itemsGrouped', { count: props.selectionCount })
                  : t('panelsBWalk.itemsSelected', { count: props.selectionCount })}
              </>
            )}
            {props.onCopySelection && (
              <ChipButton
                onClick={props.onCopySelection}
                title={copyTitle}
              >
                {t('panelsBWalk.copy')}
              </ChipButton>
            )}
            {props.onGroupSelection && (
              <ChipButton
                onClick={props.onGroupSelection}
                title={t('panelsBWalk.groupTitle')}
              >
                {t('panelsBWalk.group')}
              </ChipButton>
            )}
            {props.onUngroupSelection && (
              <ChipButton onClick={props.onUngroupSelection} title={t('panelsBWalk.ungroupTitle')}>
                {t('panelsBWalk.ungroup')}
              </ChipButton>
            )}
            {onSaveSet && (
              <ChipButton
                onClick={() => setNamingSet(true)}
                title={t('panelsBWalk.saveAsSetTitle')}
              >
                {t('panelsBWalk.saveAsSet')}
              </ChipButton>
            )}
          </>
        )}
      </StatusChip>
    </div>
  );
}
