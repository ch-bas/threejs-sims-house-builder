'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useEditorViewActions, useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { useT } from '../hooks/use-t';
import { requestZoneName } from '../lib/editor-notices';
import { floorKeepOut } from '../lib/floor-keep-out';
import { formatArea, formatMoney } from '../lib/format';
import { hasTooManyWalls, MAX_ROOM_WALLS } from '../lib/room-detect';
import { planFloorIndex } from '../lib/street';
import { isComposingKey } from '../lib/walk-input';
import { MAX_ZONES, defaultZoneName, hasFloorFinish, nextZoneColor, roomsToName, zoneFromRoom, zoneStats } from '../lib/zones';
import { Icon, InlineIcon } from '../plotcraft/icon';
import { holdBack } from './room-transfer-row';
import { FLOOR_PATTERN_NAMES } from './walls-panel';
import type { DetectedRoom } from '../lib/room-detect';
import type { FloorPattern, RoomZone } from '../lib/types';

export interface ZonesPanelProps {
  /**
   * Called when the draw mode is switched on: the drawer this sits in covers
   * the left third of the plan the user is about to draw on, so it folds
   * itself away (#323).
   */
  onDrawStart?(): void;
}

const STOREY_FINISH = 'storey';
const ZONE_FLOOR_PATTERNS: readonly FloorPattern[] = ['solid', 'wood', 'tile', 'carpet', 'concrete'];

/** A room's own floor (#720): a pattern and a colour, or the storey's. */
function ZoneFinish({ zone }: { zone: RoomZone }): JSX.Element {
  const t = useT();
  const { activeFloor, actions } = useRoomEditor();
  const custom = hasFloorFinish(zone);
  return (
    <div className="flex w-full items-center gap-2">
      <Select
        value={zone.floorPattern ?? STOREY_FINISH}
        onValueChange={(value) => actions.updateZone(zone.id, { floorPattern: value === STOREY_FINISH ? null : (value as FloorPattern) })}
        className="h-9 min-w-0 flex-1 text-xs"
        aria-label={t('tail.zoneFloorPattern', { zone: zone.name })}
      >
        <option value={STOREY_FINISH}>{t('tail.storeyFloor')}</option>
        {ZONE_FLOOR_PATTERNS.map((pattern) => (
          <option key={pattern} value={pattern}>
            {t(FLOOR_PATTERN_NAMES[pattern])}
          </option>
        ))}
      </Select>
      <Input
        type="color"
        data-swatch=""
        aria-label={t('tail.zoneFloorColour', { zone: zone.name })}
        value={zone.floorColor ?? activeFloor.floorColor}
        onChange={(event) => actions.updateZone(zone.id, { floorColor: event.target.value })}
        className="h-9 w-8 shrink-0 p-0.5"
      />
      {custom && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => actions.updateZone(zone.id, { floorPattern: null, floorColor: null })}
        >
          {t('tail.reset')}
        </Button>
      )}
    </div>
  );
}

/**
 * Room zones of the active floor (#155): the list with rename / recolour /
 * delete, and the toggle for the 2D draw mode that creates them. Drawing
 * only works on the plan, so switching the mode on also switches to 2D and
 * parks the 3D floor-click modes it would otherwise sit beside.
 */
