'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { render2DTopDown } from '../canvas-2d/render';
import { useLengthUnit } from '../contexts';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { useMediaQuery } from '../hooks/use-media-query';
import { useT } from '../hooks/use-t';
import { optionLayout, type OptionLetter, type OptionSummary } from '../lib/design-options';
import { floorKeepOut } from '../lib/floor-keep-out';
import { formatArea, formatMoney, formatNumber, localiseDecimal, type LengthUnit } from '../lib/format';
import { hasCollisions } from '../lib/geometry';
import { floorLabel } from '../lib/i18n/names';
import { optionStats, sharedPlanFit, statDeltas, storeyAt, type StatDelta, type StatKey } from '../lib/option-compare';
import { mapPlanHolders } from '../lib/plan-image-ref';
import { withoutHeldImage } from '../lib/storey-plans';
import { storeyHeight } from '../lib/storeys';
import { Icon } from '../plotcraft/icon';
import type { OffPlanItem, PlanBounds } from '../lib/plan-view-fit';
import type { FloorLayout, RoomLayout } from '../lib/types';

/** Phones take the swipe: the dock's media query (CLAUDE.md, phone layout contract). */
const PHONE_QUERY = '(max-width:768px), (max-height:500px)';
const PLAN_PADDING = 16;

export interface OptionCompareDialogProps {
  /** The house on screen: the open option, live. */
  current: RoomLayout;
  options: readonly OptionSummary[];
  onClose(): void;
}

/** A house as the compare view draws it: no floor-plan image (the decode cache is the live plan's). */
function drawable(layout: RoomLayout | null): RoomLayout | null {
  return layout ? mapPlanHolders(layout, withoutHeldImage) : null;
}

/**
 * Two design options side by side (#1113): the pure 2D renderer draws each
 * plan at one shared scale, no zoom or pan; on a phone the two overlap under
 * a swipe divider. Below, what differs: area, cost, items, rooms and scores.
 */
