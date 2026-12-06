'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useEditorViewActions, useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { useRoomMoodModule } from '../hooks/room-mood-module';
import { useMediaQuery } from '../hooks/use-media-query';
import { useT } from '../hooks/use-t';
import { roomOnClipboard, subscribeClipboard } from '../lib/clipboard';
import { subscribeZoneNameRequests } from '../lib/editor-notices';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { activeStoreyRoomScores, moreStarsHint, roomScoreLine } from '../lib/room-score';
import { Icon } from '../plotcraft/icon';
import { ChipButton, ChipNameField } from './chip-controls';
import { RoomTransferRow } from './room-transfer-row';

/**
 * The zone tool's top-centre chip. While the draw mode is on it says so and
 * how to leave it (#439): the drawer that switched it on folds away, so the
 * plan was the only thing on screen and it showed nothing. Once a zone is
 * drawn it names it (#374): the plan adds the zone under its default name
 * and asks here, so drawing never stops on a blocking prompt: Enter renames
 * it, Escape keeps the default. The name field goes away by itself when the
 * zone does (undo, floor switch). With a zone selected, it says what room
 * the furniture makes of it and what it lacks for more stars (#905).
 */
export function ZoneNameChip({
  selectedZoneId,
  onZoneSelect,
}: {
  selectedZoneId: string | null;
  /** The room row (#925) selects the zone a copy brings. */
  onZoneSelect(id: string | null): void;
}): JSX.Element | null {
  const t = useT();
  const { layout, activeFloor, activeFloorIndex, actions, collidingIds } = useRoomEditor();
  const view = useViewSettings('drawZoneMode', 'view2D');
  const { setView } = useEditorViewActions();
  // A finger taps and there is no Escape key on a phone.
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const [zoneId, setZoneId] = useState<string | null>(null);

  useEffect(() => subscribeZoneNameRequests(setZoneId), []);

  const unit = useLengthUnit();
  // A cosy prompt (#1124) is relaxed: no stars.
  const showScore = view.drawZoneMode && view.view2D && selectedZoneId !== null && !layout.cozy;
  const score = useMemo(
    () => (showScore ? activeStoreyRoomScores(layout, { floorIndex: activeFloorIndex, ids: collidingIds }).get(selectedZoneId) : undefined),
    [showScore, layout, activeFloorIndex, collidingIds, selectedZoneId]
  );
  const scoreLine = score ? roomScoreLine(score) : null;
  const hint = score && scoreLine ? moreStarsHint(score.missing, unit, score.space) : null;
  // The selected room's cosiness and why (#1125); in a cosy prompt too.
  const moodModule = useRoomMoodModule(view.drawZoneMode && view.view2D && selectedZoneId !== null);
  const mood = moodModule && selectedZoneId !== null ? moodModule.storeyRoomMoods(layout, activeFloorIndex).get(selectedZoneId) : undefined;
  const moodLine = mood && moodModule ? moodModule.roomMoodLine(mood) : null;
  // The room row (#925) is a line of its own, like the score's.
  const copiedRoom = useSyncExternalStore(subscribeClipboard, roomOnClipboard, noRoom);
  const roomRow = selectedZoneId !== null || copiedRoom !== null;

  const zone = zoneId ? activeFloor.zones?.find((entry) => entry.id === zoneId) : undefined;
  if (!zoneId || !zone) {
    if (!view.drawZoneMode || !view.view2D) return null;
    return (
      <div className={scoreLine || moodLine || roomRow ? 'pc-top-chip pc-top-chip--rows' : 'pc-top-chip'} style={CHIP_SLOT} role="status">
        <div className="pc-glass pc-glass--dark" style={{ ...CHIP_BODY, color: 'var(--pc-sky)', ...(scoreLine || moodLine || roomRow ? { borderRadius: 16, justifyContent: 'center' } : {}) }}>
          <Icon name="tag" size={14} />
          {touch ? t('tail.zoneDrawTouch') : t('tail.zoneDrawHint')}
          <ChipButton title={t('tail.stopDrawingZones')} onClick={() => setView((v) => ({ ...v, drawZoneMode: false }))}>
            {t('tail.done')}
          </ChipButton>
          {scoreLine && (
            <span style={SCORE_LINE}>
              {scoreLine}
              {hint ? ` · ${hint}` : ''}
            </span>
          )}
          {moodLine && <span style={SCORE_LINE}>{moodLine}</span>}
          {/* Room transfer (#925) */}
          <RoomTransferRow selectedZoneId={selectedZoneId} onZoneSelect={onZoneSelect} />
        </div>
      </div>
    );
  }

  return (
    <div className="pc-top-chip" style={CHIP_SLOT}>
      <div className="pc-glass pc-glass--dark" style={{ ...CHIP_BODY, color: 'var(--pc-cyan-glow)' }}>
        <Icon name="tag" size={14} />
        {t('tail.nameThisZone')}
        <ChipNameField
          key={zone.id}
          label={t('tail.zoneName')}
          initialValue={zone.name}
          submitLabel={t('tail.save')}
          onSubmit={(name) => {
            if (name !== zone.name) actions.updateZone(zone.id, { name });
            setZoneId(null);
          }}
          onCancel={() => setZoneId(null)}
        />
      </div>
    </div>
  );
}

const noRoom = (): null => null;

const CHIP_SLOT: React.CSSProperties = {
  position: 'absolute',
  top: 104,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 31,
  maxWidth: 'calc(100vw - 32px)',
};

/** The selected room's type, stars and what it lacks, on a line of its own (#905). */
const SCORE_LINE: React.CSSProperties = {
  flexBasis: '100%',
  color: 'var(--pc-paper)',
  fontWeight: 500,
  textAlign: 'center',
};

const CHIP_BODY: React.CSSProperties = {
  padding: '6px 8px 6px 12px',
  display: 'inline-flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
  borderRadius: 999,
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 600,
  fontSize: 11,
};
