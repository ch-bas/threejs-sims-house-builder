import { useSyncExternalStore } from 'react';
import { createChannel } from '../lib/editor-notices';
import { markCareerStep } from './use-first-steps';
import { layoutStore } from './use-layout-store';
import type { NpcArrival } from './use-npcs';
import type { RevealPlan } from '../lib/career/move-in-reveal';
import type { Commission, CommissionRef, HouseFinding, MoveInResult, Resident, WishId } from '../lib/career/types';
import type { RoomLayout } from '../lib/types';

/*
 * The move-in reveal's state (#1030), kept apart from its driver
 * (`use-move-in-reveal.ts`) so the editor's first load carries only this
 * small store: the walkers, the notices and the HUD read whether a reveal
 * plays from here, while the day, the critic and the driver load with the
 * career, in game mode only.
 */

/**
 * Names and reasons as the other career modules say them, read at render
 * time (a language switch re-reads them). Each falls back to a plain line
 * of this module's own when absent.
 */
export interface RevealTexts {
  resident?(resident: Resident): string;
  household?(householdKey: string): string;
  finding?(finding: HouseFinding): string;
  wish?(id: WishId): string;
}

export interface MoveInRequest {
  /** Unique per reveal in this tab. */
  readonly id: number;
  readonly commission: Commission;
  readonly result: MoveInResult;
  readonly texts: RevealTexts;
  /** The house it is for (`layout.id`): another house loaded ends the reveal. */
  readonly houseId: string | undefined;
  readonly onDone?: (result: MoveInResult) => void;
  /** What the career recorded for it, settled before the reveal played (#1130, #1136). */
  readonly settled?: MoveInSettlement;
}

/** A hand-over as the career recorded it: the card shows the reputation change and the level (#1136). */
export interface MoveInSettlement {
  readonly reputationDelta: number;
  /** Reputation after the hand-over. */
  readonly reputation: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
}

/** What the panel shows: the reveal under way and how far it is. */
export interface RevealView {
  readonly request: MoveInRequest | null;
  readonly plan: RevealPlan | null;
  /** Ms of the reveal played (paused while the tab is hidden). */
  readonly elapsed: number;
}

const IDLE: RevealView = { request: null, plan: null, elapsed: 0 };
let view: RevealView = IDLE;
let arrival: NpcArrival | null = null;
let nextId = 1;
/** Whether an editor is mounted to drive a reveal. */
let drivers = 0;
/** Set by Skip; the driver jumps to the rating on its next tick. */
let skipAsked = false;
const changed = createChannel<void>();

export function subscribeReveal(listener: () => void): () => void {
  return changed.subscribe(listener);
}

/** The reveal as it stands (the driver's and the panel's read). */
export function readRevealView(): RevealView {
  return view;
}

/** The driver's write: the plan and the time played. */
export function setRevealView(next: RevealView): void {
  view = next;
  changed.emit();
}

/** The driver's write: the household at the door, or none. */
export function setRevealArrival(next: NpcArrival | null): void {
  arrival = next;
  changed.emit();
}

/** Whether a driver is mounted. */
export function revealDriven(): boolean {
  return drivers > 0;
}

/** A driver mounts: reveals can play. Returns its unmount. */
export function registerRevealDriver(): () => void {
  drivers++;
  return () => {
    drivers--;
  };
}

/** Whether Skip was asked since the last call (the driver's tick reads it once). */
export function takeSkipAsked(): boolean {
  const asked = skipAsked;
  skipAsked = false;
  return asked;
}

export interface PlayMoveInInput {
  readonly commission: Commission;
  readonly result: MoveInResult;
  readonly texts?: RevealTexts;
  /** After Continue: what to show next. The career is settled before the reveal plays (#1130). */
  readonly onDone?: (result: MoveInResult) => void;
  readonly settled?: MoveInSettlement;
}

/**
 * Play the reveal for a result. False (nothing happens) while one is
 * already playing or no editor is mounted.
 */
export function playMoveIn({ commission, result, texts = {}, onDone, settled }: PlayMoveInInput): boolean {
  if (view.request || drivers === 0) return false;
  skipAsked = false;
  markCareerStep('handOver');
  setRevealView({ request: { id: nextId++, commission, result, texts, houseId: layoutStore.getState().layout.id, ...(onDone ? { onDone } : {}), ...(settled ? { settled } : {}) }, plan: null, elapsed: 0 });
  return true;
}

/** The house handed over, as it stood when the day began: what the career settles. */
export interface HandedOver {
  readonly layout: RoomLayout;
  readonly commission: Commission;
  readonly ref: CommissionRef;
}

/**
 * Why a hand-over didn't start: one playing, no editor, no commission, paid
 * before, a tour; `terms`: the house is outside the client's terms (#1129);
 * `refused`: the career couldn't record it (its `settle` said why).
 */
export type HandOverRefusal = 'busy' | 'noCommission' | 'already' | 'touring' | 'terms' | 'refused';

export interface HandOverOptions {
  /** The reveal's words for the commission handed over. */
  readonly texts?: (commission: Commission) => RevealTexts;
  /**
   * Record the hand-over as soon as it is rated, before the reveal plays
   * (#1130: a reload mid-reveal must not undo it): what the card shows, or
   * undefined when nothing was recorded (practice), or null when the career
   * refused (nothing plays then).
   */
  readonly settle?: (result: MoveInResult, handed: HandedOver) => MoveInSettlement | null | undefined;
  /** After the rating's Continue: what to show next (nothing to record any more). */
  readonly onDone?: (result: MoveInResult, handed: HandedOver) => void;
}

/** Skip the rest of the day: straight to the rating. */
export function skipMoveIn(): void {
  if (!view.request) return;
  skipAsked = true;
  changed.emit();
}

/** Continue after the rating: the reveal ends and `onDone` runs. */
export function finishMoveIn(): void {
  const request = view.request;
  if (!request) return;
  setRevealView(IDLE);
  markCareerStep('rated');
  request.onDone?.(request.result);
}

/** End the reveal without `onDone`: another house was loaded over it. */
export function cancelMoveIn(): void {
  if (view.request) setRevealView(IDLE);
}

/**
 * Resolves once no reveal plays (at once when none does): a notice raised
 * mid-reveal waits for the rating card to close (phones: one slot, and the
 * card covers it).
 */
export function afterReveal(): Promise<void> {
  if (!view.request) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = changed.subscribe(() => {
      if (view.request) return;
      stop();
      resolve();
    });
  });
}

function readArrival(): NpcArrival | null {
  return arrival;
}

export function useMoveInRevealView(): RevealView {
  return useSyncExternalStore(subscribeReveal, readRevealView, () => IDLE);
}

/** Whether a reveal is playing (other HUD steps aside meanwhile). */
export function useMoveInPlaying(): boolean {
  return useSyncExternalStore(subscribeReveal, () => view.request !== null, () => false);
}

/** The household walking in, for the walkers (`useNpcs`'s `arrival`). */
export function useMoveInArrival(): NpcArrival | null {
  return useSyncExternalStore(subscribeReveal, readArrival, () => null);
}

/** Tests only: no reveal, no driver. */
export function resetMoveInRevealForTests(): void {
  view = IDLE;
  arrival = null;
  drivers = 0;
  skipAsked = false;
}

/** Tests only: pretend an editor drives reveals. */
export function mountMoveInDriverForTests(): () => void {
  return registerRevealDriver();
}