export function OptionCompareDialog({ current, options, onClose }: OptionCompareDialogProps): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const phone = useMediaQuery(PHONE_QUERY);
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPressRef = useRef(false);
  const letters = options.map((option) => option.letter);
  const open = options.find((option) => option.active)?.letter ?? letters[0]!;
  const [left, setLeft] = useState<OptionLetter>(open);
  const [right, setRight] = useState<OptionLetter>(letters.find((letter) => letter !== open) ?? open);
  const [storey, setStorey] = useState(0);
  const [divider, setDivider] = useState(50);

  useDialogFocus(true, dialogRef, { onEscape: onClose, trap: true, takeFocus: true });

  const leftHouse = useMemo(() => drawable(optionLayout(current, left)), [current, left]);
  const rightHouse = useMemo(() => drawable(optionLayout(current, right)), [current, right]);
  const deltas = useMemo(
    () => (leftHouse && rightHouse ? statDeltas(optionStats(leftHouse), optionStats(rightHouse)) : []),
    [leftHouse, rightHouse]
  );
  const storeys = Math.max(leftHouse?.floors.length ?? 1, rightHouse?.floors.length ?? 1);
  const leftFloor = leftHouse ? storeyAt(leftHouse, storey) : null;
  const rightFloor = rightHouse ? storeyAt(rightHouse, storey) : null;
  const fit = useMemo(
    () => (leftHouse && leftFloor && rightHouse && rightFloor ? sharedPlanFit(leftHouse, leftFloor, rightHouse, rightFloor) : null),
    [leftHouse, leftFloor, rightHouse, rightFloor]
  );

  // The plans fill the dialog's width; their height keeps the fit's shape.
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(0);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const measure = () => setStageWidth(stage.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [phone]);
  const planWidth = phone ? stageWidth : Math.max(0, (stageWidth - 12) / 2);
  const aspect = fit ? (fit.bounds.maxZ - fit.bounds.minZ) / Math.max(0.01, fit.bounds.maxX - fit.bounds.minX) : 1;
  const maxHeight = phone ? 340 : 420;
  const planHeight = Math.round(Math.min(maxHeight, Math.max(160, planWidth * aspect + PLAN_PADDING * 2)));

  const pick = (side: 'left' | 'right', letter: OptionLetter) => {
    // Choosing the other side's option swaps the two.
    if (side === 'left') {
      if (letter === right) setRight(left);
      setLeft(letter);
    } else {
      if (letter === left) setLeft(right);
      setRight(letter);
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Escape and Tab belong to useDialogFocus; nothing else reaches the editor.
    if (event.key === 'Escape' || event.key === 'Tab') return;
    event.stopPropagation();
  };

  const dragging = useRef(false);
  const swipeTo = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0) return;
    setDivider(Math.round(Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100))));
  };

  const name = (letter: OptionLetter) => t('options.optionName', { letter });
  const plan = (house: RoomLayout | null, floor: FloorLayout | null, offPlan: readonly OffPlanItem[], letter: OptionLetter, style?: CSSProperties) =>
    house && floor && fit && planWidth > 0 ? (
      <ComparePlan
        layout={house}
        floor={floor}
        bounds={fit.bounds}
        offPlan={offPlan}
        width={planWidth}
        height={planHeight}
        unit={unit}
        label={t('options.planOf', { letter })}
        {...(style ? { style } : {})}
      />
    ) : null;

  const dialog = (
    <div
      onPointerDown={(event) => {
        backdropPressRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        const fromBackdrop = backdropPressRef.current && event.target === event.currentTarget;
        backdropPressRef.current = false;
        if (fromBackdrop) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 30, 40, 0.45)',
        display: 'grid',
        placeItems: 'center',
        // Above the drawer (40) and the welcome modal (60), under a confirm (70).
        zIndex: 65,
        padding: phone ? 8 : 16,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pc-options-compare-title"
        tabIndex={-1}
        className="pc-glass pc-glass--dark"
        onKeyDown={onKeyDown}
        style={{
          width: 'min(920px, 100%)',
          maxHeight: 'calc(100dvh - 16px)',
          overflowY: 'auto',
          padding: phone ? '12px 12px 14px' : '16px 20px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          outline: 'none',
          color: 'var(--pc-paper)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 id="pc-options-compare-title" style={{ margin: 0, fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 16 }}>
            {t('options.compareTitle')}
          </h2>
          <button type="button" className="pc-tile" aria-label={t('common.close')} title={t('common.close')} onClick={onClose} style={CLOSE}>
            <Icon name="close" size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12 }}>
          <Picker label={t('options.leftPlan')} value={left} letters={letters} onPick={(letter) => pick('left', letter)} name={name} />
          <Picker label={t('options.rightPlan')} value={right} letters={letters} onPick={(letter) => pick('right', letter)} name={name} />
          {storeys > 1 && (
            <label style={FIELD}>
              {t('options.storey')}
              <select value={storey} onChange={(event) => setStorey(Number(event.target.value))} style={SELECT}>
                {Array.from({ length: storeys }, (_, index) => {
                  const floor = (leftHouse && leftHouse.floors[index]) ?? (rightHouse && rightHouse.floors[index]);
                  return (
                    <option key={index} value={index}>
                      {floor ? floorLabel(floor) : String(index)}
                    </option>
                  );
                })}
              </select>
            </label>
          )}
        </div>

        {phone ? (
          <div>
            <div
              ref={stageRef}
              onPointerDown={(event) => {
                dragging.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                swipeTo(event);
              }}
              onPointerMove={(event) => {
                if (dragging.current) swipeTo(event);
              }}
              onPointerUp={() => {
                dragging.current = false;
              }}
              onPointerCancel={() => {
                dragging.current = false;
              }}
              style={{ position: 'relative', height: planHeight, touchAction: 'none', borderRadius: 8, overflow: 'hidden', cursor: 'ew-resize' }}
            >
              {plan(leftHouse, leftFloor, fit?.left ?? [], left, { position: 'absolute', inset: 0 })}
              {plan(rightHouse, rightFloor, fit?.right ?? [], right, {
                position: 'absolute',
                inset: 0,
                clipPath: `inset(0 0 0 ${divider}%)`,
              })}
              <div
                aria-hidden="true"
                style={{ position: 'absolute', top: 0, bottom: 0, left: `${divider}%`, width: 2, marginLeft: -1, background: 'var(--pc-cyan-glow)', pointerEvents: 'none' }}
              />
              <span style={{ ...TAG, left: 6 }}>{left}</span>
              <span style={{ ...TAG, right: 6 }}>{right}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={divider}
              onChange={(event) => setDivider(Number(event.target.value))}
              aria-label={t('options.divider')}
              style={{ width: '100%', marginTop: 6 }}
            />
            <p style={{ margin: 0, fontSize: 11, color: 'var(--pc-paper-soft)' }}>{t('options.swipeHelp')}</p>
          </div>
        ) : (
          <div ref={stageRef} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { letter: left, node: plan(leftHouse, leftFloor, fit?.left ?? [], left) },
              { letter: right, node: plan(rightHouse, rightFloor, fit?.right ?? [], right) },
            ].map(({ letter, node }) => (
              <figure key={letter} style={{ margin: 0, minWidth: 0 }}>
                <figcaption className="pc-hud-header" style={{ fontSize: 11, color: 'var(--pc-cyan-glow)', marginBottom: 4 }}>
                  {name(letter)}
                </figcaption>
                <div style={{ height: planHeight, borderRadius: 8, overflow: 'hidden' }}>{node}</div>
              </figure>
            ))}
          </div>
        )}

        <DeltaTable deltas={deltas} left={left} right={right} unit={unit} name={name} />
      </div>
    </div>
  );
  return createPortal(dialog, document.body);
}

