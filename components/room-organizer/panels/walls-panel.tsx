'use client';

import { useId } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useRoomEditor } from '../contexts';
import { type MessageId, useT } from '../hooks/use-t';
import { outsideColor } from '../lib/facade';
import { InlineIcon } from '../plotcraft/icon';
import type { FloorPattern, WallId, WallPattern } from '../lib/types';

const WALL_LABELS: Record<WallId, MessageId> = {
  north: 'tail.wallNorth',
  south: 'tail.wallSouth',
  east: 'tail.wallEast',
  west: 'tail.wallWest',
};

/** The floor patterns' shown names (the zones panel's room floors use them too). */
export const FLOOR_PATTERN_NAMES: Record<FloorPattern, MessageId> = {
  solid: 'tail.floorSolid',
  wood: 'tail.floorWood',
  tile: 'tail.floorTile',
  carpet: 'tail.floorCarpet',
  concrete: 'tail.floorConcrete',
};

const WALL_PATTERN_NAMES: Record<WallPattern, MessageId> = {
  solid: 'tail.wallSolid',
  brick: 'tail.wallBrick',
  wallpaper: 'tail.wallWallpaper',
  panel: 'tail.wallPanel',
  plaster: 'tail.wallPlaster',
  siding: 'tail.wallSiding',
  tile: 'tail.wallTile',
};

const FLOOR_PATTERNS: ReadonlyArray<FloorPattern> = ['solid', 'wood', 'tile', 'carpet', 'concrete'];
const WALL_PATTERNS: ReadonlyArray<WallPattern> = ['solid', 'brick', 'wallpaper', 'panel', 'plaster', 'siding', 'tile'];

export function WallsPanel(): JSX.Element {
  const t = useT();
  const { activeFloor, actions } = useRoomEditor();
  const id = useId();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="palette" />{t('tail.wallsTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <Label htmlFor={`${id}-floor`} className="text-xs">{t('tail.floorPatternLabel')}</Label>
          <Select
            id={`${id}-floor`}
            value={activeFloor.floorPattern ?? 'solid'}
            onValueChange={(value) => actions.setFloorPattern(value as FloorPattern)}
            className="text-xs"
            aria-label={t('tail.floorPatternAria')}
          >
            {FLOOR_PATTERNS.map((pattern) => (
              <option key={pattern} value={pattern}>
                {t(FLOOR_PATTERN_NAMES[pattern])}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={`${id}-wall`} className="text-xs">{t('tail.wallPatternLabel')}</Label>
          <Select
            id={`${id}-wall`}
            value={activeFloor.wallPattern ?? 'solid'}
            onValueChange={(value) => actions.setWallPattern(value as WallPattern)}
            className="text-xs"
            aria-label={t('tail.wallPatternAria')}
          >
            {WALL_PATTERNS.map((pattern) => (
              <option key={pattern} value={pattern}>
                {t(WALL_PATTERN_NAMES[pattern])}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t">
          {(Object.keys(WALL_LABELS) as WallId[]).map((wall) => (
            <div key={wall}>
              <Label htmlFor={`${id}-${wall}`} className="text-xs">{t(WALL_LABELS[wall])}</Label>
              <Input
                id={`${id}-${wall}`}
                type="color"
                value={activeFloor.wallColors?.[wall] ?? outsideColor({}, wall)}
                onChange={(event) => actions.setWallColor(wall, event.target.value)}
                className="h-8 w-full"
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
