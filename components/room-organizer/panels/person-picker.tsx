'use client';

import { useState } from 'react';
import portraits from '../assets/person-portraits.webp';
import { onRovingKeyDown } from '../hooks/roving-keys';
import { useLayoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { withSingleSlashes } from '../lib/asset-url';
import { personBodyLabel } from '../lib/i18n/names';
import { PERSON_BODY_NAMES, PERSON_POSES, nextPersonBody, personBodyIndex, personBodyOf, personPoseOf } from '../lib/person-look';
import { Icon } from '../plotcraft/icon';
import type { MessageId } from '../lib/i18n';
import type { CatalogItem, FurnitureItem, PersonBodyName, PersonPose } from '../lib/types';
import type { ReactNode } from 'react';

/**
 * The eight bodies' portraits (#1201): one WebP strip, a square cell per
 * body in PERSON_BODIES order, rendered from the people files by
 * scripts/build-person-portraits.mjs and committed. A static import, so the
 * file is fetched only when a portrait first shows; its src without the
 * doubled slash the Pages assetPrefix leaves, so the service worker's
 * precache serves it offline.
 */
const STRIP_SRC: string = withSingleSlashes(typeof portraits === 'string' ? portraits : (portraits as { src: string }).src);

export interface PersonPortraitProps {
  body: PersonBodyName;
  /** CSS pixels, square. */
  size: number;
  className?: string;
}

/**
 * One body's portrait, decorative: whatever shows it names the body. The
 * strip is an image clipped to the body's cell; if it can't load, a person
 * icon stands in rather than an empty box.
 */
export function PersonPortrait({ body, size, className }: PersonPortraitProps): JSX.Element {
  const [failed, setFailed] = useState(false);
  return (
    <span
      aria-hidden="true"
      data-person-portrait={body}
      {...(className ? { className } : {})}
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        flexShrink: 0,
        overflow: 'hidden',
        borderRadius: 6,
      }}
    >
      {failed ? (
        <Icon name="person" size={Math.round(size * 0.6)} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={STRIP_SRC}
          alt=""
          draggable={false}
          width={size * PERSON_BODY_NAMES.length}
          height={size}
          onError={() => setFailed(true)}
          style={{ position: 'absolute', top: 0, left: -size * personBodyIndex(body), maxWidth: 'none', height: size, pointerEvents: 'none' }}
        />
      )}
    </span>
  );
}

interface PickerProps {
  /** Off while exploring: the reason, as the hint. */
  disabled?: boolean;
  title?: string | undefined;
  /** The label's width in the popover's rows; the resize panel's card puts it above. */
  labelWidth?: number;
}

export interface PersonBodyPickerProps extends PickerProps {
  item: Pick<FurnitureItem, 'id' | 'personBody'>;
  onPick(body: PersonBodyName): void;
}

/**
 * Who a placed person is (#1201): the eight portraits as a radio group, in
 * the person's popover and resize panel. A person without a choice shows
 * the body its id gives as the checked one, and picking that one again
 * changes nothing.
 */
export function PersonBodyPicker({ item, onPick, disabled = false, title, labelWidth }: PersonBodyPickerProps): JSX.Element {
  const t = useT();
  const current = personBodyOf(item);
  const pick = (body: PersonBodyName) => {
    if (!disabled && body !== current) onPick(body);
  };
  return (
    <PickerRow label={t('people.body')} group={t('people.bodyGroup')} columns={PERSON_BODY_NAMES.length / 2} disabled={disabled} labelWidth={labelWidth}>
      {PERSON_BODY_NAMES.map((body) => {
        const name = personBodyLabel(body);
        return (
          <Choice key={body} checked={body === current} label={name} disabled={disabled} title={title ?? name} data={{ 'data-person-body': body }} onPick={() => pick(body)} onRove={(index) => pick(PERSON_BODY_NAMES[index]!)} padding={2} className="pc-person-body">
            <PersonPortrait body={body} size={36} />
          </Choice>
        );
      })}
    </PickerRow>
  );
}

