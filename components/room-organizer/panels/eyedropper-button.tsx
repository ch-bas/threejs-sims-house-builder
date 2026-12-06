'use client';

import { useEffect, useRef } from 'react';
import { armEyedropper, disarmEyedropper, useEyedropperOwner } from '../hooks/eyedropper';
import { useEvent } from '../hooks/use-event';
import { useT } from '../hooks/use-t';
import { Icon } from '../plotcraft/icon';

export interface EyedropperButtonProps {
  /** The colour taken from the house. */
  onTake(colour: string): void;
  variant: 'glass' | 'card';
}

/**
 * The colour picker's pipette (#1116): pressed, the next press on the house
 * (3D or plan) takes that wall's, floor's or piece's colour; pressed again,
 * or Escape, puts it down. It lets go when the picker goes away.
 */
export function EyedropperButton({ onTake, variant }: EyedropperButtonProps): JSX.Element {
  const t = useT();
  const owner = useEyedropperOwner();
  const tokenRef = useRef<number | null>(null);
  const take = useEvent(onTake);
  const active = owner !== null && owner === tokenRef.current;
  useEffect(() => () => {
    if (tokenRef.current !== null) disarmEyedropper(tokenRef.current);
  }, []);
  const label = active ? t('catalogueThree.stopPicking') : t('catalogueThree.pickColour');
  const toggle = () => {
    if (active) {
      disarmEyedropper(tokenRef.current ?? undefined);
      return;
    }
    tokenRef.current = armEyedropper((colour) => take(colour));
  };
  const glass = variant === 'glass';
  return (
    <button
      type="button"
      data-eyedropper-button=""
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={toggle}
      className={glass ? undefined : `flex h-8 w-8 items-center justify-center rounded border ${active ? 'ring-2 ring-primary' : ''}`}
      style={
        glass
          ? {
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
            }
          : undefined
      }
    >
      <Icon name="pipette" size={glass ? 16 : 18} />
    </button>
  );
}
