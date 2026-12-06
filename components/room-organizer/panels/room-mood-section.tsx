'use client';

import { useMemo } from 'react';
import { useRoomEditor } from '../contexts';
import { useRoomMoodModule } from '../hooks/room-mood-module';
import { useT } from '../hooks/use-t';
import { floorLabel } from '../lib/i18n/names';

/**
 * Statistics' cosiness rows (#1125): each zone's reading with its reasons.
 * From the held editor, like the room scores above it, so a closed drawer
 * holding this tab pays nothing on an edit; no collisions are read at all.
 * Shown in a cosy prompt too: a feel, not a grade.
 */
export function RoomMoodSection(): JSX.Element | null {
  const t = useT();
  const { layout } = useRoomEditor();
  const moodModule = useRoomMoodModule(true);
  // The readings are kept per storey; the words are written at render, in the language shown.
  const readings = useMemo(() => (moodModule ? moodModule.houseRoomMoods(layout) : []), [moodModule, layout]);
  if (!moodModule || readings.length === 0) return null;
  const several = layout.floors.length > 1;
  const rows = readings.map(({ floorIndex, zone, mood }) => {
    const floor = layout.floors[floorIndex];
    return {
      key: `${floor?.id ?? floorIndex}:${zone.id}`,
      label: several && floor ? `${zone.name} · ${floorLabel(floor)}` : zone.name,
      badge: moodModule.roomMoodBadge(mood),
      spoken: moodModule.roomMoodSpoken(mood),
      reasons: moodModule.moodReasonsText(mood),
    };
  });
  return (
    <div className="pt-2 border-t space-y-1" role="group" aria-label={t('mood.title')}>
      <p className="text-muted-foreground">{t('mood.title')}</p>
      <p className="text-muted-foreground">{t('mood.help')}</p>
      {rows.map((row) => (
        <div key={row.key}>
          <div className="flex justify-between items-baseline gap-2">
            <span className="truncate text-muted-foreground">{row.label}</span>
            <span className="shrink-0" role="img" aria-label={row.spoken}>
              {row.badge}
            </span>
          </div>
          <p className="text-muted-foreground">{row.reasons}</p>
        </div>
      ))}
    </div>
  );
}
