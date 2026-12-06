'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { entranceRefusal } from '../hooks/layout-reducer';
import { useRefusal } from '../hooks/use-refusal';
import { type MessageId, useT } from '../hooks/use-t';
import { lengthUnitSymbol } from '../lib/format';
import { MAX_TERRAIN_Y, MIN_TERRAIN_Y, NEIGHBOUR_FLAGS } from '../lib/site';
import { storeyHeight } from '../lib/storeys';
import {
  DEFAULT_ENTRANCE,
  ENTRANCE_LIMITS,
  ENTRANCE_PROBLEM_LABELS,
  entranceOffsetRange,
  entranceProblem,
} from '../lib/street';
import { InlineIcon } from '../plotcraft/icon';
import { RoomDimensionInput } from './room-settings-panel';
import type { EntranceSpec, NeighbourFlag } from '../lib/types';

const NEIGHBOUR_LABELS: Record<NeighbourFlag, MessageId> = {
  west: 'panelsBBuild.neighbourWest',
  east: 'panelsBBuild.neighbourEast',
  street: 'panelsBBuild.neighbourStreet',
  across: 'panelsBBuild.neighbourAcross',
};

/**
 * Sloped site, party-wall neighbours (#202) and the street of houses beyond
 * them (#310). Ground heights are relative to the ground floor: the street
 * runs along the north (front) side.
 */
