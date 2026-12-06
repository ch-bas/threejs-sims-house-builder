'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import {
  BALCONY_DEFAULT,
  BALCONY_DEPTHS,
  BALCONY_WIDTHS,
  MAX_BALCONIES,
  MIN_COVER_SIZE,
  balconyRefusal,
  balconyStates,
  balconyWallFrame,
  balconyWalls,
  coverMisfit,
  withGroundCover,
  type BalconyMisfit,
  type CoverMisfit,
} from '../lib/extensions';
import { formatMetres } from '../lib/format';
import { groundLabel } from '../lib/i18n/names';
import { Icon } from '../plotcraft/icon';
import type { t as translate } from '../lib/i18n';
import type { Balcony, GroundCover } from '../lib/types';

type T = typeof translate;

/** A wall's name in the language shown. */
function wallName(t: T, wall: Balcony['wall'], side: string): string {
  if (wall === 'north') return t('extensions.wallNorth');
  if (wall === 'south') return t('extensions.wallSouth');
  if (wall === 'east') return t('extensions.wallEast');
  if (wall === 'west') return t('extensions.wallWest');
  if (side === 'north') return t('extensions.cornerNorth');
  if (side === 'south') return t('extensions.cornerSouth');
  if (side === 'east') return t('extensions.cornerEast');
  return t('extensions.cornerWest');
}

function misfitText(t: T, misfit: BalconyMisfit): string {
  switch (misfit) {
    case 'ground-floor':
      return t('extensions.misfitGroundFloor');
    case 'too-low':
      return t('extensions.misfitTooLow');
    case 'traced':
      return t('extensions.misfitTraced');
    case 'off-wall':
      return t('extensions.misfitOffWall');
    case 'hidden-wall':
      return t('extensions.misfitHiddenWall');
    case 'into-house':
      return t('extensions.misfitIntoHouse');
    case 'party-wall':
      return t('extensions.misfitPartyWall');
    case 'neighbour':
      return t('extensions.misfitNeighbour');
    case 'street':
      return t('extensions.misfitStreet');
    case 'porch':
      return t('extensions.misfitPorch');
    case 'overlap':
      return t('extensions.misfitOverlap');
    case 'too-many':
      return t('extensions.misfitTooMany', { max: MAX_BALCONIES });
  }
}

function coverMisfitText(t: T, misfit: CoverMisfit, unit: ReturnType<typeof useLengthUnit>): string {
  return misfit === 'too-small' ? t('extensions.coverTooSmall', { size: formatMetres(MIN_COVER_SIZE, undefined, unit) }) : t('extensions.coverTooLow');
}

/** The step a balcony slides along its wall by (m). */
const POSITION_STEP = 0.25;

/**
 * Exterior extensions (#1117): a pergola or a carport over each garden
 * surface, and balconies on the active storey's outer walls. Each choice is
 * one reducer action, so one undo step; a refused one says why.
 */
