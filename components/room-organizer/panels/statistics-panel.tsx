'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useActiveFloorIndex, useLayout } from '../hooks/use-layout-store';
import { useLanguage, useT } from '../hooks/use-t';
import { budgetOf, budgetSpent, furnitureSpend } from '../lib/budget';
import { CATEGORIES, CURRENCY_SYMBOL } from '../lib/constants';
import { floorKeepOut } from '../lib/floor-keep-out';
import { buildingArea } from '../lib/footprint';
import { formatArea, formatMoney, formatNumber } from '../lib/format';
import { footprintArea, itemCountByCategory } from '../lib/geometry';
import { categoryLabel, floorLabel } from '../lib/i18n/names';
import { householdLacks, NEED_KINDS, NEED_LACK_LABELS } from '../lib/npc-needs';
import { floorRooms, hasTooManyWalls, MAX_ROOM_WALLS } from '../lib/room-detect';
import { houseRoomScores, ROOM_CHECKS, ROOM_TYPE_LABELS, roomCheckLabel, type RoomType } from '../lib/room-score';
import { ENTRANCE_DOOR_ID, ENTRANCE_WALL_ID } from '../lib/street';
import { zoneContains, zoneStats } from '../lib/zones';
import { iconForCategory, InlineIcon } from '../plotcraft/icon';
import { RoomMoodSection } from './room-mood-section';

/** A row's name with its storey's once the house has several (the storey in the current language). */
function withStorey(name: string, storey: string | null): string {
  return storey === null ? name : `${name} · ${floorLabel({ name: storey })}`;
}

