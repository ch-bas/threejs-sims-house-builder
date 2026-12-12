'use client';

import portraits from '../assets/person-portraits.webp';
import { onRovingKeyDown } from '../hooks/roving-keys';
import { useLayoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { personBodyLabel } from '../lib/i18n/names';
import { PERSON_BODY_NAMES, nextPersonBody, personBodyIndex, personBodyOf } from '../lib/person-look';
import type { CatalogItem, FurnitureItem, PersonBodyName } from '../lib/types';

/**
 * The eight bodies' portraits (#1201): one WebP strip, a square cell per
 * body in PERSON_BODIES order, rendered from the people files by
 * scripts/build-person-portraits.mjs and committed. A static import, so the
 * file is fetched only when a portrait first shows.
 */
const STRIP_SRC: string = typeof portraits === 'string' ? portraits : (portraits as { src: string }).src;

export interface PersonPortraitProps {
  body: PersonBodyName;
  /** CSS pixels, square. */
  size: number;
  className?: string;
}

/** One body's portrait, decorative: whatever shows it names the body. */
export function PersonPortrait({ body, size, className }: PersonPortraitProps): JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-person-portrait={body}
      {...(className ? { className } : {})}
      style={{
        display: 'block',
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: 6,
        backgroundImage: `url(${STRIP_SRC})`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${size * PERSON_BODY_NAMES.length}px ${size}px`,
        backgroundPosition: `${-size * personBodyIndex(body)}px 0`,
      }}
    />
  );
}

export interface PersonBodyPickerProps {
  item: Pick<FurnitureItem, 'id' | 'personBody'>;
  onPick(body: PersonBodyName): void;
  /** Off while exploring: the reason, as the hint. */
  disabled?: boolean;
  title?: string | undefined;
  /** The label's width in the popover's rows; the resize panel's card puts it above. */
  labelWidth?: number;
}

/**
 * Who a placed person is (#1201): the eight portraits as a radio group, in
 * the person's popover and resize panel. A person without a choice shows
 * the body its id gives as the checked one, and picking that one again
 * changes nothing (no undo step for a look that didn't change).
 */
export function PersonBodyPicker({ item, onPick, disabled = false, title, labelWidth }: PersonBodyPickerProps): JSX.Element {
  const t = useT();
  const current = personBodyOf(item);
  const pick = (body: PersonBodyName) => {
    if (!disabled && body !== current) onPick(body);
  };
  const label = (
    <span
      className="pc-row-label"
      style={{
        ...(labelWidth !== undefined ? { width: labelWidth, flexShrink: 0 } : {}),
        fontFamily: 'var(--pc-font-display)',
        fontWeight: 600,
        fontSize: 10,
        letterSpacing: 'var(--pc-tr-caps)',
        textTransform: 'uppercase',
        color: 'var(--pc-paper-soft)',
      }}
    >
      {t('people.body')}
    </span>
  );
  return (
    <div style={{ display: 'flex', flexDirection: labelWidth !== undefined ? 'row' : 'column', alignItems: labelWidth !== undefined ? 'center' : 'stretch', gap: labelWidth !== undefined ? 8 : 4 }}>
      {label}
      <div
        role="radiogroup"
        aria-label={t('people.bodyGroup')}
        {...(disabled ? { 'aria-disabled': true } : {})}
        style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${PERSON_BODY_NAMES.length / 2}, minmax(0, 1fr))`, gap: 4 }}
      >
        {PERSON_BODY_NAMES.map((body) => {
          const checked = body === current;
          const name = personBodyLabel(body);
          return (
            <button
              key={body}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={name}
              data-person-body={body}
              tabIndex={checked ? 0 : -1}
              disabled={disabled}
              title={title ?? name}
              onClick={() => pick(body)}
              onKeyDown={(event) => onRovingKeyDown(event, (index) => pick(PERSON_BODY_NAMES[index]!))}
              className={`pc-tile${checked ? ' pc-tile--active' : ''}`}
              style={{
                display: 'flex',
                justifyContent: 'center',
                padding: 2,
                borderRadius: 8,
                ...(disabled ? { cursor: 'not-allowed' } : {}),
                ...(disabled && !checked ? { borderStyle: 'dashed', boxShadow: 'none', background: 'transparent', opacity: 0.6 } : {}),
              }}
            >
              <PersonPortrait body={body} size={36} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The body the next person placed on the active storey gets (#1201): a string, so a tile re-renders only when it changes. */
export function useNextPersonBody(): PersonBodyName {
  return useLayoutStore((state) => {
    const floor = state.layout.floors[state.activeFloorIndex];
    return nextPersonBody(floor?.items ?? []);
  });
}

/** A catalogue tile's item, a person as the body it will place (#1201); anything else as it is. */
export function withNextPerson(item: CatalogItem, body: PersonBodyName): CatalogItem {
  return item.type === 'person' ? { ...item, personBody: body } : item;
}
