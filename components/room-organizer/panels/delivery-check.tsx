'use client';

import { useEffect, useRef } from 'react';
import { useEditorViewActions, useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { setDeliveryCheck, getDeliveryCheck, useDeliveryCheck } from '../hooks/delivery-store';
import { useT } from '../hooks/use-t';
import { deliveryCandidate } from '../lib/delivery-candidate';
import { formatMetres, type LengthUnit } from '../lib/format';
import { floorLabel, itemLabel } from '../lib/i18n/names';
import type { DeliveryReason, DeliveryResult } from '../lib/delivery-route';
import type { MessageId } from '../lib/i18n';
import type { FurnitureItem, RoomLayout } from '../lib/types';

/** The sentence for each pinch reason (#1109). */
const REASON_MESSAGES: Readonly<Record<DeliveryReason, MessageId>> = {
  'door-width': 'delivery.doorWidth',
  'door-height': 'delivery.doorHeight',
  'door-turn': 'delivery.doorTurn',
  passage: 'delivery.passage',
  'stair-width': 'delivery.stairWidth',
  'stair-headroom': 'delivery.stairHeadroom',
  'stair-turn': 'delivery.stairTurn',
  'no-stairs': 'delivery.noStairs',
  'no-way': 'delivery.noWay',
};

/**
 * "Check delivery" on a large item's card (#1109): traces the way in from
 * the front door (`lib/delivery-route`), shows it on the plan, and says
 * "likely fits" or names the first pinch point. Reads the house, never
 * edits it, so it works in EXPLORE too. Any edit makes the answer stale:
 * it is dropped, as it is when the card closes. The check itself loads on
 * the first press, so the card adds nothing to the first load.
 */
export function DeliveryCheck({ item }: { item: FurnitureItem }): JSX.Element | null {
  const { layout, activeFloorIndex } = useRoomEditor();
  const { view2D } = useViewSettings('view2D');
  const { toggle } = useEditorViewActions();
  const unit = useLengthUnit();
  const t = useT();
  const check = useDeliveryCheck();
  const shown = check && check.itemId === item.id && check.layout === layout ? check : null;
  // What a press reads once the check has loaded: the house and the view as they are then.
  const latest = useRef({ layout, view2D });
  latest.current = { layout, view2D };
  // Whether the card is still open when the check has loaded.
  const open = useRef(false);

  // Stale: another item, or the house changed under it.
  useEffect(() => {
    if (check && (check.itemId !== item.id || check.layout !== layout)) setDeliveryCheck(null);
  }, [check, item.id, layout]);
  // The card closed: the route goes with it.
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      if (getDeliveryCheck()?.itemId === item.id) setDeliveryCheck(null);
    };
  }, [item.id]);

  if (!deliveryCandidate(item)) return null;

  const run = (): void => {
    void import('../lib/delivery-route').then(({ checkDelivery }) => {
      const now = latest.current;
      if (!open.current) return;
      setDeliveryCheck({ itemId: item.id, layout: now.layout, result: checkDelivery(now.layout, item.id) });
      // The route is drawn on the plan.
      if (!now.view2D) toggle('view2D');
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button
        type="button"
        className="pc-tile"
        onClick={run}
        title={t('delivery.checkHint')}
        style={{ width: '100%', height: 32, borderRadius: 10, fontSize: 12, fontWeight: 600 }}
      >
        {t('delivery.check')}
      </button>
      {shown && <DeliveryNote result={shown.result} item={item} layout={layout} activeFloorIndex={activeFloorIndex} unit={unit} />}
    </div>
  );
}

function DeliveryNote({
  result,
  item,
  layout,
  activeFloorIndex,
  unit,
}: {
  result: DeliveryResult;
  item: FurnitureItem;
  layout: RoomLayout;
  activeFloorIndex: number;
  unit: LengthUnit;
}): JSX.Element | null {
  const t = useT();
  if (result.status === 'not-applicable') return null;
  const name = itemLabel(item);
  const length = (value: number | undefined): string => formatMetres(value ?? 0, 2, unit);
  let text: string;
  let where: string | null = null;
  const pinched = result.status !== 'fits';
  if (result.status === 'no-door') {
    text = t('delivery.noDoor', { item: name });
  } else if (result.status === 'fits') {
    text = result.tight.length > 0 ? t('delivery.fitsTight', { count: result.tight.length }) : t('delivery.fits');
  } else {
    const { pinch } = result;
    const floor = layout.floors[pinch.floorIndex];
    // No stairs: the storey the item stands on is the one they don't reach.
    const target = pinch.reason === 'no-stairs' ? layout.floors.find((candidate) => candidate.items.some((other) => other.id === item.id)) : floor;
    text = t(REASON_MESSAGES[pinch.reason], {
      item: name,
      have: length(pinch.have),
      need: length(pinch.need),
      floor: target ? floorLabel(target) : '',
    });
    if (floor && pinch.floorIndex !== activeFloorIndex && pinch.kind !== 'nowhere') where = t('delivery.markedOn', { floor: floorLabel(floor) });
  }
  return (
    <div
      role="status"
      style={{
        padding: '6px 8px',
        borderRadius: 8,
        fontSize: 11,
        lineHeight: 1.4,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        ...(pinched ? { color: 'var(--pc-demolish-ink)', background: 'rgba(120, 24, 18, 0.85)' } : { background: 'rgba(255, 255, 255, 0.08)' }),
      }}
    >
      <span>{text}</span>
      {where && <span>{where}</span>}
      <span style={{ opacity: 0.8 }}>{t('delivery.caveat')}</span>
    </div>
  );
}