function Picker({
  label,
  value,
  letters,
  onPick,
  name,
}: {
  label: string;
  value: OptionLetter;
  letters: readonly OptionLetter[];
  onPick(letter: OptionLetter): void;
  name(letter: OptionLetter): string;
}): JSX.Element {
  return (
    <label style={FIELD}>
      {label}
      <select value={value} onChange={(event) => onPick(event.target.value as OptionLetter)} style={SELECT}>
        {letters.map((letter) => (
          <option key={letter} value={letter}>
            {name(letter)}
          </option>
        ))}
      </select>
    </label>
  );
}

function formatStat(key: StatKey, value: number | null, unit: LengthUnit, none: string, stars: (text: string) => string): string {
  if (value === null) return none;
  switch (key) {
    case 'floorArea':
      return formatArea(value, unit);
    case 'cost':
      return formatMoney(value);
    case 'items':
    case 'rooms':
      return formatNumber(value);
    case 'averageStars':
      return stars(localiseDecimal(value.toFixed(1)));
  }
}

function formatDelta(row: StatDelta, unit: LengthUnit, same: string, stars: (text: string) => string): string {
  const { key, delta } = row;
  if (delta === null) return '';
  if (delta === 0) return same;
  const sign = delta < 0 ? '−' : '+';
  switch (key) {
    case 'floorArea':
      return `${sign}${formatArea(Math.abs(delta), unit)}`;
    case 'cost':
      return formatMoney(delta, { signed: true });
    case 'items':
    case 'rooms':
      return `${sign}${formatNumber(Math.abs(delta))}`;
    case 'averageStars':
      return `${sign}${stars(localiseDecimal(Math.abs(delta).toFixed(1)))}`;
  }
}

