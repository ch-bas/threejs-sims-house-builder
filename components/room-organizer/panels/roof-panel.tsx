'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { layoutStore } from '../hooks/use-layout-store';
import { type MessageId, useT } from '../hooks/use-t';
import { ROOF_STYLE_DEFAULT_COLORS } from '../lib/constants';
import { dormersNeedRectangleNote, roofDormersBlockCutout } from '../lib/cutout';
import {
  DORMER_PRESET_LABELS,
  MAX_DORMER_WIDTH,
  MAX_DORMERS,
  MIN_DORMER_WIDTH,
  dormerMaxWidth,
  dormerOffsetRange,
  dormerPresetFields,
  dormerPresetOf,
  roofSlopeSides,
  unfittedDormers,
  type DormerPreset,
} from '../lib/dormers';
import { notifyWithUndo } from '../lib/editor-notices';
import { lengthUnitSymbol } from '../lib/format';
import { DEFAULT_ROOF_PITCH, MAX_ROOF_PITCH, MIN_ROOF_PITCH, partyWallsHoldRidge, ridgeAlongX, roofAsBuilt, roofPitchDegrees } from '../lib/roof-shape';
import { buildingHeight } from '../lib/storeys';
import { InlineIcon } from '../plotcraft/icon';
import { ROOF_LABELS } from '../three/roof';
import { RoomDimensionInput } from './room-settings-panel';
import type { DormerSpec, RoofRidge, RoofStyle, WallId } from '../lib/types';

const ROOF_STYLES: ReadonlyArray<RoofStyle> = ['none', 'flat', 'gable', 'hipped'];