export function StatisticsPanel(): JSX.Element {
  // `layout` from the store selector; `collidingIds` stays on the context.
  const layout = useLayout();
  const unit = useLengthUnit();
  const t = useT();
  const lang = useLanguage();
  // The editor as the drawer holds it: frozen while the drawer is closed.
  const { collidingIds, layout: heldLayout, activeFloorIndex: heldFloorIndex } = useRoomEditor();
  const budget = budgetOf(layout);
  // Collisions are checked on the active floor only; everything else here
  // covers the whole house, and the labels say which is which (#438).
  const collisionsOnActiveFloor = collidingIds.size;
  const activeFloorIndex = useActiveFloorIndex();
  const activeFloor = layout.floors[activeFloorIndex];
  const activeFloorName = activeFloor ? floorLabel(activeFloor) : undefined;

  // The porch door is structure, not furniture (#382).
  const allItems = useMemo(
    () => layout.floors.flatMap((floor) => floor.items).filter((item) => item.id !== ENTRANCE_DOOR_ID),
    [layout.floors]
  );

  // What the header and the library cards show: under the hard budget it
  // includes the write-off of what was sold back (#463e).
  const cost = budgetSpent(layout);
  // Per floor: a lamp upstairs doesn't stand on the desk below it (#462).
  const footprint = useMemo(
    () => layout.floors.reduce((sum, floor) => sum + footprintArea(floor.items), 0),
    [layout.floors]
  );
  const roomArea = buildingArea(layout);
  const totalArea = roomArea * layout.floors.length;
  const density = totalArea > 0 ? Math.min(100, (footprint / totalArea) * 100) : 0;
  const counts = useMemo(() => itemCountByCategory(allItems), [allItems]);
  const budgetUsedRatio = budget > 0 ? Math.min(1, cost / budget) : 0;
  const overBudget = cost > budget;
  // Per-room cost / count / area from the zones drawn on each floor (#155);
  // the floor name only disambiguates once there is more than one floor.
  const zoneRows = useMemo(
    () =>
      layout.floors.flatMap((floor, index) =>
        (floor.zones ?? []).map((zone) => ({
          key: `${floor.id}:${zone.id}`,
          label: zone.name,
          storeyName: layout.floors.length > 1 ? floor.name : null,
          color: zone.color,
          ...zoneStats(zone, floor.items, floorKeepOut(layout, index)),
        }))
      ),
    [layout]
  );
  // What each zone is for and how nice it is (#613). From the held editor,
  // so a closed drawer holding this tab pays nothing on an edit; the active
  // storey's collisions are the editor's own set, so only other storeys
  // cost a collision pass, and those are cached.
  const scoreRows = useMemo(
    () =>
      // A cosy prompt (#1124) is relaxed: no stars.
      (heldLayout.cozy ? [] : houseRoomScores(heldLayout, { floorIndex: heldFloorIndex, ids: collidingIds })).map((score) => ({
        key: `${heldLayout.floors[score.floorIndex]?.id ?? score.floorIndex}:${score.zone.id}`,
        label: score.zone.name,
        storeyName: heldLayout.floors.length > 1 ? (heldLayout.floors[score.floorIndex]?.name ?? '') : null,
        ...score,
      })),
    [heldLayout, heldFloorIndex, collidingIds]
  );
  // What the walkers go without, storey by storey (#906): they keep to
  // their storey, so each one needs its own. From the held editor too.
  const lackRows = useMemo(() => {
    const several = heldLayout.floors.length > 1;
    return householdLacks(heldLayout)
      .filter((storey) => storey.lacks.length > 0)
      .map((storey) => {
        const floor = heldLayout.floors[storey.floorIndex];
        // A storey with nothing for them yet says so, not four lacks in a row.
        const text =
          storey.lacks.length === NEED_KINDS.length ? t('panelsBBuild.nothingYet') : storey.lacks.map((need) => NEED_LACK_LABELS[need]).join(', ');
        return {
          key: floor?.id ?? String(storey.floorIndex),
          text: several
            ? t('panelsBBuild.storeyLacks', { floor: floor ? floorLabel(floor) : '', needs: text })
            : `${text.charAt(0).toLocaleUpperCase(lang)}${text.slice(1)}`,
        };
      });
  }, [heldLayout, t, lang]);
  const scoredRows = scoreRows.filter((row): row is (typeof scoreRows)[number] & { type: RoomType } => row.type !== null);
  // The rooms the walls close on each floor (#719), named after the zone
  // over them. A floor with no partitions is one room, which says nothing.
  const roomRows = useMemo(
    () =>
      layout.floors.flatMap((floor, index) => {
        if (!floor.interiorWalls?.some((wall) => wall.id !== ENTRANCE_WALL_ID)) return [];
        return floorRooms(layout, index).map((room, roomIndex) => {
          // An unnamed room is numbered at render, in the language shown.
          const name = floor.zones?.find((zone) => zoneContains(zone, room.anchor.x, room.anchor.z))?.name ?? null;
          return {
            key: `${floor.id}:${roomIndex}`,
            name,
            number: roomIndex + 1,
            floorName: layout.floors.length > 1 ? floor.name : null,
            area: room.area,
          };
        });
      }),
    [layout]
  );
  const roomLabel = (row: (typeof roomRows)[number]): string => {
    const name = row.name ?? t('panelsBBuild.roomNumber', { number: row.number });
    return withStorey(name, row.floorName);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="chart" />{t('panelsBBuild.statsTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <p className="text-muted-foreground">{t('panelsBBuild.wholeHouse')}</p>
        <StatRow label={t('panelsBBuild.items')}>{allItems.length}</StatRow>
        <StatRow label={t('panelsBBuild.floors')}>{layout.floors.length}</StatRow>
        <StatRow label={t('panelsBBuild.areaPerFloor')}>{formatArea(roomArea, unit)}</StatRow>
        <StatRow label={t('panelsBBuild.totalFloorArea')}>{formatArea(totalArea, unit)}</StatRow>
        <StatRow label={t('panelsBBuild.furnitureFootprint')}>
          {t('panelsBBuild.footprintShare', { area: formatArea(footprint, unit), percent: formatNumber(Math.round(density)) })}
        </StatRow>
        <ProgressBar value={density / 100} label={t('panelsBBuild.coverage')} intent={density > 70 ? 'warning' : 'normal'} />

        {collisionsOnActiveFloor > 0 && (
          <StatRow
            label={activeFloorName === undefined ? t('panelsBBuild.collisionsHere') : t('panelsBBuild.collisionsOn', { floor: activeFloorName })}
            highlight
          >
            <InlineIcon name="warn" />{collisionsOnActiveFloor}
          </StatRow>
        )}

        <div className="pt-2 border-t space-y-1">
          <StatRow label={t('panelsBBuild.cost')} highlight={overBudget}>
            {CURRENCY_SYMBOL}
            {formatNumber(cost)}
          </StatRow>
          <StatRow label={t('panelsBBuild.budget')}>
            {CURRENCY_SYMBOL}
            {formatNumber(budget)}
          </StatRow>
          <ProgressBar value={budgetUsedRatio} label={t('panelsBBuild.budget')} intent={overBudget ? 'danger' : 'normal'} />
        </div>

        {counts.size > 0 && (
          <div className="pt-2 border-t space-y-1">
            <p className="text-muted-foreground">{t('panelsBBuild.byCategory')}</p>
            {CATEGORIES.filter((category) => counts.has(category.key)).map((category) => (
              <StatRow key={category.key} label={<><InlineIcon name={iconForCategory(category.key)} />{categoryLabel(category.key)}</>}>
                {counts.get(category.key) ?? 0}
              </StatRow>
            ))}
          </div>
        )}

        {layout.floors.some(hasTooManyWalls) && (
          <p className="pt-2 border-t text-muted-foreground">{t('panelsBBuild.roomsCapped', { count: MAX_ROOM_WALLS })}</p>
        )}

        {roomRows.length > 0 && (
          <div className="pt-2 border-t space-y-1" aria-label={t('panelsBBuild.rooms')}>
            <p className="text-muted-foreground">{t('panelsBBuild.rooms')}</p>
            {roomRows.map((row) => (
              <StatRow key={row.key} label={roomLabel(row)}>
                {formatArea(row.area, unit)}
              </StatRow>
            ))}
          </div>
        )}

        {zoneRows.length > 0 && (
          <div className="pt-2 border-t space-y-1" aria-label={t('panelsBBuild.byZone')}>
            <p className="text-muted-foreground">{t('panelsBBuild.byZone')}</p>
            {zoneRows.map((row) => (
              <div key={row.key} className="flex justify-between items-baseline gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="truncate">{withStorey(row.label, row.storeyName)}</span>
                </span>
                <span className="shrink-0 font-medium">
                  {row.itemCount} · {formatMoney(row.cost)} · {formatArea(row.area, unit)}
                </span>
              </div>
            ))}
          </div>
        )}

        {scoreRows.length > 0 && (
          <div className="pt-2 border-t space-y-1" role="group" aria-label={t('panelsBBuild.roomScores')}>
            <p className="text-muted-foreground">{t('panelsBBuild.roomScores')}</p>
            {scoredRows.map((row) => (
              <div key={row.key}>
                <div className="flex justify-between items-baseline gap-2">
                  <span className="truncate text-muted-foreground">
                    {withStorey(row.label, row.storeyName)} · {ROOM_TYPE_LABELS[row.type]}
                  </span>
                  <Stars count={row.stars} of={ROOM_CHECKS.length} />
                </div>
                {row.missing.length > 0 && (
                  <p className="text-muted-foreground">
                    {t('panelsBBuild.moreStars', {
                      checks: ROOM_CHECKS.filter((check) => row.missing.includes(check.key))
                        .map((check) => roomCheckLabel(check, unit, row.space))
                        .join(', '),
                    })}
                  </p>
                )}
              </div>
            ))}
            {scoredRows.length < scoreRows.length && (
              <p className="text-muted-foreground">
                {t('panelsBBuild.zoneBecomesRoom')}
              </p>
            )}
          </div>
        )}

        <RoomMoodSection />

        <div className="pt-2 border-t space-y-1" role="group" aria-label={t('panelsBBuild.household')}>
          <p className="text-muted-foreground">{t('panelsBBuild.household')}</p>
          {lackRows.length === 0 ? (
            <p>
              {heldLayout.floors.length > 1 ? t('panelsBBuild.householdFineEveryFloor') : t('panelsBBuild.householdFine')}
            </p>
          ) : (
            <>
              <p>{t('panelsBBuild.householdLacks')}</p>
              {lackRows.map((row) => (
                <p key={row.key} className="font-medium">
                  {row.text}
                </p>
              ))}
            </>
          )}
        </div>

        {layout.floors.length > 1 && (
          <div className="pt-2 border-t space-y-1">
            <p className="text-muted-foreground">{t('panelsBBuild.byFloor')}</p>
            {layout.floors.map((floor) => {
              // The porch door is free here too, so the floors add up (#693).
              const floorCost = furnitureSpend({ floors: [floor] });
              return (
                <StatRow key={floor.id} label={floorLabel(floor)}>
                  {floor.items.length} · {formatMoney(floorCost)}
                </StatRow>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface StatRowProps {
  label: React.ReactNode;
  highlight?: boolean;
  children: React.ReactNode;
}

function StatRow({ label, highlight = false, children }: StatRowProps): JSX.Element {
  return (
    <div className="flex justify-between items-baseline">
      <span className="text-muted-foreground">{label}</span>
      <span className={highlight ? 'font-semibold pc-danger-ink' : 'font-medium'}>{children}</span>
    </div>
  );
}

/** A room's score as filled and empty stars, read out as "3 of 5 stars". */
function Stars({ count, of }: { count: number; of: number }): JSX.Element {
  const t = useT();
  return (
    <span role="img" aria-label={t('panelsBBuild.starsOf', { count, of })} className="shrink-0 font-medium tracking-wider">
      {'★'.repeat(count)}
      <span className="text-muted-foreground">{'☆'.repeat(of - count)}</span>
    </span>
  );
}

interface ProgressBarProps {
  value: number;
  label: string;
  intent: 'normal' | 'warning' | 'danger';
}

const DANGER_STRIPES: React.CSSProperties = {
  backgroundImage: 'repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.55) 0 3px, transparent 3px 6px)',
};

function ProgressBar({ value, label, intent }: ProgressBarProps): JSX.Element {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  const tone =
    intent === 'danger' ? 'bg-red-500' : intent === 'warning' ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-1.5 w-full bg-muted rounded-full overflow-hidden"
    >
      {/* Danger is striped as well as red (#1182): it reads without telling red from green. */}
      <div className={`h-full ${tone} transition-all motion-reduce:transition-none`} style={{ width: `${pct}%`, ...(intent === 'danger' ? DANGER_STRIPES : {}) }} />
    </div>
  );
}
