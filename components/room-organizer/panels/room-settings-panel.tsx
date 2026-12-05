'use client';

import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useEditorViewActions, useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { resizeRefusal } from '../hooks/layout-reducer';
import { startPlanCalibration, usePlanCalibration, type CalibrationPhase } from '../hooks/plan-calibration';
import { useToolShown } from '../hooks/use-app-mode';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useRefusal } from '../hooks/use-refusal';
import { type MessageId, useT } from '../hooks/use-t';
import { DEFAULT_FLOOR_PLAN_OPACITY, MAX_ROOM_DIMENSION, ROOM_INPUT_MAX, ROOM_INPUT_MIN } from '../lib/constants';
import { cutoutRefusal, itemsInCorner, outdoorItemsTakenIn, zonesInCorner } from '../lib/cutout';
import { notifyWithUndo } from '../lib/editor-notices';
import { MIN_CUTOUT_SIZE, MIN_WING_SIZE } from '../lib/footprint';
import { formatMetres, formatNumber, imperialStep, lengthInputValue, lengthRefusal, lengthUnitName, parseLength } from '../lib/format';
import { floorLabel } from '../lib/i18n/names';
import { planImagePending, planImageProblem, planImageProblemText } from '../lib/plan-image-ref';
import { MAX_NAME_LENGTH } from '../lib/schema';
import { storeyPlan } from '../lib/storey-plans';
import { MAX_STOREY_HEIGHT, MIN_STOREY_HEIGHT, storeyHeight } from '../lib/storeys';
import { FLOOR_HEIGHT_METERS, type FloorPlanFitMode, type FootprintCorner, type FootprintCutout } from '../lib/types';
import { isComposingKey } from '../lib/walk-input';
import { InlineIcon, type PlotcraftIconName } from '../plotcraft/icon';

const CORNER_LABELS: Record<FootprintCorner, MessageId> = {
  nw: 'panelsBBuild.cornerNw',
  ne: 'panelsBBuild.cornerNe',
  sw: 'panelsBBuild.cornerSw',
  se: 'panelsBBuild.cornerSe',
};
const CORNERS = Object.keys(CORNER_LABELS) as FootprintCorner[];

/** Wide open: a size the house can't take is refused with its reason, not clamped in silence. */
const CUT_INPUT_RANGE = { min: 0, max: MAX_ROOM_DIMENSION };

/** A first cut: half the house, on the half-metre, within what the house can give. */
function defaultCutSize(size: number): number {
  return Math.max(MIN_CUTOUT_SIZE, Math.min(size - MIN_WING_SIZE, Math.round(size) / 2));
}

/** The building's shape (#727): a rectangle, or an L with one corner cut out on every storey. */
function FootprintShape(): JSX.Element {
  const { layout, actions, history } = useRoomEditor();
  const refuse = useRefusal();
  const t = useT();
  const shapeId = useId();
  const cutWidthId = useId();
  const cutDepthId = useId();
  const { cutout } = layout;

  const apply = (next: FootprintCutout | null) => {
    const refusal = cutoutRefusal(layout, next);
    if (refusal) {
      refuse(refusal);
      return;
    }
    const moved = next ? itemsInCorner(layout, next).length : 0;
    const takenIn = outdoorItemsTakenIn(layout, next).length;
    const zonesGone = next ? zonesInCorner(layout, next).length : 0;
    history.commitNow();
    actions.setCutout(next);
    const said = [
      moved > 0 ? t('panelsBBuild.movedOutOfCorner', { count: moved }) : '',
      takenIn > 0 ? t('panelsBBuild.outdoorTakenIn', { count: takenIn }) : '',
      zonesGone > 0 ? t('panelsBBuild.zonesRemovedInCorner', { count: zonesGone }) : '',
    ].filter(Boolean);
    if (said.length > 0) {
      notifyWithUndo(said.join(' '), { current: () => layoutStore.getState().layout, undo: history.undo });
    }
  };

  return (
    <div>
      <Label htmlFor={shapeId}>{t('panelsBBuild.houseShape')}</Label>
      <Select
        id={shapeId}
        value={cutout?.corner ?? 'rectangle'}
        onValueChange={(value) => {
          if (value === 'rectangle') apply(null);
          else {
            apply({
              corner: value as FootprintCorner,
              width: cutout?.width ?? defaultCutSize(layout.width),
              depth: cutout?.depth ?? defaultCutSize(layout.height),
            });
          }
        }}
      >
        <option value="rectangle">{t('panelsBBuild.rectangle')}</option>
        {CORNERS.map((corner) => (
          <option key={corner} value={corner}>
            {t(CORNER_LABELS[corner])}
          </option>
        ))}
      </Select>
      {cutout && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor={cutWidthId}>{t('panelsBBuild.cutWidth')}</Label>
            <RoomDimensionInput
              id={cutWidthId}
              value={cutout.width}
              onCommit={(width) => apply({ ...cutout, width })}
              {...CUT_INPUT_RANGE}
            />
          </div>
          <div>
            <Label htmlFor={cutDepthId}>{t('panelsBBuild.cutDepth')}</Label>
            <RoomDimensionInput
              id={cutDepthId}
              value={cutout.depth}
              onCommit={(depth) => apply({ ...cutout, depth })}
              {...CUT_INPUT_RANGE}
            />
          </div>
        </div>
      )}
      <p className="mt-1 text-xs text-muted-foreground">
        {cutout
          ? t('panelsBBuild.cutoutNote')
          : t('panelsBBuild.cutoutHint')}
      </p>
    </div>
  );
}