export function ExtensionsPanel(): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const refuse = useRefusal();
  const { layout, actions, activeFloorIndex } = useRoomEditor();
  const grounds = layout.grounds ?? [];
  const walls = balconyWalls(layout);
  const [wallChoice, setWallChoice] = useState<Balcony['wall']>('south');
  const wall = walls.some((entry) => entry.id === wallChoice) ? wallChoice : (walls[0]?.id ?? 'south');
  const balconies = layout.floors[activeFloorIndex]?.balconies ?? [];
  // Why each isn't built, from the loop the scene builds with.
  const misfits = new Map(balconyStates(layout, activeFloorIndex).map(({ balcony, misfit }) => [balcony.id, misfit]));

  const setCover = (id: string, cover: GroundCover | null) => {
    if (cover !== null && withGroundCover(layout, id, cover) === layout) {
      const ground = grounds.find((entry) => entry.id === id);
      const small = !!ground && (ground.w < MIN_COVER_SIZE || ground.d < MIN_COVER_SIZE);
      refuse(coverMisfitText(t, small ? 'too-small' : 'too-low', unit));
      return;
    }
    actions.setGroundCover(id, cover);
  };
  const sideOf = (id: Balcony['wall']) => walls.find((entry) => entry.id === id)?.side ?? balconyWallFrame(layout, id)?.wall.side ?? 'north';

  const add = () => {
    const frame = balconyWallFrame(layout, wall);
    const candidate: Balcony = { id: '', wall, at: frame ? (frame.lo + frame.hi) / 2 : 0, width: BALCONY_DEFAULT.width, depth: BALCONY_DEFAULT.depth };
    const refusal = balconyRefusal(layout, activeFloorIndex, candidate);
    if (refusal) {
      refuse(misfitText(t, refusal));
      return;
    }
    actions.addBalcony({ wall: candidate.wall, at: candidate.at, width: candidate.width, depth: candidate.depth });
  };

  const update = (balcony: Balcony, patch: Partial<Omit<Balcony, 'id'>>) => {
    const refusal = balconyRefusal(layout, activeFloorIndex, { ...balcony, ...patch });
    if (refusal) {
      refuse(misfitText(t, refusal));
      return;
    }
    actions.updateBalcony(balcony.id, patch);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('extensions.title')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <section className="space-y-2" aria-label={t('extensions.coversHeading')}>
          <p className="text-xs font-semibold">{t('extensions.coversHeading')}</p>
          <p className="text-xs text-muted-foreground">{grounds.length === 0 ? t('extensions.coversNone') : t('extensions.coversIntro')}</p>
          {grounds.length > 0 && (
            <ul className="space-y-1">
              {grounds.map((ground, index) => {
                const nth = grounds.slice(0, index + 1).filter((entry) => entry.kind === ground.kind).length;
                const label = `${groundLabel(ground.kind)} ${nth}`;
                const small = ground.w < MIN_COVER_SIZE || ground.d < MIN_COVER_SIZE;
                const misfit = coverMisfit(layout, ground.id);
                return (
                  <li key={ground.id} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="min-w-0 flex-1">{label}</span>
                    <Select
                      value={ground.cover ?? 'open'}
                      disabled={small && ground.cover === undefined}
                      title={small ? t('extensions.coverTooSmall', { size: formatMetres(MIN_COVER_SIZE, undefined, unit) }) : undefined}
                      onValueChange={(value) => setCover(ground.id, value === 'open' ? null : (value as GroundCover))}
                      className="h-8 w-36 shrink-0 text-xs"
                      aria-label={t('extensions.coverAria', { label })}
                    >
                      <option value="open">{t('extensions.open')}</option>
                      <option value="pergola">{t('extensions.pergola')}</option>
                      <option value="carport">{t('extensions.carport')}</option>
                    </Select>
                    {misfit && <p className="basis-full text-muted-foreground">{t('extensions.notBuilt', { reason: coverMisfitText(t, misfit, unit) })}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-2 border-t pt-2" aria-label={t('extensions.balconiesHeading')}>
          <p className="text-xs font-semibold">{t('extensions.balconiesHeading')}</p>
          {activeFloorIndex === 0 ? (
            <p className="text-xs text-muted-foreground">{t('extensions.balconiesGround')}</p>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Select
                  value={wall}
                  onValueChange={(value) => setWallChoice(value as Balcony['wall'])}
                  className="h-8 min-w-0 flex-1 text-xs"
                  aria-label={t('extensions.wall')}
                >
                  {walls.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {wallName(t, entry.id, entry.side)}
                    </option>
                  ))}
                </Select>
                <Button variant="outline" size="sm" className="text-xs" onClick={add} disabled={walls.length === 0}>
                  {t('extensions.add')}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t('extensions.doorHint')}</p>
              {balconies.length > 0 && (
                <div className="grid grid-cols-3 gap-1 text-xs text-muted-foreground" aria-hidden>
                  <span>{t('extensions.width')}</span>
                  <span>{t('extensions.depth')}</span>
                  <span>{t('extensions.along')}</span>
                </div>
              )}
              {balconies.length > 0 && (
                <ul className="space-y-2">
                  {balconies.map((balcony) => {
                    const name = wallName(t, balcony.wall, sideOf(balcony.wall));
                    const misfit = misfits.get(balcony.id) ?? null;
                    const frame = balconyWallFrame(layout, balcony.wall);
                    const positions: number[] = [];
                    if (frame) {
                      for (let at = frame.lo + balcony.width / 2; at <= frame.hi - balcony.width / 2 + 1e-6; at += POSITION_STEP) positions.push(Math.round(at * 1000) / 1000);
                      if (!positions.includes(balcony.at)) positions.push(balcony.at);
                      positions.sort((a, b) => a - b);
                    }
                    return (
                      <li key={balcony.id} className="space-y-1 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 font-medium">{name}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            aria-label={t('extensions.removeAria', { wall: name })}
                            onClick={() => actions.removeBalcony(balcony.id)}
                          >
                            <Icon name="close" size={12} />
                          </Button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          <Select
                            value={String(balcony.width)}
                            onValueChange={(value) => update(balcony, { width: Number(value) })}
                            className="h-8 text-xs"
                            aria-label={t('extensions.widthAria', { wall: name })}
                          >
                            {[...new Set([...BALCONY_WIDTHS, balcony.width])].sort((a, b) => a - b).map((value) => (
                              <option key={value} value={String(value)}>
                                {formatMetres(value, undefined, unit)}
                              </option>
                            ))}
                          </Select>
                          <Select
                            value={String(balcony.depth)}
                            onValueChange={(value) => update(balcony, { depth: Number(value) })}
                            className="h-8 text-xs"
                            aria-label={t('extensions.depthAria', { wall: name })}
                          >
                            {[...new Set([...BALCONY_DEPTHS, balcony.depth])].sort((a, b) => a - b).map((value) => (
                              <option key={value} value={String(value)}>
                                {formatMetres(value, undefined, unit)}
                              </option>
                            ))}
                          </Select>
                          <Select
                            value={String(balcony.at)}
                            onValueChange={(value) => update(balcony, { at: Number(value) })}
                            className="h-8 text-xs"
                            aria-label={t('extensions.alongAria', { wall: name })}
                          >
                            {positions.map((value) => (
                              <option key={value} value={String(value)}>
                                {formatMetres(value - (frame?.lo ?? 0) - balcony.width / 2, undefined, unit)}
                              </option>
                            ))}
                          </Select>
                        </div>
                        {misfit && <p className="text-muted-foreground">{t('extensions.notBuilt', { reason: misfitText(t, misfit) })}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