/** Each pose's name (#1202). */
const POSE_LABELS: Readonly<Record<PersonPose, MessageId>> = {
  standing: 'people.poseStanding',
  looking: 'people.poseLooking',
  talking: 'people.poseTalking',
  listening: 'people.poseListening',
  phone: 'people.posePhone',
  waving: 'people.poseWaving',
};

export interface PersonPosePickerProps extends PickerProps {
  item: Pick<FurnitureItem, 'id' | 'personPose'>;
  onPick(pose: PersonPose): void;
}

/**
 * How a placed person stands (#1202): the still poses as a radio group,
 * beside the body picker. A person without a choice shows the pose its id
 * gives as the checked one.
 */
export function PersonPosePicker({ item, onPick, disabled = false, title, labelWidth }: PersonPosePickerProps): JSX.Element {
  const t = useT();
  const current = personPoseOf(item);
  const pick = (pose: PersonPose) => {
    if (!disabled && pose !== current) onPick(pose);
  };
  return (
    <PickerRow label={t('people.pose')} group={t('people.poseGroup')} columns={2} disabled={disabled} labelWidth={labelWidth}>
      {PERSON_POSES.map((pose) => {
        const name = t(POSE_LABELS[pose]);
        return (
          <Choice key={pose} checked={pose === current} label={name} disabled={disabled} title={title ?? name} data={{ 'data-person-pose': pose }} onPick={() => pick(pose)} onRove={(index) => pick(PERSON_POSES[index]!)} padding="4px 2px" className="pc-person-pose">
            {/* A long name (hi, es) wraps to a second line rather than losing its end. */}
            <span style={{ fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 10, textAlign: 'center', overflowWrap: 'anywhere' }}>{name}</span>
          </Choice>
        );
      })}
    </PickerRow>
  );
}

interface PickerRowProps {
  label: string;
  group: string;
  columns: number;
  disabled: boolean;
  labelWidth?: number | undefined;
  children: ReactNode;
}

/** A labelled radio group: label beside it in the popover, above it in the resize panel. */
function PickerRow({ label, group, columns, disabled, labelWidth, children }: PickerRowProps): JSX.Element {
  const beside = labelWidth !== undefined;
  return (
    <div style={{ display: 'flex', flexDirection: beside ? 'row' : 'column', alignItems: beside ? 'center' : 'stretch', gap: beside ? 8 : 4 }}>
      <span
        className="pc-row-label"
        style={{
          ...(beside ? { width: labelWidth, flexShrink: 0 } : {}),
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 600,
          fontSize: 10,
          letterSpacing: 'var(--pc-tr-caps)',
          textTransform: 'uppercase',
          color: 'var(--pc-paper-soft)',
        }}
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-label={group}
        {...(disabled ? { 'aria-disabled': true } : {})}
        style={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 4 }}
      >
        {children}
      </div>
    </div>
  );
}

interface ChoiceProps {
  checked: boolean;
  label: string;
  disabled: boolean;
  title: string;
  data: Readonly<Record<`data-${string}`, string>>;
  padding: number | string;
  /** Its touch sizing in globals.css: `pc-person-body` or `pc-person-pose`. */
  className: string;
  onPick(): void;
  /** The arrow keys' pick: the index in the group. */
  onRove(index: number): void;
  children: ReactNode;
}

/** One radio of a picker: a tile, the checked one lit, one tab stop for the group. */
function Choice({ checked, label, disabled, title, data, padding, className, onPick, onRove, children }: ChoiceProps): JSX.Element {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      {...data}
      tabIndex={checked ? 0 : -1}
      disabled={disabled}
      title={title}
      onClick={onPick}
      onKeyDown={(event) => onRovingKeyDown(event, onRove)}
      className={`pc-tile ${className}${checked ? ' pc-tile--active' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 0,
        padding,
        borderRadius: 8,
        ...(disabled ? { cursor: 'not-allowed' } : {}),
        ...(disabled && !checked ? { borderStyle: 'dashed', boxShadow: 'none', background: 'transparent', opacity: 0.6 } : {}),
      }}
    >
      {children}
    </button>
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