const FIT_MODE_HINTS: Record<FloorPlanFitMode, MessageId> = {
  stretch: 'panelsBBuild.fitStretchHint',
  cover: 'panelsBBuild.fitCoverHint',
  contain: 'panelsBBuild.fitContainHint',
};

const FIT_MODE_ICONS: Record<FloorPlanFitMode, PlotcraftIconName> = {
  stretch: 'arrows-h',
  cover: 'ruler',
  contain: 'painting',
};

/** The traced image's size in pixels, or null when it can't be decoded. */
async function imageSize(url: string): Promise<{ width: number; height: number } | null> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    return null;
  }
  return image.naturalWidth > 0 && image.naturalHeight > 0 ? { width: image.naturalWidth, height: image.naturalHeight } : null;
}

/**
 * The traced plan's scale (#726): measure a known length on it in the 2D
 * plan, then drag it into place. Calibrated, it keeps its proportions and
 * the fit mode stands aside; "Fit to the house" goes back to it.
 */
function TracingScale({ onStart }: { onStart?(): void }): JSX.Element {
  const { layout, activeFloorIndex, actions, history } = useRoomEditor();
  const { setView } = useEditorViewActions();
  const exploring = useExploring();
  const refuse = useRefusal();
  const unit = useLengthUnit();
  const t = useT();
  const calibrating = usePlanCalibration() !== null;
  // The active storey's own image (#936).
  const transform = storeyPlan(layout, activeFloorIndex).floorPlanTransform;

  const start = async (phase: CalibrationPhase) => {
    const floorIndex = activeFloorIndex;
    const url = storeyPlan(layout, floorIndex).floorPlanImage;
    if (!url || exploring) return;
    const size = await imageSize(url);
    // Read the house again after the wait: the image may be gone or replaced,
    // or another storey may show now.
    const state = layoutStore.getState();
    if (!size || state.activeFloorIndex !== floorIndex || storeyPlan(state.layout, floorIndex).floorPlanImage !== url) {
      refuse(t('panelsBBuild.planUnreadable'));
      return;
    }
    setView((v) => ({ ...v, view2D: true, drawZoneMode: false, drawWallMode: false, measurementMode: false }));
    startPlanCalibration(size, phase, floorIndex);
    onStart?.();
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {transform
          ? unit === 'imperial'
            ? t('panelsBBuild.calibratedFt', { pixels: Math.round(0.3048 / transform.scale) })
            : t('panelsBBuild.calibratedM', { pixels: Math.round(1 / transform.scale) })
          : t('panelsBBuild.calibrateHint')}
      </p>
      <div className="flex gap-2">
        <Button
          onClick={() => void start('points')}
          disabled={exploring || calibrating}
          title={exploring ? notWhileExploring() : t('panelsBBuild.calibrateTitle')}
          variant="outline"
          size="sm"
          className="flex-1 text-xs"
        >
          <InlineIcon name="ruler" />{transform ? t('panelsBBuild.measureAgain') : t('panelsBBuild.calibrateScale')}
        </Button>
        {transform && (
          <Button
            onClick={() => void start('move')}
            disabled={exploring || calibrating}
            title={exploring ? notWhileExploring() : t('panelsBBuild.moveTitle')}
            variant="outline"
            size="sm"
            className="flex-1 text-xs"
          >
            <InlineIcon name="move" />{t('panelsBBuild.move')}
          </Button>
        )}
      </div>
      {transform && (
        <Button
          onClick={() => void start('corners')}
          disabled={exploring || calibrating}
          title={exploring ? notWhileExploring() : t('panelsBBuild.houseFromPlanTitle')}
          variant="outline"
          size="sm"
          className="w-full text-xs"
        >
          <InlineIcon name="home" />{t('panelsBBuild.houseFromPlan')}
        </Button>
      )}
      {transform && (
        <Button
          onClick={() => {
            history.commitNow();
            actions.setFloorPlanTransform(null);
          }}
          disabled={exploring}
          variant="outline"
          size="sm"
          className="w-full text-xs"
        >
          {t('panelsBBuild.fitToHouse')}
        </Button>
      )}
    </div>
  );
}

