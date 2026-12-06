'use client';

import { useEffect, useRef } from 'react';
import { useEditorViewActions, useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { setDeliveryCheck, useDeliveryCheck } from '../hooks/delivery-store';
import { loadOptionalChunk } from '../hooks/lazy-part';
import { useRefusal } from '../hooks/use-refusal';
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
 * edits it, so it works in EXPLORE too. The answer belongs to the house
 * (`hooks/delivery-store`): it stays drawn when the card closes or the
 * storey changes, and any edit drops it. The check itself loads on the
 * first press, so the card adds nothing to the first load.
 */
export function DeliveryCheck({ item }: { item: FurnitureItem }): JSX.Element | null {
  const { layout, activeFloorIndex, actions } = useRoomEditor();
  const { view2D } = useViewSettings('view2D');
  const { toggle } = useEditorViewActions();
  const unit = useLengthUnit();
  const t = useT();
  const refuse = useRefusal();
  const check = useDeliveryCheck();
  const shown = check && check.itemId === item.id && check.layout === layout ? check : null;
  // What a press reads once the check has loaded: the house and the view as they are then.
  const latest = useRef({ layout, view2D, itemId: item.id });
  latest.current = { layout, view2D, itemId: item.id };
  // The press waiting for the check to load: a newer press, another item or a closed card drops it.
  const pending = useRef<object | null>(null);
  useEffect(
    () => () => {
      pending.current = null;
    },
    []
  );

  if (!deliveryCandidate(item, layout)) return null;

  const run = (): void => {
    const press = {};
    pending.current = press;
    const itemId = item.id;
    loadOptionalChunk(() => import('../lib/delivery-route'))
      .then(({ checkDelivery }) => {
        const now = latest.current;
        if (pending.current !== press || now.itemId !== itemId) return;
        pending.current = null;
        setDeliveryCheck({ itemId, layout: now.layout, result: checkDelivery(now.layout, itemId) });
        // The route is drawn on the plan.
        if (!now.view2D) toggle('view2D');
      })
      .catch(() => {
        if (pending.current !== press) return;
        pending.current = null;
        refuse(t('delivery.loadFailed'));
      });
  };

  const showFloor = (index: number): void => {
    actions.setActiveFloorIndex(index);
    if (!latest.current.view2D) toggle('view2D');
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
      {shown && <DeliveryNote result={shown.result} item={item} layout={layout} activeFloorIndex={activeFloorIndex} unit={unit} onShowFloor={showFloor} />}
    </div>
  );
}

function DeliveryNote({
  result,
  item,
  layout,
  activeFloorIndex,
  unit,
  onShowFloor,
}: {
  result: DeliveryResult;
  item: FurnitureItem;
  layout: RoomLayout;
  activeFloorIndex: number;
  unit: LengthUnit;
  onShowFloor: (index: number) => void;
}): JSX.Element | null {
  const t = useT();
  if (result.status === 'not-applicable') return null;
  const name = itemLabel(item);
  const length = (value: number | undefined): string => formatMetres(value ?? 0, 2, unit);
  let text: string;
  let where: string | null = null;
  // The storey to look at when the part that matters isn't on this one.
  let elsewhere: number | null = null;
  const pinched = result.status !== 'fits';
  if (result.status === 'no-door') {
    text = t('delivery.noDoor', { item: name });
  } else if (result.status === 'fits') {
    text = result.tight.length > 0 ? t('delivery.fitsTight', { count: result.tight.length }) : t('delivery.fits');
    const tight = result.tight.find((spot) => spot.floorIndex !== activeFloorIndex);
    if (tight) elsewhere = tight.floorIndex;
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
    if (floor && pinch.floorIndex !== activeFloorIndex) {
      if (pinch.kind !== 'nowhere') where = t('delivery.markedOn', { floor: floorLabel(floor) });
      elsewhere = pinch.floorIndex;
    }
  }
  const elsewhereFloor = elsewhere !== null ? layout.floors[elsewhere] : undefined;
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
      {elsewhere !== null && elsewhereFloor && (
        <button
          type="button"
          className="pc-tile"
          onClick={() => onShowFloor(elsewhere)}
          style={{ alignSelf: 'flex-start', height: 26, padding: '0 10px', borderRadius: 8, fontSize: 11, fontWeight: 600 }}
        >
          {t('delivery.showOn', { floor: floorLabel(elsewhereFloor) })}
        </button>
      )}
      <span style={{ opacity: 0.8 }}>{t('delivery.caveat')}</span>
    </div>
  );
}