export function ZonesPanel({ onDrawStart }: ZonesPanelProps = {}): JSX.Element {
  const t = useT();
  const { layout, activeFloor, actions } = useRoomEditor();
  const view = useViewSettings('drawZoneMode');
  const unit = useLengthUnit();
  const { setView } = useEditorViewActions();
  const zones = activeFloor.zones ?? [];
  const floorIndex = planFloorIndex(layout.floors, activeFloor);
  const keepOut = useMemo(() => floorKeepOut(layout, floorIndex), [layout, floorIndex]);
  const drawing = view.drawZoneMode;
  const exploring = useExploring();
  const rooms = useMemo(() => roomsToName(layout, floorIndex), [layout, floorIndex]);

  /** One click: the room becomes a zone, and the chip asks for its name (#374). */
  const nameRoom = (room: DetectedRoom) => {
    requestZoneName(actions.addZone(zoneFromRoom(room, defaultZoneName(zones), nextZoneColor(zones))));
  };

  const toggleDrawing = () => {
    if (drawing) {
      setView((v) => ({ ...v, drawZoneMode: false }));
      return;
    }
    setView((v) => ({ ...v, drawZoneMode: true, view2D: true, drawWallMode: false, measurementMode: false }));
    onDrawStart?.();
  };

  // Inline rename, like the floor list's (#374): Enter or leaving the field
  // keeps the name, Escape drops it, and a blank name keeps the old one.
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  // The blur that follows Enter or Escape (the field unmounts) must not
  // commit a second time, or commit a cancelled draft.
  const openRenameRef = useRef<string | null>(null);
  // Keyboard rename closes into the zone's rename button (#1307). Blur only
  // commits and leaves focus where the pointer went.
  const renameButtons = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocusTo = useRef<string | null>(null);
  useEffect(() => {
    if (renamingId !== null) return;
    const id = restoreFocusTo.current;
    if (!id) return;
    restoreFocusTo.current = null;
    renameButtons.current.get(id)?.focus();
  }, [renamingId]);
  const startRename = (zone: RoomZone) => {
    openRenameRef.current = zone.id;
    setRenamingId(zone.id);
    setDraft(zone.name);
  };
  const endRename = (zone: RoomZone, commit: boolean, restoreFocus = false) => {
    if (openRenameRef.current !== zone.id) return;
    openRenameRef.current = null;
    const trimmed = draft.trim();
    if (commit && trimmed && trimmed !== zone.name) actions.updateZone(zone.id, { name: trimmed });
    if (restoreFocus) restoreFocusTo.current = zone.id;
    setRenamingId(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base"><InlineIcon name="tag" />{t('tail.zonesTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Button
          variant={drawing ? 'default' : 'outline'}
          size="sm"
          className="w-full text-xs"
          aria-pressed={drawing}
          disabled={!drawing && zones.length >= MAX_ZONES}
          onClick={toggleDrawing}
        >
          <InlineIcon name="build" />
          {drawing ? t('tail.drawingZones') : t('tail.drawZone')}
        </Button>
        <p className="text-xs text-muted-foreground">
          {drawing ? t('tail.drawingHint') : t('tail.nameRoomsHint')}
        </p>

        {hasTooManyWalls(activeFloor) && (
          <p className="border-t pt-2 text-xs text-muted-foreground">{t('tail.tooManyWalls', { count: MAX_ROOM_WALLS })}</p>
        )}

        {rooms.length > 0 && (
          <ul className="space-y-1 border-t pt-2" aria-label={t('tail.roomsWithoutName')}>
            {rooms.map((room) => (
              <li key={`${room.anchor.x}:${room.anchor.z}`} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{t('tail.closedRoom', { area: formatArea(room.area, unit) })}</span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={exploring || zones.length >= MAX_ZONES}
                  title={exploring ? notWhileExploring() : undefined}
                  onClick={() => nameRoom(room)}
                >
                  {t('tail.nameThisRoom')}
                </Button>
              </li>
            ))}
          </ul>
        )}

        {zones.length > 0 && (
          <ul className="space-y-1 border-t pt-2" aria-label={t('tail.zonesOnFloor')}>
            {zones.map((zone) => {
              const stats = zoneStats(zone, activeFloor.items, keepOut);
              return (
                <li key={zone.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <Input
                    type="color"
                    data-swatch=""
                    aria-label={t('tail.zoneColour', { zone: zone.name })}
                    value={zone.color}
                    onChange={(event) => actions.updateZone(zone.id, { color: event.target.value })}
                    className="h-7 w-8 shrink-0 p-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    {renamingId === zone.id ? (
                      <Input
                        autoFocus
                        aria-label={t('tail.renameZone', { zone: zone.name })}
                        value={draft}
                        maxLength={60}
                        onChange={(event) => setDraft(event.target.value)}
                        onFocus={(event) => event.target.select()}
                        onKeyDown={(event) => {
                          if (isComposingKey(event)) return;
                          if (event.key === 'Enter') {
                            // Prevented: focus moves to the rename button, and
                            // the same key press would click it and reopen
                            // the field.
                            event.preventDefault();
                            // A repeat is still the press that opened the field.
                            if (event.repeat) return;
                            endRename(zone, true, true);
                          } else if (event.key === 'Escape') {
                            // Cancel the rename without also closing the drawer (#152).
                            event.preventDefault();
                            event.stopPropagation();
                            endRename(zone, false, true);
                          }
                        }}
                        onBlur={() => endRename(zone, true)}
                        className="h-6 text-xs"
                      />
                    ) : (
                      <button
                        ref={(node) => {
                          if (node) renameButtons.current.set(zone.id, node);
                          else renameButtons.current.delete(zone.id);
                        }}
                        type="button"
                        className="block h-6 max-w-full truncate text-left font-medium leading-6 hover:underline"
                        title={t('tail.rename')}
                        // Focus comes back here while Enter may still be held (#1345).
                        onKeyDown={holdBack}
                        onClick={() => startRename(zone)}
                      >
                        {zone.name}
                      </button>
                    )}
                    <span className="block text-muted-foreground">
                      {t(zone.outline ? 'tail.zoneStatsFollows' : 'tail.zoneStats', {
                        count: stats.itemCount,
                        cost: formatMoney(stats.cost),
                        area: formatArea(stats.area, unit),
                      })}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    aria-label={t('tail.deleteZone', { zone: zone.name })}
                    onClick={() => actions.removeZone(zone.id)}
                  >
                    <Icon name="close" size={12} />
                  </Button>
                  <ZoneFinish zone={zone} />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