export interface RoomSettingsPanelProps {
  onFloorPlanUpload(file: File): void;
  /** Calibrating happens on the plan the drawer covers: fold it away (#726). */
  onCalibrateStart?(): void;
}

export function RoomSettingsPanel({ onFloorPlanUpload, onCalibrateStart }: RoomSettingsPanelProps): JSX.Element {
  const { layout, activeFloor, activeFloorIndex, actions } = useRoomEditor();
  const refuse = useRefusal();
  const unit = useLengthUnit();
  const t = useT();
  const view = useViewSettings('floorPlan3DEffect');
  const { setView } = useEditorViewActions();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const widthId = useId();
  const heightId = useId();
  const storeyId = useId();
  const colorId = useId();
  const opacityId = useId();
  const effectId = useId();
  const fitModeId = useId();
  const fileInputId = useId();
  const planModeId = useId();
  const exploring = useExploring();
  // Each storey traces its own image (#936): the plan below is the active storey's.
  const plan = storeyPlan(layout, activeFloorIndex);
  const ground = activeFloorIndex === 0;
  const underlay = plan.floorPlanMode === 'underlay';
  // Game mode leaves tracing out (#1028); a plan already on this storey can still be removed.
  const tracing = useToolShown('floorPlanTracing') || plan.floorPlanImage !== undefined || planImagePending(plan);

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onFloorPlanUpload(file);
    event.target.value = '';
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('panelsBBuild.roomSettings')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label htmlFor={nameId}>{t('panelsBBuild.layoutName')}</Label>
          <Input
            id={nameId}
            value={layout.name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => actions.setName(e.target.value)}
            placeholder={t('panelsBBuild.namePlaceholder')}
          />
        </div>
        <div>
          <Label htmlFor={widthId}>{t('panelsBBuild.widthIn', { unit: lengthUnitName(unit) })}</Label>
          <RoomDimensionInput
            id={widthId}
            value={layout.width}
            onCommit={(width) => {
              const refusal = resizeRefusal(layout, width, layout.height);
              if (refusal) refuse(refusal);
              else actions.setWidth(width);
            }}
          />
        </div>
        <div>
          <Label htmlFor={heightId}>{t('panelsBBuild.depthIn', { unit: lengthUnitName(unit) })}</Label>
          <RoomDimensionInput
            id={heightId}
            value={layout.height}
            onCommit={(height) => {
              const refusal = resizeRefusal(layout, layout.width, height);
              if (refusal) refuse(refusal);
              else actions.setHeight(height);
            }}
          />
        </div>
        <FootprintShape />
        <div>
          <Label htmlFor={storeyId}>{t('panelsBBuild.storeyHeightIn', { unit: lengthUnitName(unit) })}</Label>
          <div className="flex items-center gap-2">
            <RoomDimensionInput
              id={storeyId}
              value={storeyHeight(activeFloor)}
              onCommit={actions.setStoreyHeight}
              min={MIN_STOREY_HEIGHT}
              max={MAX_STOREY_HEIGHT}
              step={0.1}
            />
            {activeFloor.height !== undefined && (
              <Button
                variant="outline"
                size="sm"
                className="text-xs shrink-0"
                onClick={() => actions.setStoreyHeight(null)}
                title={t('panelsBBuild.storeyResetTitle', { height: formatMetres(FLOOR_HEIGHT_METERS, undefined, unit) })}
              >
                {t('panelsBBuild.storeyReset')}
              </Button>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('panelsBBuild.storeyHint', {
              floor: floorLabel(activeFloor),
              // Bare numbers in metres: the field's label names the unit.
              basement: unit === 'imperial' ? formatMetres(2.5, undefined, unit) : formatNumber(2.5),
              loft: unit === 'imperial' ? formatMetres(1.1, undefined, unit) : formatNumber(1.1),
            })}
          </p>
        </div>
        <div>
          <Label htmlFor={colorId}>{t('panelsBBuild.floorColour')}</Label>
          <Input
            id={colorId}
            type="color"
            value={activeFloor.floorColor}
            onChange={(e) => actions.setFloorColor(e.target.value)}
          />
        </div>

        {tracing && (
        <div className="pt-2 border-t">
          <Label className="text-sm font-medium">{t('panelsBBuild.floorPlanImage')}</Label>
          <p className="mt-1 text-xs text-muted-foreground">{t('panelsBBuild.planForStorey', { floor: floorLabel(activeFloor) })}</p>
          <div className="mt-2 space-y-2">
            {plan.floorPlanImage ? (
              <>
                <div className="text-xs text-emerald-200 bg-emerald-500/15 p-2 rounded"><InlineIcon name="check" />{t('panelsBBuild.planUploaded')}</div>
                <div>
                  <Label htmlFor={opacityId} className="text-xs">
                    {t('panelsBBuild.opacity', { percent: ((plan.floorPlanOpacity ?? DEFAULT_FLOOR_PLAN_OPACITY) * 100).toFixed(0) })}
                  </Label>
                  <Input
                    id={opacityId}
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={plan.floorPlanOpacity ?? DEFAULT_FLOOR_PLAN_OPACITY}
                    onChange={(e) => actions.setFloorPlanOpacity(parseFloat(e.target.value))}
                    className="w-full"
                  />
                </div>
                {/* #920: the image as the finished floor, or a guide to draw walls over. */}
                <fieldset className="space-y-1 pt-2" disabled={exploring} title={exploring ? notWhileExploring() : undefined}>
                  <legend className="text-xs font-medium">{t('panelsBBuild.usePlanAs')}</legend>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name={planModeId}
                      checked={!underlay}
                      onChange={() => actions.setFloorPlanMode('drawing')}
                      className="w-4 h-4"
                    />
                    {t(ground ? 'panelsBBuild.planAsGround' : 'panelsBBuild.planAsStorey')}
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name={planModeId}
                      checked={underlay}
                      onChange={() => actions.setFloorPlanMode('underlay')}
                      className="w-4 h-4"
                    />
                    {t('panelsBBuild.planAsGuide')}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {underlay
                      ? t('panelsBBuild.planGuideNote')
                      : t(ground ? 'panelsBBuild.planGroundNote' : 'panelsBBuild.planStoreyNote')}
                  </p>
                </fieldset>
                {!underlay && (
                <>
                <div className="flex items-center space-x-2 pt-2">
                  <input
                    id={effectId}
                    type="checkbox"
                    checked={view.floorPlan3DEffect}
                    onChange={(e) => setView((v) => ({ ...v, floorPlan3DEffect: e.target.checked }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <Label htmlFor={effectId} className="text-xs cursor-pointer">
                    {t('panelsBBuild.displacement')}
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('panelsBBuild.displacementNote')}
                </p>
                </>
                )}

                <TracingScale {...(onCalibrateStart ? { onStart: onCalibrateStart } : {})} />

                {!plan.floorPlanTransform && (
                <div>
                  <Label htmlFor={fitModeId} className="text-xs">
                    {t('panelsBBuild.fitMode')}
                  </Label>
                  <Select
                    id={fitModeId}
                    value={plan.floorPlanFitMode ?? 'stretch'}
                    onValueChange={(value) => actions.setFloorPlanFitMode(value as FloorPlanFitMode)}
                    className="w-full text-xs"
                  >
                    <option value="stretch">{t('panelsBBuild.fitStretch')}</option>
                    <option value="cover">{t('panelsBBuild.fitCover')}</option>
                    <option value="contain">{t('panelsBBuild.fitContain')}</option>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    <InlineIcon name={FIT_MODE_ICONS[plan.floorPlanFitMode ?? 'stretch']} />
                    {t(FIT_MODE_HINTS[plan.floorPlanFitMode ?? 'stretch'])}
                  </p>
                </div>
                )}

                <Button onClick={() => actions.setFloorPlan(null)} variant="outline" size="sm" className="w-full text-xs">
                  {t('panelsBBuild.removePlan')}
                </Button>
              </>
            ) : (
              <>
                {/* #936: a stored image this browser couldn't read back. */}
                {planImagePending(plan) && (
                  <>
                    <p role="status" className="text-xs text-muted-foreground">
                      {planImageProblemText(planImageProblem(plan.floorPlanImageRef))}
                    </p>
                    <Button onClick={() => actions.setFloorPlan(null)} variant="outline" size="sm" className="w-full text-xs">
                      {t('panelsBBuild.removePlan')}
                    </Button>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept="image/*"
                  onChange={handleFile}
                  className="hidden"
                />
                <Button
                  onClick={() => fileInputRef.current?.click()}
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                >
                  <InlineIcon name="upload" />{t('panelsBBuild.uploadPlan')}
                </Button>
                <p className="text-xs text-muted-foreground">{t('panelsBBuild.uploadPlanNote')}</p>
              </>
            )}
          </div>
        </div>
        )}
      </CardContent>
    </Card>
  );
}

export interface RoomDimensionInputProps {
  id: string;
  value: number;
  onCommit(value: number): void;
  /** Accepted range and spinner step; default to the room footprint's. */
  min?: number;
  max?: number;
  step?: number;
}

/**
 * A room Width/Depth field that never resizes the room to a mid-typing
 * value (#217). Same draft-string approach as the item X/Z inputs (#122):
 * keystrokes update a local draft and only an in-range parse is applied
 * live, so clearing the field or passing through "1" on the way to "12"
 * leaves the room alone. Blur or Enter commits the draft clamped to the
 * declared range; an empty or unparseable draft restores the current value.
 *
 * In feet and inches (#725) it is a text field showing 8' 2": it reads
 * 12'6", 12.5 ft or 3.5 m, commits on blur or Enter only (12' passes
 * through 1 on the way), and the arrows step six inches or one.
 */
export function RoomDimensionInput(props: RoomDimensionInputProps): JSX.Element {
  const unit = useLengthUnit();
  return unit === 'imperial' ? <ImperialDimensionInput {...props} /> : <MetricDimensionInput {...props} />;
}

function MetricDimensionInput({
  id,
  value,
  onCommit,
  min = ROOM_INPUT_MIN,
  max = ROOM_INPUT_MAX,
  step = 0.5,
}: RoomDimensionInputProps): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);

  const finish = () => {
    if (draft !== null) {
      const parsed = parseFloat(draft);
      if (Number.isFinite(parsed)) {
        const clamped = Math.min(max, Math.max(min, parsed));
        if (clamped !== value) onCommit(clamped);
      }
    }
    setDraft(null);
  };

  return (
    <Input
      id={id}
      type="number"
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
        // Typed digits wait for blur/Enter: typing "20" passes through 2, and
        // a footprint change re-fits openings and zones, which 20 can't undo
        // (#431). Spinner and arrow-key steps (no inputType) apply at once.
        if ((event.nativeEvent as InputEvent).inputType) return;
        const parsed = parseFloat(event.target.value);
        // Same guard as blur: re-typing the current value is not an edit (#279).
        if (Number.isFinite(parsed) && parsed >= min && parsed <= max && parsed !== value) {
          onCommit(parsed);
        }
      }}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !isComposingKey(event)) event.currentTarget.blur();
      }}
    />
  );
}

