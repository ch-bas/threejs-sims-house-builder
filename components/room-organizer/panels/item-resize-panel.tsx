'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useSelection } from '../contexts';
import { useExploring } from '../hooks/use-exploring';
import { useHalfWallGuard } from '../hooks/use-half-wall-guard';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { takesColour } from '../lib/catalog-variants';
import { FURNITURE_CATALOG } from '../lib/constants';
import { formatMetres, lengthInputValue, lengthRefusal, lengthSliderStep, lengthUnitSymbol, parseLength } from '../lib/format';
import { itemLabel } from '../lib/i18n/names';
import { isOpening, isWallMounted, openingTurn } from '../lib/opening-snap';
import { MAX_STAIRS_LEAD_IN, STAIRS_SHAPES } from '../lib/stairs';
import { MAX_SILL_HEIGHT, MIN_SILL_HEIGHT, windowSillHeight } from '../lib/street';
import { isComposingKey } from '../lib/walk-input';
import { InlineIcon } from '../plotcraft/icon';
import { COLOR_SWATCHES, ColorSwatchPicker } from './color-swatch-picker';
import { PersonBodyPicker, PersonPosePicker } from './person-picker';
import { StairHeadroomNote } from './stair-headroom-note';
import type { MessageId } from '../lib/i18n';
import type { FurnitureItem, SofaShape, StairsShape } from '../lib/types';

type ResizableDimension = 'width' | 'depth' | 'height';

/** Each stair shape's button (#205, #1180). */
const STAIRS_SHAPE_LABELS: Record<StairsShape, MessageId> = {
  straight: 'panelsBEdit.stairsStraight',
  winder: 'panelsBEdit.stairsWinder',
  'l-landing': 'stairShapes.lShaped',
  'u-landing': 'stairShapes.uShaped',
};

interface DimensionConfig {
  /** The label with its `{value}`. */
  label: MessageId;
  key: ResizableDimension;
  min: number;
  max: number;
}

