'use client';

import { useId, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { frameCheck, setAccessCheck, setAccessRuleSet, setKitchenTriangle, usePlanChecks } from '../hooks/plan-checks';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { ACCESS_RULE_SETS, isAccessRuleSet, type AccessRuleSetId } from '../lib/access-rules';
import { formatMetres, type LengthUnit } from '../lib/format';
import { floorLabel, itemLabel } from '../lib/i18n/names';
import { AISLE_GOOD, AISLE_MIN, LEG_MAX, LEG_MIN, TOTAL_MAX, TOTAL_MIN, storeyKitchens, type KitchenCheck, type TriangleCorner } from '../lib/kitchen-triangle';
import { listAnd } from '../lib/message-lists';
import { hasTooManyWalls, MAX_ROOM_WALLS } from '../lib/room-detect';
import { ROOM_TYPE_LABELS, type RoomType } from '../lib/room-score';
import { InlineIcon } from '../plotcraft/icon';
import type { AccessFinding } from '../lib/access-check';
import type { MessageId } from '../lib/i18n';
import type { FurnitureItem, RoomLayout } from '../lib/types';

type Translate = ReturnType<typeof useT>;

const RULE_LABELS: Readonly<Record<AccessRuleSetId, MessageId>> = {
  simple: 'checks.ruleSimple',
  iso: 'checks.ruleIso',
  ada: 'checks.ruleAda',
};
const ROUTE_MISSING: Readonly<Partial<Record<RoomType, MessageId>>> = {
  bedroom: 'checks.routeNoBedroom',
  bathroom: 'checks.routeNoBathroom',
  kitchen: 'checks.routeNoKitchen',
};
const ROUTE_BLOCKED: Readonly<Partial<Record<RoomType, MessageId>>> = {
  bedroom: 'checks.routeBlockedBedroom',
  bathroom: 'checks.routeBlockedBathroom',
  kitchen: 'checks.routeBlockedKitchen',
};
const ROUTE_OK: Readonly<Partial<Record<RoomType, MessageId>>> = {
  bedroom: 'checks.routeOkBedroom',
  bathroom: 'checks.routeOkBathroom',
  kitchen: 'checks.routeOkKitchen',
};
const LEG_LABELS: Readonly<Record<string, MessageId>> = {
  'sink-hob': 'checks.legSinkHob',
  'hob-fridge': 'checks.legHobFridge',
  'fridge-sink': 'checks.legFridgeSink',
};
const NEEDS: Readonly<Record<TriangleCorner, MessageId>> = {
  sink: 'checks.needSink',
  hob: 'checks.needHob',
  fridge: 'checks.needFridge',
};
const VERDICTS: Readonly<Record<'short' | 'long' | 'ok' | 'narrow' | 'tight', MessageId>> = {
  short: 'checks.verdictShort',
  long: 'checks.verdictLong',
  ok: 'checks.verdictOk',
  narrow: 'checks.verdictNarrow',
  tight: 'checks.verdictTight',
};

/** How much round a finding the camera shows (m). */
const FRAME_SIZE: Readonly<Record<AccessFinding['kind'], number>> = {
  door: 2,
  corridor: 3,
  turning: 3,
  routeMissing: 4,
  routeBlocked: 4,
  noEntrance: 4,
  entranceBlocked: 2,
};

/** A length as the rules give it: to the millimetre where they do (the ADA-like 0.815 m), else to the centimetre. */
function ruleMetres(value: number, unit: LengthUnit): string {
  const millimetres = Math.abs(value * 100 - Math.round(value * 100)) > 1e-6;
  return formatMetres(value, millimetres ? 3 : undefined, unit);
}

function findingText(finding: AccessFinding, items: readonly FurnitureItem[], unit: LengthUnit, t: Translate): string {
  const m = (value: number): string => formatMetres(value, undefined, unit);
  const need = (value: number): string => ruleMetres(value, unit);
  switch (finding.kind) {
    case 'door': {
      const door = items.find((item) => item.id === finding.itemId);
      return t('checks.doorNarrow', { name: door ? itemLabel(door) : '', width: m(finding.width), need: need(finding.need) });
    }
    case 'corridor': {
      const id = finding.cause === 'walls'
        ? (finding.approx ? 'checks.corridorWallsAbout' : 'checks.corridorWalls')
        : (finding.approx ? 'checks.corridorFurnitureAbout' : 'checks.corridorFurniture');
      return t(id, { width: m(finding.width), need: need(finding.need) });
    }
    case 'turning': {
      const id = finding.cause === 'size'
        ? (finding.approx ? 'checks.turningSizeAbout' : 'checks.turningSize')
        : (finding.approx ? 'checks.turningFurnitureAbout' : 'checks.turningFurniture');
      return t(id, {
        room: finding.room ? ROOM_TYPE_LABELS[finding.room] : t('checks.aRoom'),
        width: m(finding.width),
        need: need(finding.need),
      });
    }
    case 'routeMissing':
      return t(ROUTE_MISSING[finding.room] ?? 'checks.routeNoKitchen');
    case 'routeBlocked':
      return t(ROUTE_BLOCKED[finding.room] ?? 'checks.routeBlockedKitchen');
    case 'noEntrance':
      return t('checks.noEntrance');
    case 'entranceBlocked':
      return t('checks.entranceBlocked');
    default:
      return '';
  }
}

/**
 * The plan checks (#1107, #1108): "Check access" switches the access marks
 * on the plan and lists what they flag; the kitchen work triangle lists each
 * kitchen's legs, aisles and door clashes. Tapping a line frames it. Reads
 * the editor as the drawer holds it, so nothing is worked out while the
 * drawer is shut.
 */
export function PlanChecksPanel(): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const ruleId = useId();
  const { layout, activeFloorIndex } = useRoomEditor();
  const refuse = useRefusal();
  const { access, ruleSet, triangle: showTriangle, focus, report: reporter, loading } = usePlanChecks();
  const floor = layout.floors[activeFloorIndex];
  const report = useMemo(() => (access && reporter ? reporter(layout, activeFloorIndex, ruleSet) : null), [access, reporter, layout, activeFloorIndex, ruleSet]);
  const kitchens = useMemo(() => storeyKitchens(layout, activeFloorIndex), [layout, activeFloorIndex]);
  const m = (value: number): string => formatMetres(value, undefined, unit);
  const rules = report?.rules;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="check" />{t('checks.title')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <section className="space-y-2" aria-label={t('checks.accessTitle')}>
          <Button
            variant={access ? 'default' : 'outline'}
            size="sm"
            className="w-full text-xs"
            aria-pressed={access}
            onClick={() => setAccessCheck(!access, () => refuse(t('checks.loadFailed')))}
          >
            {access ? t('checks.accessHide') : t('checks.accessShow')}
          </Button>
          <p className="text-muted-foreground">{t('checks.accessIntro')}</p>
          {access && loading && !report && <p className="text-muted-foreground" role="status">{t('checks.loading')}</p>}
          {access && report && rules && floor && (
            <>
              <div className="flex items-center gap-2">
                <label htmlFor={ruleId} className="shrink-0">{t('checks.ruleSet')}</label>
                <Select
                  id={ruleId}
                  value={ruleSet}
                  onValueChange={(value) => {
                    if (isAccessRuleSet(value)) setAccessRuleSet(value);
                  }}
                  className="h-8 min-w-0 flex-1 text-xs"
                >
                  {ACCESS_RULE_SETS.map((id) => (
                    <option key={id} value={id}>
                      {t(RULE_LABELS[id])}
                    </option>
                  ))}
                </Select>
              </div>
              <p className="text-muted-foreground">{t('checks.ruleNumbers', { door: ruleMetres(rules.door, unit), corridor: ruleMetres(rules.corridor, unit), turning: ruleMetres(rules.turning, unit) })}</p>
              <p className="font-medium">{t('checks.disclaimer')}</p>
              <p className="text-muted-foreground">
                {t('checks.checked', { doors: report.doorsChecked, rooms: report.roomsChecked, corridors: report.corridorsChecked })}
              </p>
              {report.roomsCapped && <p className="text-muted-foreground">{t('checks.roomsCapped', { count: MAX_ROOM_WALLS })}</p>}
              {report.findings.length === 0 ? (
                <p>{t('checks.nothingFound')}</p>
              ) : (
                <>
                  <p className="text-muted-foreground">{t('checks.tapToFrame')}</p>
                  <ul className="space-y-1" aria-label={t('checks.accessTitle')}>
                    {report.findings.map((finding) => {
                      const text = findingText(finding, floor.items, unit, t);
                      const at = finding.at;
                      return (
                        <li key={finding.id}>
                          {at ? (
                            <button
                              type="button"
                              className="flex w-full items-start gap-1 rounded-sm px-1 py-0.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              aria-current={focus === finding.id ? 'true' : undefined}
                              onClick={() => frameCheck(finding.id, { at, size: FRAME_SIZE[finding.kind] })}
                            >
                              <InlineIcon name="warn" />
                              <span>{text}</span>
                            </button>
                          ) : (
                            <span className="flex items-start gap-1 px-1"><InlineIcon name="warn" /><span>{text}</span></span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              {activeFloorIndex === report.entranceFloorIndex ? (
                report.routes.length > 0 && (
                  <ul className="space-y-1">
                    {report.routes.map((route) => {
                      const end = route.points[route.points.length - 1];
                      return (
                        <li key={route.room}>
                          <button
                            type="button"
                            className="flex w-full items-start gap-1 rounded-sm px-1 py-0.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => end && frameCheck(null, { at: end, size: 4 })}
                          >
                            <InlineIcon name="check" />
                            <span>{t(ROUTE_OK[route.room] ?? 'checks.routeOkKitchen')}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )
              ) : (
                <p className="text-muted-foreground">
                  {t('checks.routeElsewhere', { floor: floorLabel(layout.floors[report.entranceFloorIndex] ?? { name: '' }) })}
                </p>
              )}
            </>
          )}
        </section>

        <section className="space-y-2 border-t pt-2" aria-label={t('checks.kitchenTitle')}>
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">{t('checks.kitchenTitle')}</p>
            <label className="flex shrink-0 items-center gap-1 text-muted-foreground">
              <input type="checkbox" checked={showTriangle} onChange={(event) => setKitchenTriangle(event.target.checked)} />
              {t('checks.triangleShow')}
            </label>
          </div>
          <p className="text-muted-foreground">
            {t('checks.kitchenIntro', {
              legMin: m(LEG_MIN),
              legMax: m(LEG_MAX),
              totalMin: m(TOTAL_MIN),
              totalMax: m(TOTAL_MAX),
              aisleMin: m(AISLE_MIN),
              aisleGood: m(AISLE_GOOD),
            })}
          </p>
          {floor && hasTooManyWalls(floor) ? (
            <p className="text-muted-foreground">{t('checks.kitchenCapped', { count: MAX_ROOM_WALLS })}</p>
          ) : kitchens.length === 0 ? (
            <p>{t('checks.kitchenNone')}</p>
          ) : (
            kitchens.map((kitchen, index) => (
              <KitchenRows key={`${kitchen.anchor.x}:${kitchen.anchor.z}`} kitchen={kitchen} number={kitchens.length > 1 ? index + 1 : null} layout={layout} items={floor?.items ?? []} unit={unit} t={t} />
            ))
          )}
        </section>
      </CardContent>
    </Card>
  );
}

interface KitchenRowsProps {
  kitchen: KitchenCheck;
  number: number | null;
  layout: RoomLayout;
  items: readonly FurnitureItem[];
  unit: LengthUnit;
  t: Translate;
}

function KitchenRows({ kitchen, number, items, unit, t }: KitchenRowsProps): JSX.Element {
  const m = (value: number): string => formatMetres(value, undefined, unit);
  const name = (id: string): string => {
    const item = items.find((entry) => entry.id === id);
    return item ? itemLabel(item) : '';
  };
  const frame = (): void => frameCheck(null, { at: kitchen.anchor, size: 4 });
  const triangle = kitchen.triangle;
  return (
    <div className="space-y-1">
      <button
        type="button"
        className="w-full rounded-sm px-1 py-0.5 text-left font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={frame}
      >
        {number === null ? ROOM_TYPE_LABELS.kitchen : t('checks.kitchenNumber', { n: number })}
      </button>
      {kitchen.missing.length > 0 && <p className="px-1 text-muted-foreground">{t('checks.kitchenMissing', { things: listAnd(kitchen.missing.map((corner) => t(NEEDS[corner]))) })}</p>}
      {triangle && (
        <ul className="space-y-0.5 px-1">
          {triangle.legs.map((leg) => (
            <Row key={`${leg.from}-${leg.to}`} text={t(LEG_LABELS[`${leg.from}-${leg.to}`]!, { length: m(leg.length) })} verdict={leg.verdict} t={t} />
          ))}
          <Row text={t('checks.total', { length: m(triangle.total) })} verdict={triangle.totalVerdict} t={t} />
          {triangle.shape !== 'standard' && <li className="text-muted-foreground">{t(triangle.shape === 'galley' ? 'checks.galley' : 'checks.oneWall')}</li>}
        </ul>
      )}
      {(kitchen.aisles.length > 0 || kitchen.clashes.length > 0) && (
        <ul className="space-y-0.5 px-1">
          {kitchen.aisles.map((aisle) => (
            <Row key={`${aisle.a.x}:${aisle.a.z}`} text={t('checks.aisle', { width: m(aisle.width) })} verdict={aisle.verdict} t={t} />
          ))}
          {kitchen.clashes.map((clash) => (
            <li key={`${clash.itemId}:${clash.withId}`} className="flex items-start gap-1">
              <InlineIcon name="warn" />
              <span>
                {clash.withDoor
                  ? t('checks.clashDoors', { name: name(clash.itemId), other: name(clash.withId) })
                  : t('checks.clashItem', { name: name(clash.itemId), other: name(clash.withId) })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ text, verdict, t }: { text: string; verdict: keyof typeof VERDICTS; t: Translate }): JSX.Element {
  const ok = verdict === 'ok';
  return (
    <li className="flex items-baseline justify-between gap-2">
      <span>{text}</span>
      <span className={ok ? 'shrink-0 text-muted-foreground' : 'shrink-0 font-medium'}>
        {!ok && <InlineIcon name="warn" />}
        {t(VERDICTS[verdict])}
      </span>
    </li>
  );
}