export function RoofPanel(): JSX.Element {
  const { layout, actions, history } = useRoomEditor();
  const view = useViewSettings('view2D');
  const style = layout.roof?.style ?? 'none';
  // Show what the roof actually renders in when it has no colour of its own.
  const color = layout.roof?.color ?? ROOF_STYLE_DEFAULT_COLORS[style];
  const id = useId();
  const t = useT();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="roof" />{t('panelsBBuild.roofTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* The plan draws no roof or dormers: say so instead of letting the
            controls look broken, but keep them live — the 3D view shows the
            result on the way back (#289). */}
        {view.view2D && (
          <p className="text-[10px] text-muted-foreground" role="note">
            {t('panelsBBuild.shown3DOnly')}
          </p>
        )}
        <div>
          <Label htmlFor={`${id}-style`} className="text-xs">{t('panelsBBuild.roofStyleLabel')}</Label>
          <Select
            id={`${id}-style`}
            value={style}
            onValueChange={(value) => {
              const next = value as RoofStyle;
              // An L takes no dormers on a gable or hipped roof: the reducer drops kept ones, and says so (#785).
              const dropped = !!layout.cutout && roofDormersBlockCutout({ style: next, ...(layout.roof?.dormers ? { dormers: layout.roof.dormers } : {}) });
              if (dropped) history.commitNow();
              actions.setRoofStyle(next);
              if (dropped) notifyWithUndo(t('panelsBBuild.dormersRemovedOnL'), { current: () => layoutStore.getState().layout, undo: history.undo });
            }}
            className="text-xs"
            aria-label={t('panelsBBuild.roofStyleAria')}
          >
            {ROOF_STYLES.map((option) => (
              <option key={option} value={option}>
                {ROOF_LABELS[option]}
              </option>
            ))}
          </Select>
        </div>
        {style !== 'none' && (
          <div>
            <Label htmlFor={`${id}-colour`} className="text-xs">{t('panelsBBuild.roofColour')}</Label>
            <Input
              id={`${id}-colour`}
              type="color"
              value={color}
              onChange={(event) => actions.setRoofColor(event.target.value)}
              className="h-8 w-full"
            />
          </div>
        )}
        {(style === 'gable' || style === 'hipped') && <RoofShapeControls />}
        {(style === 'gable' || style === 'hipped') && <DormersSection />}
        <p className="text-[10px] text-muted-foreground">
          {t('panelsBBuild.roofNote')}
        </p>
      </CardContent>
    </Card>
  );
}

const AUTO_RIDGE = 'auto';

/** Pitch for a gable or hipped roof, and which way a gable's ridge runs (#916). */
function RoofShapeControls(): JSX.Element | null {
  const { layout, actions } = useRoomEditor();
  const id = useId();
  const t = useT();
  const roof = layout.roof;
  if (!roof) return null;
  const pitch = roof.pitch ?? DEFAULT_ROOF_PITCH;
  // On an L the pitch is the main wing's, and the ridge the one that runs through (#785).
  const built = roofAsBuilt(roof, layout);
  const degrees = `${Math.round(roofPitchDegrees(built, layout.width, layout.height, layout.cutout))}°`;
  const longer: RoofRidge = ridgeAlongX(roofAsBuilt({ style: 'gable' }, layout), layout.width, layout.height, layout.cutout) ? 'x' : 'z';
  // Attached houses east or west rule out a north–south ridge (the reducer refuses it).
  const terrace = partyWallsHoldRidge(layout.neighbours);
  // An L builds no dormers at all, which the dormer section says instead.
  const unfitted = layout.cutout ? 0 : unfittedDormers(roof, layout.width, layout.height).length;
  // Picking the axis the longer side gives keeps it there when the house is resized.
  const axisLabel = (axis: RoofRidge) =>
    axis === 'x'
      ? t(longer === 'x' ? 'panelsBBuild.ridgeXPinned' : 'panelsBBuild.ridgeX')
      : t(longer === 'z' ? 'panelsBBuild.ridgeZPinned' : 'panelsBBuild.ridgeZ');
  return (
    <div className="space-y-2">
      <div>
        <Label htmlFor={`${id}-pitch`} className="text-xs">
          {t('panelsBBuild.pitch', { degrees })}
        </Label>
        <Input
          id={`${id}-pitch`}
          type="range"
          min={MIN_ROOF_PITCH}
          max={MAX_ROOF_PITCH}
          step={0.05}
          value={pitch}
          aria-valuetext={degrees}
          onChange={(event) => actions.setRoofPitch(parseFloat(event.target.value))}
          className="w-full"
        />
        {unfitted > 0 && (
          <p className="mt-1 text-[10px] text-muted-foreground" role="note">
            {t(unfitted === 1 ? 'panelsBBuild.dormerUnfitOne' : 'panelsBBuild.dormerUnfitSome')}
          </p>
        )}
      </div>
      {roof.style === 'gable' && (
        <div>
          <Label htmlFor={`${id}-ridge`} className="text-xs">{t('panelsBBuild.ridge')}</Label>
          <Select
            id={`${id}-ridge`}
            value={roof.ridge ?? AUTO_RIDGE}
            onValueChange={(value) => actions.setRoofRidge(value === 'x' || value === 'z' ? value : null)}
            className="text-xs"
            aria-label={t('panelsBBuild.ridgeAria')}
          >
            <option value={AUTO_RIDGE}>{t(longer === 'x' ? 'panelsBBuild.ridgeAutoX' : 'panelsBBuild.ridgeAutoZ')}</option>
            <option value="x">{axisLabel('x')}</option>
            <option value="z" disabled={terrace && roof.ridge !== 'z'}>
              {axisLabel('z')}
            </option>
          </Select>
          {terrace && (
            <p className="mt-1 text-[10px] text-muted-foreground" role="note">
              {t('panelsBBuild.ridgeTerrace')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const SIDE_LABELS: Record<WallId, MessageId> = {
  north: 'panelsBBuild.sideNorth',
  south: 'panelsBBuild.sideSouth',
  east: 'panelsBBuild.sideEast',
  west: 'panelsBBuild.sideWest',
};
const NO_SLOPE_LABELS: Record<WallId, MessageId> = {
  north: 'panelsBBuild.sideNorthNoSlope',
  south: 'panelsBBuild.sideSouthNoSlope',
  east: 'panelsBBuild.sideEastNoSlope',
  west: 'panelsBBuild.sideWestNoSlope',
};
const PRESETS = Object.keys(DORMER_PRESET_LABELS) as DormerPreset[];

/** Roof dormers (#203): one row of controls per dormer, on the slopes this roof has. */
function DormersSection(): JSX.Element {
  const { layout, actions } = useRoomEditor();
  const t = useT();
  const style = layout.roof?.style ?? 'none';
  const dormers = layout.roof?.dormers ?? [];
  const sides = roofSlopeSides(layout.roof ?? style, layout.width, layout.height);
  // Rear (garden) dormers first, the usual loft conversion. An L takes none (#785).
  const defaultSide = layout.cutout ? undefined : sides.includes('south') ? 'south' : sides[0];

  return (
    <div className="space-y-2 border-t pt-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{t('panelsBBuild.dormers')}</Label>
        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          disabled={!defaultSide || dormers.length >= MAX_DORMERS}
          onClick={() => {
            if (!defaultSide) return;
            actions.addDormer({ side: defaultSide, width: 2, ...dormerPresetFields('juliet') });
          }}
        >
          {t('panelsBBuild.addDormer')}
        </Button>
      </div>
      {layout.cutout && (
        <p className="text-[10px] text-muted-foreground" role="note">
          {dormersNeedRectangleNote()}
        </p>
      )}
      {dormers.map((dormer, index) => (
        <DormerRow key={dormer.id} dormer={dormer} index={index} sides={sides} />
      ))}
    </div>
  );
}

function DormerRow({ dormer, index, sides }: { dormer: DormerSpec; index: number; sides: readonly WallId[] }): JSX.Element {
  const { layout, actions } = useRoomEditor();
  const unit = useLengthUnit();
  const t = useT();
  const widthId = useId();
  const offsetId = useId();
  const nameId = useId();
  const removeId = useId();
  const preset = dormerPresetOf(dormer);
  const onSlope = sides.includes(dormer.side);
  // The fields clamp to what the slope can take, so the value shown is the
  // value built (#281): typing 8 into a 6 m house lands on the roof edge.
  const roof = layout.roof ?? 'none';
  const baseY = buildingHeight(layout.floors);
  const offsetRange = dormerOffsetRange(roof, layout.width, layout.height, baseY, dormer);
  const maxWidth = dormerMaxWidth(roof, layout.width, layout.height, baseY, dormer);

  return (
    <div className="space-y-2 rounded-md border p-2" aria-label={t('panelsBBuild.dormer', { number: index + 1 })} role="group">
      <div className="flex items-center justify-between gap-2">
        <span id={nameId} className="text-xs font-medium">{t('panelsBBuild.dormer', { number: index + 1 })}</span>
        <Button id={removeId} aria-labelledby={`${removeId} ${nameId}`} variant="ghost" size="sm" className="text-xs" onClick={() => actions.removeDormer(dormer.id)}>
          {t('panelsBBuild.remove')}
        </Button>
      </div>
      <Select
        value={dormer.side}
        onValueChange={(value) => actions.updateDormer(dormer.id, { side: value as WallId })}
        className="text-xs"
        aria-label={t('panelsBBuild.slope')}
      >
        {sides.map((side) => (
          <option key={side} value={side}>
            {t(SIDE_LABELS[side])}
          </option>
        ))}
        {!onSlope && (
          <option value={dormer.side} disabled>
            {t(NO_SLOPE_LABELS[dormer.side])}
          </option>
        )}
      </Select>
      <Select
        value={preset ?? 'custom'}
        onValueChange={(value) => actions.updateDormer(dormer.id, dormerPresetFields(value as DormerPreset))}
        className="text-xs"
        aria-label={t('panelsBBuild.face')}
      >
        {PRESETS.map((option) => (
          <option key={option} value={option}>
            {DORMER_PRESET_LABELS[option]}
          </option>
        ))}
        {preset === null && (
          <option value="custom" disabled>
            {t('panelsBBuild.customOpenings')}
          </option>
        )}
      </Select>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor={widthId} className="text-[10px]">
            {t('panelsBBuild.widthIn', { unit: lengthUnitSymbol(unit) })}
          </Label>
          <RoomDimensionInput
            id={widthId}
            value={dormer.width}
            onCommit={(width) => actions.updateDormer(dormer.id, { width })}
            min={MIN_DORMER_WIDTH}
            max={maxWidth ?? MAX_DORMER_WIDTH}
            step={0.1}
          />
        </div>
        <div>
          <Label htmlFor={offsetId} className="text-[10px]">
            {t('panelsBBuild.offsetIn', { unit: lengthUnitSymbol(unit) })}
          </Label>
          <RoomDimensionInput
            id={offsetId}
            value={dormer.offset ?? 0}
            onCommit={(offset) => actions.updateDormer(dormer.id, { offset })}
            min={offsetRange?.[0] ?? -20}
            max={offsetRange?.[1] ?? 20}
            step={0.1}
          />
        </div>
      </div>
      {onSlope && !layout.cutout && offsetRange === null && (
        <p className="text-[10px] text-muted-foreground" role="note">
          {t('panelsBBuild.dormerNoFit')}
        </p>
      )}
      <Input
        type="color"
        aria-label={t('panelsBBuild.dormerFinish')}
        value={dormer.color ?? '#ece6da'}
        onChange={(event) => actions.updateDormer(dormer.id, { color: event.target.value })}
        className="h-8 w-full"
      />
    </div>
  );
}
