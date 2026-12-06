'use client';

import { useId } from 'react';
import { useRoomEditor } from '../contexts';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { useT } from '../hooks/use-t';
import { isSwitchableLamp } from '../lib/electrical';
import { formatNumber } from '../lib/format';
import { itemLabel } from '../lib/i18n/names';
import type { FurnitureItem } from '../lib/types';

/**
 * A light switch's lights (#1112), in its popover: every lamp on the storey
 * with a tick for the ones it controls. A tick is wiring, not geometry, so a
 * lock doesn't stop it; EXPLORE does (it never edits the house). Lamps that
 * share a name are numbered in storey order.
 */
export function SwitchLinks({ item }: { item: FurnitureItem }): JSX.Element {
  const t = useT();
  const { actions, activeFloor } = useRoomEditor();
  const exploring = useExploring();
  const notWhileExploring = useNotWhileExploring();
  const headingId = useId();
  const lamps = activeFloor.items.filter((candidate) => candidate.position && isSwitchableLamp(candidate.type));
  const linked = new Set(item.controlsLamps ?? []);
  const names = lamps.map((lamp) => itemLabel(lamp));
  const label = (index: number): string => {
    const name = names[index] ?? '';
    const same = names.filter((other) => other === name).length;
    if (same < 2) return name;
    const number = names.slice(0, index + 1).filter((other) => other === name).length;
    return t('electrical.lampNumbered', { name, number: formatNumber(number) });
  };
  const toggle = (id: string): void => {
    const next = linked.has(id) ? [...linked].filter((other) => other !== id) : [...linked, id];
    actions.setSwitchLinks(item.id, next);
  };
  return (
    <div role="group" aria-labelledby={headingId} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div id={headingId} className="pc-hud-header" style={{ fontSize: 10, opacity: 0.85 }}>
        {t('electrical.linksTitle')}
      </div>
      {lamps.length === 0 ? (
        <div className="pc-blurb" style={{ fontSize: 11 }}>
          {t('electrical.linksNone')}
        </div>
      ) : (
        <fieldset
          disabled={exploring}
          {...(exploring ? { title: notWhileExploring } : {})}
          style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 132, overflowY: 'auto', ...(exploring ? { opacity: 0.45 } : {}) }}
        >
          {lamps.map((lamp, index) => (
            <label key={lamp.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: exploring ? 'not-allowed' : 'pointer' }}>
              <input type="checkbox" checked={linked.has(lamp.id)} onChange={() => toggle(lamp.id)} />
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label(index)}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="pc-blurb" style={{ fontSize: 10, lineHeight: 1.3 }}>
        {t('electrical.linksHint')}
      </div>
    </div>
  );
}