export function SitePanel(): JSX.Element {
  const { layout, actions } = useRoomEditor();
  const unit = useLengthUnit();
  const t = useT();
  const view = useViewSettings('view2D');
  const slopeLabelId = useId();
  const entranceLabelId = useId();
  const frontId = useId();
  const backId = useId();
  const entranceWidthId = useId();
  const entranceDepthId = useId();
  const entranceOffsetId = useId();
  const entrance = layout.entrance;
  const refuse = useRefusal();
  // A change that would run the porch's back wall into the cut corner's wall is refused with why (#1144).
  const setEntrance = (spec: EntranceSpec | null) => {
    const refusal = entranceRefusal(layout, spec);
    if (refusal) refuse(refusal);
    else actions.setEntrance(spec);
  };
  // The reachable offset and the reason nothing renders come from the same
  // helpers the geometry uses, so the field can't be stepped into a dead
  // zone and an unbuildable recess says why instead of showing "On" (#281).
  const [offsetMin, offsetMax] = entrance ? entranceOffsetRange(entrance, layout.width) : [-20, 20];
  const problem = entrance
    ? entranceProblem(entrance, {
        width: layout.width,
        depth: layout.height,
        cutout: layout.cutout,
        floors: layout.floors,
        ...(layout.terrain ? { terrain: layout.terrain } : {}),
      })
    : null;
  const pavement = layout.frontage === 'pavement';
  const terrain = layout.terrain;
  const streetOn = layout.neighbours?.street === true || layout.neighbours?.across === true;

  // A sensible first slope: the street a storey up, so the ground floor is
  // a basement at the front and opens onto the garden at the back.
  const startSlope = () =>
    actions.setTerrain({ frontY: Math.min(MAX_TERRAIN_Y, storeyHeight(layout.floors[0])), backY: 0 });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="mountain" />{t('panelsBBuild.siteTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* None of this is drawn on the plan: say so instead of letting the
            controls look broken, but keep them live — the 3D view shows the
            result on the way back (#289). */}
        {view.view2D && (
          <p className="text-[10px] text-muted-foreground" role="note">
            {t('panelsBBuild.shown3DOnly')}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <Label id={slopeLabelId} className="text-xs">{t('panelsBBuild.slopedSite')}</Label>
          <Button
            variant={terrain ? 'default' : 'outline'}
            size="sm"
            className="text-xs"
            role="switch"
            aria-checked={terrain !== undefined}
            aria-labelledby={slopeLabelId}
            onClick={() => (terrain ? actions.setTerrain(null) : startSlope())}
          >
            {terrain ? t('panelsBBuild.on') : t('panelsBBuild.off')}
          </Button>
        </div>
        {terrain && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor={frontId} className="text-xs">
                {t('panelsBBuild.streetLevel', { unit: lengthUnitSymbol(unit) })}
              </Label>
              <RoomDimensionInput
                id={frontId}
                value={terrain.frontY}
                onCommit={(frontY) => actions.setTerrain({ ...terrain, frontY })}
                min={MIN_TERRAIN_Y}
                max={MAX_TERRAIN_Y}
                step={0.1}
              />
            </div>
            <div>
              <Label htmlFor={backId} className="text-xs">
                {t('panelsBBuild.gardenLevel', { unit: lengthUnitSymbol(unit) })}
              </Label>
              <RoomDimensionInput
                id={backId}
                value={terrain.backY}
                onCommit={(backY) => actions.setTerrain({ ...terrain, backY })}
                min={MIN_TERRAIN_Y}
                max={MAX_TERRAIN_Y}
                step={0.1}
              />
            </div>
          </div>
        )}
        <div>
          <Label className="text-xs">{t('panelsBBuild.neighbours')}</Label>
          <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label={t('panelsBBuild.neighbours')}>
            {NEIGHBOUR_FLAGS.map((flag) => {
              const present = layout.neighbours?.[flag] === true;
              return (
                <Button
                  key={flag}
                  variant={present ? 'default' : 'outline'}
                  size="sm"
                  className="text-xs"
                  aria-pressed={present}
                  onClick={() => actions.setNeighbour(flag, !present)}
                >
                  {t(NEIGHBOUR_LABELS[flag])}
                </Button>
              );
            })}
          </div>
          {streetOn && (
            <Button
              variant="outline"
              size="sm"
              className="mt-2 w-full text-xs"
              onClick={() => actions.shuffleStreet()}
              title={t('panelsBBuild.shuffleStreetTitle')}
            >
              <InlineIcon name="dice" />{t('panelsBBuild.shuffleStreet')}
            </Button>
          )}
        </div>
        <div>
          <Label className="text-xs">{t('panelsBBuild.frontage')}</Label>
          <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label={t('panelsBBuild.frontage')}>
            {(['garden', 'pavement'] as const).map((frontage) => {
              const active = (layout.frontage ?? 'garden') === frontage;
              return (
                <Button
                  key={frontage}
                  variant={active ? 'default' : 'outline'}
                  size="sm"
                  className="text-xs"
                  aria-pressed={active}
                  onClick={() => actions.setFrontage(frontage)}
                >
                  {frontage === 'garden' ? t('panelsBBuild.frontGarden') : t('panelsBBuild.pavement')}
                </Button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Label id={entranceLabelId} className="text-xs">{t('panelsBBuild.recessedEntrance')}</Label>
          <Button
            variant={entrance ? 'default' : 'outline'}
            size="sm"
            className="text-xs"
            role="switch"
            aria-checked={entrance !== undefined}
            aria-labelledby={entranceLabelId}
            onClick={() => setEntrance(entrance ? null : DEFAULT_ENTRANCE)}
          >
            {entrance ? t('panelsBBuild.on') : t('panelsBBuild.off')}
          </Button>
        </div>
        {entrance && (
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label htmlFor={entranceWidthId} className="text-[10px]">
                {t('panelsBBuild.widthIn', { unit: lengthUnitSymbol(unit) })}
              </Label>
              <RoomDimensionInput
                id={entranceWidthId}
                value={entrance.width}
                onCommit={(width) => setEntrance({ ...entrance, width })}
                min={ENTRANCE_LIMITS.width[0]}
                max={ENTRANCE_LIMITS.width[1]}
                step={0.1}
              />
            </div>
            <div>
              <Label htmlFor={entranceDepthId} className="text-[10px]">
                {t('panelsBBuild.depthIn', { unit: lengthUnitSymbol(unit) })}
              </Label>
              <RoomDimensionInput
                id={entranceDepthId}
                value={entrance.depth}
                onCommit={(depth) => setEntrance({ ...entrance, depth })}
                min={ENTRANCE_LIMITS.depth[0]}
                max={ENTRANCE_LIMITS.depth[1]}
                step={0.1}
              />
            </div>
            <div>
              <Label htmlFor={entranceOffsetId} className="text-[10px]">
                {t('panelsBBuild.offsetIn', { unit: lengthUnitSymbol(unit) })}
              </Label>
              <RoomDimensionInput
                id={entranceOffsetId}
                value={entrance.offset ?? 0}
                onCommit={(offset) => setEntrance({ ...entrance, offset })}
                min={offsetMin}
                max={offsetMax}
                step={0.1}
              />
            </div>
          </div>
        )}
        {problem && (
          <p className="text-[10px] text-amber-700" role="status">
            {ENTRANCE_PROBLEM_LABELS[problem]}
          </p>
        )}
        <p className="text-[10px] text-muted-foreground">
          {pavement ? `${t('panelsBBuild.pavementNote')} ` : ''}
          {entrance ? `${t('panelsBBuild.porchNote')} ` : ''}
          {t('panelsBBuild.siteNote')}
        </p>
      </CardContent>
    </Card>
  );
}