const DIMENSIONS: readonly DimensionConfig[] = [
  { label: 'panelsBEdit.widthValue', key: 'width', min: 0.1, max: 5 },
  { label: 'panelsBEdit.depthValue', key: 'depth', min: 0.1, max: 5 },
  { label: 'panelsBEdit.heightValue', key: 'height', min: 0.1, max: 3 },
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

function randomHexColor(): string {
  const hue = Math.floor(Math.random() * 360);
  const saturation = 55 + Math.floor(Math.random() * 30);
  const lightness = 35 + Math.floor(Math.random() * 40);
  return hslToHex(hue, saturation, lightness);
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const lit = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lit, 1 - lit);
  const f = (n: number) => lit - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (value: number) => Math.round(value * 255).toString(16).padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

export interface ItemResizePanelProps {
  /** Why the item shows red, as a sentence; null when it stands clear (#627). */
  collision: string | null;
  onDuplicate(id: string): void;
}

export function ItemResizePanel(props: ItemResizePanelProps): JSX.Element {
  const { actions, recentColors, pushColor } = useRoomEditor();
  const { selectedItem } = useSelection();
  const t = useT();
  const refuseTurn = useRefusal();
  const refusedByHalfWall = useHalfWallGuard();
  // EXPLORE never edits the house (#643): the colour too, even from a dispatched event.
  const exploring = useExploring();
  if (!selectedItem) return <></>;
  const item = selectedItem;
  // Stored rotations can be negative (the studio sofa is -π/2); the input is
  // min=0, so normalise to 0–359 like the onChange path does (#387).
  const rotationDeg = ((Math.round(((item.rotation ?? 0) * 180) / Math.PI) % 360) + 360) % 360;
  // The reducer refuses geometry mutations on locked items (#209) — mirror
  // that here so the controls look inert instead of silently no-opping.
  const locked = item.locked === true;
  const lockedTitle = locked ? t('panelsBEdit.lockedToEdit') : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          {item.locked && <span role="img" aria-label={t('wiring.itemLocked')}><InlineIcon name="lock" gap={false} /></span>}
          {t('panelsBEdit.editItem', { item: itemLabel(item) })}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {DIMENSIONS.map((dimension) => (
          <DimensionSlider
            key={dimension.key}
            item={item}
            dimension={dimension}
            disabled={locked}
            title={lockedTitle}
            onChange={(value) => {
              if (!refusedByHalfWall(item, { [dimension.key]: value })) actions.resizeItem(item.id, dimension.key, value);
            }}
          />
        ))}

        <RotationInput
          value={rotationDeg}
          disabled={locked}
          title={lockedTitle}
          // A door or window only turns round on its wall (#740): other angles
          // aren't sent, and one left in the field is refused with a reason
          // when it is committed, never snapped back silently.
          {...(isOpening(item.type)
            ? {
                accepts: (deg: number) => openingTurn(item.rotation ?? 0, (deg * Math.PI) / 180) !== null,
                onRefused: () => refuseTurn(t('refusals.openingOnWallAxis', { item: itemLabel(item) })),
              }
            : {})}
          onChange={(deg) => {
            const rotation = (deg * Math.PI) / 180;
            // Whole degrees can't hit a diagonal wall's axis exactly: the nearest end of it counts.
            actions.setRotation(item.id, isOpening(item.type) ? (openingTurn(item.rotation ?? 0, rotation) ?? rotation) : rotation);
          }}
        />

        <PositionInputs
          x={item.position?.x ?? 0}
          z={item.position?.z ?? 0}
          disabled={locked}
          title={lockedTitle}
          onChange={(x, z) => actions.moveItem(item.id, x, z)}
        />

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 text-xs"
            disabled={locked}
            title={lockedTitle}
            onClick={() => actions.toggleMirror(item.id)}
          >
            <InlineIcon name="mirror" />{item.mirrored ? t('panelsBEdit.unmirror') : t('panelsBEdit.mirror')}
          </Button>
          <Button
            variant={item.locked ? 'default' : 'outline'}
            size="sm"
            className="flex-1 text-xs"
            onClick={() => actions.setLocked(item.id, !item.locked)}
          >
            <InlineIcon name={item.locked ? 'lock' : 'unlock'} />
            {item.locked ? t('panelsBEdit.unlock') : t('panelsBEdit.lock')}
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full text-xs"
          disabled={locked || isWallMounted(item.type)}
          title={
            isWallMounted(item.type)
              ? t('panelsBEdit.wallMountedDrag')
              : lockedTitle
          }
          onClick={() => actions.moveItem(item.id, 0, 0)}
        >
          <InlineIcon name="target" />{t('panelsBEdit.centreInRoom')}
        </Button>

        {/* A person wears its body's own clothes: no colour to pick, but who they are (#1201). */}
        {item.type === 'person' && (
          <PersonBodyPicker
            item={item}
            disabled={exploring}
            onPick={(body) => actions.setPersonBody(item.id, body)}
          />
        )}
        {item.type === 'person' && (
          <PersonPosePicker
            item={item}
            disabled={exploring}
            onPick={(pose) => actions.setPersonPose(item.id, pose)}
            onPickSeated={(pose) => actions.setSeatPose(item.id, pose)}
          />
        )}
        {takesColour(item.type) && (
          <>
            <ColorSwatchPicker
              variant="card"
              value={item.color}
              swatches={COLOR_SWATCHES}
              recent={recentColors}
              onChange={(color) => {
                if (!exploring) actions.setColor(item.id, color);
              }}
              onCommit={(color) => {
                if (!exploring) pushColor(color);
              }}
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => actions.setColor(item.id, randomHexColor())}
              className="text-xs w-full"
            >
              <InlineIcon name="dice" />{t('panelsBEdit.randomiseColour')}
            </Button>
          </>
        )}

        {item.type === 'sofa' && (
          <SofaShapeSelect
            value={item.sofaShape ?? 'standard'}
            disabled={locked}
            title={lockedTitle}
            onChange={(shape) => actions.setSofaShape(item.id, shape)}
          />
        )}

        {item.type === 'stairs' && (
          <div className="space-y-2">
            <StairHeadroomNote item={item} />
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('panelsBEdit.stairsShape')}>
              {STAIRS_SHAPES.map((shape) => {
                const active = (item.stairsShape ?? 'straight') === shape;
                return (
                  <Button
                    key={shape}
                    variant={active ? 'default' : 'outline'}
                    size="sm"
                    className="text-xs"
                    aria-pressed={active}
                    disabled={locked}
                    title={lockedTitle}
                    onClick={() => actions.setStairsShape(item.id, shape)}
                  >
                    {t(STAIRS_SHAPE_LABELS[shape])}
                  </Button>
                );
              })}
            </div>
            {item.stairsShape === 'winder' && (
              <SignalRangeSlider
                label={(value) => t('panelsBEdit.leadInValue', { value })}
                min={0}
                max={MAX_STAIRS_LEAD_IN}
                step={1}
                value={item.stairsLeadIn ?? 0}
                format={(value) => `${value}`}
                disabled={locked}
                title={lockedTitle}
                onChange={(value) => actions.setStairsShape(item.id, 'winder', value)}
              />
            )}
          </div>
        )}

        {item.type === 'window' && (
          <SignalRangeSlider
            label={(value) => t('panelsBEdit.sillHeightValue', { value })}
            min={MIN_SILL_HEIGHT}
            max={MAX_SILL_HEIGHT}
            step={0.05}
            value={windowSillHeight(item)}
            disabled={locked}
            title={lockedTitle}
            onChange={(value) => {
              if (!refusedByHalfWall(item, { sillHeight: value })) actions.setSillHeight(item.id, value);
            }}
          />
        )}

        {item.isWiFiAccessPoint && (
          <SignalRangeSlider
            label={(value) => t('panelsBEdit.signalRangeValue', { value })}
            min={2}
            max={20}
            value={item.signalRange ?? 10}
            onChange={(value) => actions.setSignalRange(item.id, value)}
          />
        )}

        {item.isCCTV && (
          <SignalRangeSlider
            label={(value) => t('panelsBEdit.coverageRangeValue', { value })}
            min={2}
            max={15}
            value={item.signalRange ?? 8}
            onChange={(value) => actions.setSignalRange(item.id, value)}
          />
        )}

        {props.collision !== null && (
          <div className="text-xs pc-danger-ink pc-danger-wash p-2 rounded"><InlineIcon name="warn" />{props.collision}</div>
        )}

        <div className="pt-2 border-t">
          <Button
            onClick={() => props.onDuplicate(item.id)}
            variant="outline"
            className="w-full text-xs"
            size="sm"
          >
            <InlineIcon name="copy" />{t('panelsBEdit.duplicateItem')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

interface PositionInputsProps {
  x: number;
  z: number;
  disabled?: boolean;
  title?: string | undefined;
  onChange(x: number, z: number): void;
}

function PositionInputs({ x, z, disabled, title, onChange }: PositionInputsProps): JSX.Element {
  const xId = useId();
  const zId = useId();
  const unit = useLengthUnit();
  const t = useT();
  // While a field is being edited, show the raw draft instead of the
  // re-formatted value: feeding toFixed(2) back on every keystroke snapped
  // intermediate states like "-" or "1." away mid-typing (#122). Commit only
  // parseable drafts; blur restores the canonical formatting. In feet and
  // inches (#725) the fields are text and read 3'6", 3.5 ft or 1.2 m.
  const [xDraft, setXDraft] = useState<string | null>(null);
  const [zDraft, setZDraft] = useState<string | null>(null);
  const imperial = unit === 'imperial';
  const shown = (value: number): string => (imperial ? lengthInputValue(value, unit) : value.toFixed(2));
  const parse = (text: string): number | null => {
    if (imperial) return parseLength(text, unit);
    const parsed = parseFloat(text);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const refuse = useRefusal();
  // A draft it can't read is said, not dropped in silence; a cleared field just restores.
  const settle = (draft: string | null): void => {
    if (draft !== null && draft.trim() !== '' && parse(draft) === null) refuse(lengthRefusal(draft, unit));
  };
  const field = imperial ? ({ type: 'text', autoComplete: 'off', spellCheck: false } as const) : ({ type: 'number', step: 0.1 } as const);
  return (
    <div className={`grid grid-cols-2 gap-2${disabled ? ' opacity-50' : ''}`} title={title}>
      <div>
        <Label htmlFor={xId} className="text-xs">
          {t('panelsBEdit.positionX', { unit: lengthUnitSymbol(unit) })}
        </Label>
        <Input
          id={xId}
          {...field}
          disabled={disabled}
          value={xDraft ?? shown(x)}
          onChange={(event) => {
            setXDraft(event.target.value);
            const parsed = parse(event.target.value);
            if (parsed !== null) onChange(parsed, z);
          }}
          onBlur={() => {
            settle(xDraft);
            setXDraft(null);
          }}
        />
      </div>
      <div>
        <Label htmlFor={zId} className="text-xs">
          {t('panelsBEdit.positionZ', { unit: lengthUnitSymbol(unit) })}
        </Label>
        <Input
          id={zId}
          {...field}
          disabled={disabled}
          value={zDraft ?? shown(z)}
          onChange={(event) => {
            setZDraft(event.target.value);
            const parsed = parse(event.target.value);
            if (parsed !== null) onChange(x, parsed);
          }}
          onBlur={() => {
            settle(zDraft);
            setZDraft(null);
          }}
        />
      </div>
    </div>
  );
}

interface RotationInputProps {
  value: number;
  disabled?: boolean;
  title?: string | undefined;
  onChange(value: number): void;
  /** Whether an angle may be sent; one that may not is held back, and refused when committed. */
  accepts?: (value: number) => boolean;
  onRefused?: () => void;
}

/**
 * Whether the field's whole degrees can be `sent` as the store rounded it:
 * 5.5° comes back as 5 or 6 through radians, and 359.6° as 0.
 */
function showsSent(value: number, sent: number): boolean {
  return Math.abs(((sent - value + 540) % 360) - 180) <= 0.51;
}

function RotationInput({ value, disabled, title, onChange, accepts, onRefused }: RotationInputProps): JSX.Element {
  const id = useId();
  // The raw text while typing, as in PositionInputs (#122): writing the
  // normalised value back on each keystroke turned "-90" into 270 by way of
  // 351 (#548). `sent` is the value this text gave the store, so a rotation
  // that comes from elsewhere replaces the draft instead of hiding behind it.
  const [draft, setDraft] = useState<{ text: string; sent: number } | null>(null);
  const t = useT();
  /** Leaving the field: an angle it held back is refused, once. */
  const commit = (): void => {
    if (draft && accepts && onRefused) {
      const parsed = parseFloat(draft.text);
      if (Number.isFinite(parsed) && !accepts(((parsed % 360) + 360) % 360)) onRefused();
    }
    setDraft(null);
  };
  return (
    <div title={title} className={disabled ? 'opacity-50' : undefined}>
      <Label htmlFor={id} className="text-xs">
        {t('panelsBEdit.rotationDegrees')}
      </Label>
      <Input
        id={id}
        type="number"
        min={0}
        max={359}
        step={5}
        disabled={disabled}
        value={draft && showsSent(value, draft.sent) ? draft.text : value}
        onChange={(event) => {
          const parsed = parseFloat(event.target.value);
          const finite = Number.isFinite(parsed);
          const degrees = ((parsed % 360) + 360) % 360;
          const allowed = finite && (accepts?.(degrees) ?? true);
          setDraft({ text: event.target.value, sent: allowed ? degrees : value });
          if (allowed) onChange(degrees);
        }}
        onBlur={() => commit()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !isComposingKey(event) && !event.repeat) commit();
        }}
      />
    </div>
  );
}

