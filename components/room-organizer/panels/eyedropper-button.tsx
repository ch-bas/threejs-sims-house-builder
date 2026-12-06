'use client';

import { useEffect, useRef } from 'react';
import { armEyedropper, disarmEyedropper, useEyedropperAvailable, useEyedropperOwner } from '../hooks/eyedropper';
import { useEvent } from '../hooks/use-event';
import { useT } from '../hooks/use-t';
import { Icon } from '../plotcraft/icon';

export interface EyedropperButtonProps {
  /** The colour taken from the house. */
  onTake(colour: string): void;
}

/**
 * The colour popover's pipette (#1116): pressed, the next press on the house
 * (3D or plan) takes that wall's, floor's or piece's colour; pressed again,
 * or Escape, puts it down. It lets go when the popover goes away, and isn't
 * offered while no colour can be taken (EXPLORE, photo mode, the walk).
 */
export function EyedropperButton({ onTake }: EyedropperButtonProps): JSX.Element | null {
  const t = useT();
  const available = useEyedropperAvailable();
  const owner = useEyedropperOwner();
  const tokenRef = useRef<number | null>(null);
  const take = useEvent(onTake);
  const active = owner !== null && owner === tokenRef.current;
  useEffect(
    () => () => {
      if (tokenRef.current !== null) disarmEyedropper(tokenRef.current);
    },
    []
  );
  if (!available) return null;
  const label = active ? t('catalogueThree.stopPicking') : t('catalogueThree.pickColour');
  const toggle = () => {
    if (active) {
      disarmEyedropper(tokenRef.current ?? undefined);
      return;
    }
    tokenRef.current = armEyedropper((colour) => take(colour));
  };
  return (
    <button
      type="button"
      data-eyedropper-button=""
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={toggle}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 26,
        height: 26,
        flexShrink: 0,
        borderRadius: 6,
        border: '1px solid var(--pc-glass-stroke)',
        background: active ? 'var(--pc-cyan-glow)' : 'transparent',
        color: active ? 'var(--pc-ink)' : 'var(--pc-paper)',
        cursor: 'pointer',
        padding: 0,
      }}
    >
      <Icon name="pipette" size={16} />
    </button>
  );
}