function ImperialDimensionInput({
  id,
  value,
  onCommit,
  min = ROOM_INPUT_MIN,
  max = ROOM_INPUT_MAX,
  step = 0.5,
}: RoomDimensionInputProps): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);
  const refuse = useRefusal();
  const shown = lengthInputValue(value, 'imperial');
  const commit = (metres: number) => {
    const clamped = Math.min(max, Math.max(min, metres));
    if (clamped !== value) onCommit(clamped);
  };

  const finish = () => {
    // The text as shown is rounded to the inch: leaving it untouched must
    // not move the value by that rounding (#279).
    if (draft !== null && draft.trim() !== shown && draft.trim() !== '') {
      const parsed = parseLength(draft, 'imperial');
      // Never a silent snap back: say what it couldn't read.
      if (parsed === null) refuse(lengthRefusal(draft, 'imperial'));
      else commit(parsed);
    }
    setDraft(null);
  };

  return (
    <Input
      id={id}
      type="text"
      autoComplete="off"
      spellCheck={false}
      value={draft ?? shown}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        if (isComposingKey(event)) return;
        if (event.key === 'Enter') {
          event.currentTarget.blur();
          return;
        }
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        // A spinner's arrows: one step from the value, applied at once; one
        // step per press, as a held key's repeats could land on the next field.
        event.preventDefault();
        if (event.repeat) return;
        const from = draft === null ? value : (parseLength(draft, 'imperial') ?? value);
        commit(from + (event.key === 'ArrowUp' ? 1 : -1) * imperialStep(step));
        setDraft(null);
      }}
    />
  );
}