interface DimensionSliderProps {
  item: FurnitureItem;
  dimension: DimensionConfig;
  disabled?: boolean;
  title?: string | undefined;
  onChange(value: number): void;
}

function DimensionSlider({ item, dimension, disabled, title, onChange }: DimensionSliderProps): JSX.Element {
  const inputId = useId();
  const unit = useLengthUnit();
  const t = useT();
  const value = item[dimension.key];
  return (
    <div title={title} className={disabled ? 'opacity-50' : undefined}>
      <Label htmlFor={inputId} className="text-xs">
        {t(dimension.label, { value: formatMetres(value, 2, unit) })}
      </Label>
      <Input
        id={inputId}
        type="range"
        min={dimension.min}
        max={sliderMax(dimension, item)}
        step={lengthSliderStep(0.1, unit)}
        value={value}
        aria-valuetext={formatMetres(value, 2, unit)}
        disabled={disabled}
        onChange={(event) => onChange(parseFloat(event.target.value))}
        className="w-full"
      />
    </div>
  );
}

interface SofaShapeSelectProps {
  value: SofaShape;
  onChange(value: SofaShape): void;
  disabled?: boolean;
  title?: string | undefined;
}

function SofaShapeSelect({ value, onChange, disabled, title }: SofaShapeSelectProps): JSX.Element {
  const id = useId();
  const t = useT();
  return (
    <div title={title}>
      <Label htmlFor={id} className="text-xs">
        {t('panelsBEdit.sofaShape')}
      </Label>
      <Select
        id={id}
        value={value}
        disabled={disabled}
        onValueChange={(next) => onChange(next as SofaShape)}
        className="w-full text-xs"
      >
        <option value="standard">{t('panelsBEdit.sofaStandard')}</option>
        <option value="L-shape">{t('panelsBEdit.sofaL')}</option>
        <option value="U-shape">{t('panelsBEdit.sofaU')}</option>
      </Select>
    </div>
  );
}

interface SignalRangeSliderProps {
  /** The label for the shown value. */
  label(value: string): string;
  min: number;
  max: number;
  step?: number;
  value: number;
  disabled?: boolean;
  title?: string | undefined;
  /** How the value reads in the label; metres by default. */
  format?(value: number): string;
  onChange(value: number): void;
}

function SignalRangeSlider({
  label,
  min,
  max,
  step = 0.5,
  value,
  disabled,
  title,
  format,
  onChange,
}: SignalRangeSliderProps): JSX.Element {
  const id = useId();
  const unit = useLengthUnit();
  return (
    <div>
      <Label htmlFor={id} className="text-xs">
        {label(format ? format(value) : formatMetres(value, 1, unit))}
      </Label>
      <Input
        id={id}
        type="range"
        min={min}
        max={max}
        // A format of its own means a count, not a length: its step stays.
        step={format ? step : lengthSliderStep(step, unit)}
        value={value}
        aria-valuetext={format ? format(value) : formatMetres(value, 1, unit)}
        disabled={disabled}
        title={title}
        onChange={(event) => onChange(parseFloat(event.target.value))}
        className="w-full"
      />
    </div>
  );
}
