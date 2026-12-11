'use client';

import { useMemo, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { useT } from '../hooks/use-t';
import { formatArea, formatNumber, formatSize } from '../lib/format';
import { houseSummary, type SummaryItemGroup, type SummaryRoom } from '../lib/house-summary';
import { floorLabel, shownHouseName } from '../lib/i18n/names';
import { Icon } from '../plotcraft/icon';

/**
 * The house as structured text (#1182), for screen readers in place of the
 * canvas: a heading per storey and per room, the counts as definition lists,
 * the furniture as lists. A modal: focus moves in and stays, Escape, back or
 * the close button shut it, and no key reaches the editor behind it. Loaded
 * on demand by house-summary.tsx.
 */
export function HouseSummaryDialog({ onClose }: { onClose(): void }): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const { layout } = useRoomEditor();
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPressRef = useRef(false);
  const summary = useMemo(() => houseSummary(layout), [layout]);
  const houseName = layout.name ? shownHouseName(layout.name, layout.commission, layout.challenge, layout.cozy) : t('houseSummary.untitled');

  // Focus on the dialog itself, so its title is read first; the menu that
  // opened it has closed, so focus goes home after.
  useDialogFocus(true, dialogRef, { onEscape: onClose, trap: true, takeFocus: true, returnHome: true });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Escape and Tab belong to useDialogFocus; nothing else reaches the editor.
    if (event.key === 'Escape' || event.key === 'Tab') return;
    event.stopPropagation();
  };

  const count = (value: number) => formatNumber(value);
  const items = (groups: readonly SummaryItemGroup[]) => (
    <ul style={LIST}>
      {groups.map((group) => (
        <li key={group.label}>{group.count > 1 ? t('houseSummary.itemCount', { item: group.label, count: count(group.count) }) : group.label}</li>
      ))}
    </ul>
  );
  const roomName = (room: SummaryRoom) => room.name ?? t('houseSummary.roomNumber', { number: count(room.number) });
  const roomSize = (room: SummaryRoom) =>
    room.size
      ? t('houseSummary.sizeAndArea', { size: formatSize(room.size.width, room.size.depth, undefined, unit), area: formatArea(room.area, unit) })
      : formatArea(room.area, unit);

  return (
    <div
      onPointerDown={(event) => {
        backdropPressRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // Only a whole click on the backdrop, not the end of a press begun inside.
        const fromBackdrop = backdropPressRef.current && event.target === event.currentTarget;
        backdropPressRef.current = false;
        if (fromBackdrop) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 30, 40, 0.45)',
        display: 'grid',
        placeItems: 'center',
        // Above the drawer (40) and the welcome modal (60), under a confirm (70).
        zIndex: 65,
        padding: 16,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pc-house-summary-title"
        aria-describedby="pc-house-summary-intro"
        tabIndex={-1}
        className="pc-glass pc-glass--dark"
        onKeyDown={onKeyDown}
        style={{
          width: 'min(560px, 100%)',
          maxHeight: 'calc(100dvh - 32px)',
          overflowY: 'auto',
          padding: '16px 20px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          outline: 'none',
          color: 'var(--pc-paper)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 id="pc-house-summary-title" style={{ margin: 0, fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 16 }}>
            {t('houseSummary.title')}
          </h2>
          <button type="button" className="pc-tile" aria-label={t('common.close')} onClick={onClose} style={CLOSE}>
            <Icon name="close" size={16} />
          </button>
        </div>
        <p id="pc-house-summary-intro" className="pc-body" style={{ ...TEXT, margin: 0 }}>
          {t('houseSummary.intro', { house: houseName })}
        </p>

        <section aria-labelledby="pc-house-summary-overview">
          <h3 id="pc-house-summary-overview" style={H3}>
            {t('houseSummary.overview')}
          </h3>
          <dl style={FACTS}>
            <Fact
              label={t('houseSummary.footprint')}
              value={
                summary.lShaped
                  ? t('houseSummary.footprintL', { area: formatArea(summary.area, unit), size: formatSize(summary.width, summary.depth, undefined, unit) })
                  : formatSize(summary.width, summary.depth, undefined, unit)
              }
            />
            <Fact label={t('houseSummary.storeys')} value={count(summary.storeys.length)} />
            <Fact label={t('houseSummary.rooms')} value={count(summary.rooms)} />
            <Fact label={t('houseSummary.doors')} value={count(summary.doors)} />
            <Fact label={t('houseSummary.windows')} value={count(summary.windows)} />
            <Fact label={t('houseSummary.furniture')} value={count(summary.items)} />
          </dl>
        </section>

        {summary.storeys.map((storey, storeyIndex) => {
          const headingId = `pc-house-summary-storey-${storeyIndex}`;
          const empty = storey.rooms.length === 0 && storey.items === 0 && storey.doors === 0 && storey.windows === 0;
          return (
            <section key={storeyIndex} aria-labelledby={headingId} style={{ borderTop: '1px solid var(--pc-glass-stroke)', paddingTop: 10 }}>
              <h3 id={headingId} style={H3}>
                {floorLabel(storey.floor)}
              </h3>
              {empty && <p style={TEXT}>{t('houseSummary.emptyStorey')}</p>}
              {storey.rooms.length === 0 && !empty && <p style={TEXT}>{t('houseSummary.noRooms')}</p>}
              {storey.rooms.map((room) => {
                const roomId = `${headingId}-room-${room.number}`;
                return (
                  <section key={room.number} aria-labelledby={roomId} style={{ marginTop: 8 }}>
                    <h4 id={roomId} style={H4}>
                      {roomName(room)}
                    </h4>
                    <dl style={FACTS}>
                      <Fact label={t('houseSummary.size')} value={roomSize(room)} />
                      <Fact label={t('houseSummary.doors')} value={count(room.doors)} />
                      <Fact label={t('houseSummary.windows')} value={count(room.windows)} />
                    </dl>
                    {room.items.length > 0 ? items(room.items) : <p style={TEXT}>{t('houseSummary.noFurniture')}</p>}
                  </section>
                );
              })}
              {storey.elsewhere.length > 0 && (
                <section aria-labelledby={`${headingId}-elsewhere`} style={{ marginTop: 8 }}>
                  <h4 id={`${headingId}-elsewhere`} style={H4}>
                    {t('houseSummary.elsewhere')}
                  </h4>
                  {items(storey.elsewhere)}
                </section>
              )}
              {storey.outside.length > 0 && (
                <section aria-labelledby={`${headingId}-outside`} style={{ marginTop: 8 }}>
                  <h4 id={`${headingId}-outside`} style={H4}>
                    {t('houseSummary.outside')}
                  </h4>
                  {items(storey.outside)}
                </section>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <dt style={{ color: 'var(--pc-paper-soft)' }}>{label}</dt>
      <dd style={{ margin: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{value}</dd>
    </div>
  );
}

const TEXT: CSSProperties = { margin: '4px 0', fontSize: 12, lineHeight: 1.4, color: 'var(--pc-paper-soft)' };

const H3: CSSProperties = { margin: '0 0 6px', fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 13, color: 'var(--pc-cyan-glow)' };

const H4: CSSProperties = { margin: '0 0 2px', fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 12 };

const FACTS: CSSProperties = { margin: '2px 0', display: 'flex', flexWrap: 'wrap', columnGap: 14, rowGap: 2, fontSize: 12 };

const LIST: CSSProperties = { margin: '4px 0 0', paddingLeft: 18, listStyle: 'disc', fontSize: 12, lineHeight: 1.45 };

const CLOSE: CSSProperties = {
  width: 36,
  height: 36,
  display: 'grid',
  placeItems: 'center',
  borderRadius: 12,
  cursor: 'pointer',
  flexShrink: 0,
};