function DeltaTable({
  deltas,
  left,
  right,
  unit,
  name,
}: {
  deltas: readonly StatDelta[];
  left: OptionLetter;
  right: OptionLetter;
  unit: LengthUnit;
  name(letter: OptionLetter): string;
}): JSX.Element {
  const t = useT();
  const rowName: Record<StatKey, string> = {
    floorArea: t('options.rowFloorArea'),
    cost: t('options.rowCost'),
    items: t('options.rowItems'),
    rooms: t('options.rowRooms'),
    averageStars: t('options.rowStars'),
  };
  const stars = (text: string) => t('options.stars', { stars: text });
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
      <caption style={{ textAlign: 'start', fontSize: 11, color: 'var(--pc-paper-soft)', paddingBottom: 4 }}>
        {t('options.tableCaption', { left, right })}
      </caption>
      <thead>
        <tr>
          <th scope="col" style={TH}>{t('options.measure')}</th>
          <th scope="col" style={TH}>{name(left)}</th>
          <th scope="col" style={TH}>{name(right)}</th>
          <th scope="col" style={TH}>{t('options.difference')}</th>
        </tr>
      </thead>
      <tbody>
        {deltas.map((row) => (
          <tr key={row.key}>
            <th scope="row" style={{ ...TD, fontWeight: 600 }}>{rowName[row.key]}</th>
            <td style={TD}>{formatStat(row.key, row.left, unit, t('options.none'), stars)}</td>
            <td style={TD}>{formatStat(row.key, row.right, unit, t('options.none'), stars)}</td>
            <td style={{ ...TD, fontWeight: 600 }}>{formatDelta(row, unit, t('options.same'), stars)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface ComparePlanProps {
  layout: RoomLayout;
  floor: FloorLayout;
  bounds: PlanBounds;
  offPlan: readonly OffPlanItem[];
  width: number;
  height: number;
  unit: LengthUnit;
  label: string;
  style?: CSSProperties;
}

/** One plan, drawn once per change by the pure renderer: no zoom, no pan, no pointer. */
function ComparePlan({ layout, floor, bounds, offPlan, width, height, unit, label, style }: ComparePlanProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const backingWidth = Math.round(width * dpr);
    const backingHeight = Math.round(height * dpr);
    if (canvas.width !== backingWidth) canvas.width = backingWidth;
    if (canvas.height !== backingHeight) canvas.height = backingHeight;
    const floorIndex = Math.max(0, layout.floors.indexOf(floor));
    const keepOut = floorKeepOut(layout, floorIndex);
    render2DTopDown({
      canvas,
      layout,
      floor,
      selectedItemId: null,
      showMeasurements: false,
      showWiFiSignals: false,
      hasCollision: (item) =>
        hasCollisions(item, floor.items, layout.width, layout.height, { keepOut, interiorWalls: floor.interiorWalls, storeyHeight: storeyHeight(floor) }),
      padding: PLAN_PADDING,
      fitBounds: bounds,
      offPlan,
      unit,
    });
  }, [layout, floor, bounds, offPlan, width, height, unit]);
  return <canvas ref={canvasRef} role="img" aria-label={label} style={{ width, height, display: 'block', ...style }} />;
}

const CLOSE: CSSProperties = {
  width: 36,
  height: 36,
  display: 'grid',
  placeItems: 'center',
  borderRadius: 12,
  cursor: 'pointer',
  flexShrink: 0,
};

const FIELD: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, color: 'var(--pc-paper-soft)' };

const SELECT: CSSProperties = {
  background: 'rgba(255, 255, 255, 0.1)',
  color: 'var(--pc-paper)',
  border: '1px solid rgba(255, 255, 255, 0.35)',
  borderRadius: 6,
  padding: '2px 6px',
  fontSize: 12,
  colorScheme: 'dark',
};

const TAG: CSSProperties = {
  position: 'absolute',
  top: 6,
  padding: '1px 7px',
  borderRadius: 6,
  background: 'rgba(20, 30, 40, 0.75)',
  color: 'var(--pc-paper)',
  fontSize: 12,
  fontWeight: 700,
  pointerEvents: 'none',
};

const TH: CSSProperties = {
  textAlign: 'start',
  padding: '4px 6px',
  borderBottom: '1px solid rgba(255, 255, 255, 0.25)',
  color: 'var(--pc-cyan-glow)',
  fontWeight: 600,
};

const TD: CSSProperties = {
  textAlign: 'start',
  padding: '4px 6px',
  borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
};
