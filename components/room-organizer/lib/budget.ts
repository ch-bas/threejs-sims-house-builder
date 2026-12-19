import { CURRENCY_SYMBOL, DEFAULT_BUDGET } from './constants';
import { pricedCopy } from './copy-price';
import { formatMoney, formatNumber, usesDecimalComma } from './format';
import { getLanguage, t } from './i18n';
import { ENTRANCE_DOOR_ID } from './street';
import type { FurnitureItem, HardBudget, RoomLayout } from './types';

/*
 * Budget as a game (#463e). The hard budget is opt-in per house: with
 * `layout.budget` absent the budget only advises, as it always has. Once
 * switched on, the field stays: switching off keeps it as
 * `{ writeOff, enabled: false, held }`, so off-and-on again can't wipe the
 * 20 % lost on sales. `held` is the furniture that stood when it went off
 * (#609): selling one of those while it is off still books the loss, counted
 * once it is back on, so off, sell, on is no way round it. What is bought
 * and sold while it is off is free play and books nothing.
 *
 * Where the money lives: what you have spent is never stored. It is the
 * price of everything standing in the house, plus `budget.writeOff` — what
 * was lost selling things back at less than their price. That one number
 * is layout state, so it rides undo/redo, autosave, the library, restore
 * points and share links with the rest of the house, and a house that
 * gains furniture by any route (paste, a set, a template) is charged for
 * it without each route having to remember to.
 */

/** Share of an item's price Demolish pays back while the hard budget is on. */
export const SELL_BACK_RATE = 0.8;

/** Appended to a confirm that removes furniture while the hard budget is on. */
export const HARD_BUDGET_SELL_BACK_NOTE = ` With the hard budget on, the furniture sells back at ${Math.round(SELL_BACK_RATE * 100)}%.`;

/** `HARD_BUDGET_SELL_BACK_NOTE` in the language shown (#1040): what a confirm adds under the hard budget. */
export function hardBudgetSellBackNote(): string {
  return t('notices.sellBackNote', { rate: Math.round(SELL_BACK_RATE * 100) });
}

/**
 * What a confirm that removes `items` adds for `layout` (#609): the
 * sell-back rate while the hard budget is on; while it is switched off, and
 * some of `items` stood when it went off (`held`), that their loss is still
 * booked for when it comes back on; nothing otherwise.
 */
export function sellBackNoteFor(layout: Pick<RoomLayout, 'budget'>, items: readonly Pick<FurnitureItem, 'id' | 'price'>[]): string {
  if (isHardBudgetOn(layout)) return hardBudgetSellBackNote();
  return heldSaleLoss(layout, items) > 0 ? t('notices.sellBackNoteOff', { rate: Math.round(SELL_BACK_RATE * 100) }) : '';
}

/** Most item ids `held` keeps: far past any house the editor can hold. */
export const MAX_HELD_ITEMS = 20_000;
/** Longest item id `held` keeps. */
const MAX_HELD_ID_LENGTH = 200;

/** The ids of the furniture standing in `layout` (all storeys, the porch door aside), capped at MAX_HELD_ITEMS. */
function standingIds(layout: Pick<RoomLayout, 'floors'>): string[] {
  const ids: string[] = [];
  for (const floor of layout.floors) {
    for (const item of floor.items) {
      if (item.id === ENTRANCE_DOOR_ID || item.id.length > MAX_HELD_ID_LENGTH) continue;
      ids.push(item.id);
      if (ids.length >= MAX_HELD_ITEMS) return ids;
    }
  }
  return ids;
}

/** What selling `items` loses while the hard budget is off: only those it held (#609). */
function heldSaleLoss(layout: Pick<RoomLayout, 'budget'>, items: readonly Pick<FurnitureItem, 'id' | 'price'>[]): number {
  const held = layout.budget?.held;
  if (isHardBudgetOn(layout) || !held || held.length === 0) return 0;
  const ids = new Set(held);
  return sellBackLoss(items.filter((item) => ids.has(item.id)));
}

/**
 * While the hard budget is off, what is booked for when it comes back on:
 * the write-off, which counts again then (#609). Null while it is on or
 * never used.
 */
export function bookedWhileOff(layout: Pick<RoomLayout, 'budget'>): number | null {
  return layout.budget && !isHardBudgetOn(layout) ? layout.budget.writeOff : null;
}

/** Cap on the stored write-off: far past any house the editor can hold. */
export const MAX_WRITE_OFF = 1e9;

/**
 * Price of the furniture standing in the house. The porch door is structure,
 * not furniture: older saves still carry its catalog price (#382).
 */
export function furnitureSpend(layout: Pick<RoomLayout, 'floors'>): number {
  let sum = 0;
  for (const floor of layout.floors) {
    for (const item of floor.items) {
      if (item.id !== ENTRANCE_DOOR_ID) sum += item.price ?? 0;
    }
  }
  return sum;
}

/** The lowest and highest funds a house may set (#609), in whole currency units. */
export const MIN_FUNDS = 100;
export const MAX_FUNDS = 100_000_000;

/**
 * The house's funds (#609): what the header, Statistics, Surprise and the
 * hard budget measure spending against. A house that never set them has
 * DEFAULT_BUDGET, so every older save keeps its 25,000.
 */
export function budgetOf(layout: Pick<RoomLayout, 'budget'>): number {
  return layout.budget?.amount ?? DEFAULT_BUDGET;
}

/** `amount` as funds a house may hold: whole units within MIN_FUNDS..MAX_FUNDS, or null when it isn't a number. */
export function clampFunds(amount: number): number | null {
  if (!Number.isFinite(amount)) return null;
  return Math.min(MAX_FUNDS, Math.max(MIN_FUNDS, Math.round(amount)));
}

/** What the funds field makes of typed text: the funds to set, with a note when they were clamped, or why not. */
export type FundsEntry = { readonly funds: number; readonly note: string | null } | { readonly refusal: string };

// German and Turkish group with a point (as the app shows funds, "25.000")
// or a space, French with a narrow no-break space ("25 000", #1048), any
// space matching `\s`, in whole groups of three; their comma is the decimal
// mark, which a whole amount never has (#1042).
const POINT_GROUPED = /^\d{1,3}(?:[.\s]\d{3})*$/;

/**
 * What a Chinese or Japanese input method types, as ASCII (#1049, #1050,
 * #1244): full-width digits, commas, the currency sign and the ideographic
 * space. Other languages keep reading exactly what they read before.
 */
function narrowFullWidth(text: string): string {
  const lang = getLanguage();
  if (lang !== 'zh' && lang !== 'ja') return text;
  return text.replace(/[\uff01-\uff5e]/g, (wide) => String.fromCharCode(wide.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');
}

/**
 * Typed funds (#609): a plain whole amount, optionally after the currency
 * sign, grouped with commas or spaces ("8,000", "$8 000"); in Chinese and
 * Japanese also full-width input ("２５０００", "＄２５，０００", #1244); in
 * German and Turkish with points or spaces ("8.000"), the way the app writes
 * it there (#1042), and in French with a space ("8 000", #1048). Anything
 * else ("1e20", "5k", "-300", "8000.5", and "8,5" or "8.000,5" in German and
 * Turkish) is refused rather than guessed at, and an amount outside
 * MIN_FUNDS..MAX_FUNDS is clamped and says so. Null for an empty field:
 * nothing to set.
 */
export function readFunds(text: string): FundsEntry | null {
  const trimmed = narrowFullWidth(text).trim();
  if (trimmed === '') return null;
  const plain = trimmed.startsWith(CURRENCY_SYMBOL) ? trimmed.slice(CURRENCY_SYMBOL.length).trim() : trimmed;
  const pointGroups = usesDecimalComma();
  const readable = pointGroups ? /^\d+$/.test(plain) || POINT_GROUPED.test(plain) : /^\d[\d,\s]*$/.test(plain);
  if (!readable) return { refusal: t('refusals.fundsPlainAmount', { amount: formatMoney(8000) }) };
  const value = Number(plain.replace(pointGroups ? /[.\s]/g : /[,\s]/g, ''));
  if (value > MAX_FUNDS) return { funds: MAX_FUNDS, note: t('refusals.fundsUpTo', { amount: formatMoney(MAX_FUNDS) }) };
  if (value < MIN_FUNDS) return { funds: MIN_FUNDS, note: t('refusals.fundsStartAt', { amount: formatMoney(MIN_FUNDS) }) };
  return { funds: value, note: null };
}

/**
 * `layout` with its funds set to `amount` (#609), or `layout` itself when
 * nothing changes. The default is never stored. A switched-off field keeps
 * the rest (write-off, `held`): it is what makes off, sell, on cost the loss.
 */
export function withFunds<T extends Pick<RoomLayout, 'budget'>>(layout: T, amount: number): T {
  const funds = clampFunds(amount);
  if (funds === null || funds === budgetOf(layout)) return layout;
  const { amount: _old, ...base } = layout.budget ?? { writeOff: 0, enabled: false as const };
  const budget: HardBudget = funds === DEFAULT_BUDGET ? base : { ...base, amount: funds };
  return { ...layout, budget };
}

/**
 * `layout` with the hard budget switched `on`, or `layout` itself when it
 * already is (or is off and never used). The write-off and the funds stay
 * through both switches. Switching off keeps the field (`enabled: false`)
 * and records in `held` the furniture standing then (#609), whose sale
 * while off is still booked; switching on drops `held`.
 */
export function switchHardBudget<T extends Pick<RoomLayout, 'budget' | 'floors'>>(layout: T, on: boolean): T {
  if (isHardBudgetOn(layout) === on || (!on && !layout.budget)) return layout;
  const writeOff = layout.budget?.writeOff ?? 0;
  const amount = layout.budget?.amount;
  const funds = amount !== undefined ? { amount } : {};
  if (on) return { ...layout, budget: { writeOff, ...funds } };
  const held = standingIds(layout);
  return { ...layout, budget: { writeOff, enabled: false as const, ...funds, ...(held.length > 0 ? { held } : {}) } };
}

/** True while the hard budget is switched on. */
export function isHardBudgetOn(layout: Pick<RoomLayout, 'budget'>): boolean {
  return layout.budget !== undefined && layout.budget.enabled !== false;
}

/** What selling back has lost, counted only while the hard budget is on. */
export function activeWriteOff(layout: Pick<RoomLayout, 'budget'>): number {
  return isHardBudgetOn(layout) ? (layout.budget?.writeOff ?? 0) : 0;
}

/**
 * Money gone: furniture standing plus, while the hard budget is on, what
 * selling back has lost. The header and the library cards both show this.
 */
export function budgetSpent(layout: Pick<RoomLayout, 'floors' | 'budget'>): number {
  return furnitureSpend(layout) + activeWriteOff(layout);
}

/** What is left to spend under the hard budget, or null when it is off. */
export function budgetRemaining(layout: Pick<RoomLayout, 'floors' | 'budget'>): number | null {
  return isHardBudgetOn(layout) ? budgetOf(layout) - budgetSpent(layout) : null;
}

/** Price of buying `items` (copies, a paste, a set); the porch door is free. */
export function purchasePrice(items: readonly Pick<FurnitureItem, 'id' | 'price'>[]): number {
  let sum = 0;
  for (const item of items) {
    if (item.id !== ENTRANCE_DOOR_ID) sum += Math.max(0, item.price ?? 0);
  }
  return sum;
}

/**
 * Why buying something costing `price` is refused under the hard budget,
 * or null when it is affordable (or free, or the budget is off). Callers
 * check this before dispatching, so a refused buy can say why instead of
 * the reducer dropping it silently.
 */
export function purchaseRefusal(layout: Pick<RoomLayout, 'floors' | 'budget'>, price: number): string | null {
  return budgetBlockedReason(price, budgetRemaining(layout));
}

/**
 * What duplicating `items` buys (#1132): each copy at its copy price, under
 * a fresh id, so a copy of the porch door (free where it stands) is charged
 * as the door it becomes, just as the reducer stores it.
 */
export function copiesPrice(items: readonly Pick<FurnitureItem, 'price' | 'type' | 'name' | 'openingStyle'>[]): number {
  let sum = 0;
  for (const item of items) sum += Math.max(0, pricedCopy(item).price ?? 0);
  return sum;
}

/** What a storey's clone is priced from. */
type CloneSource = Pick<FurnitureItem, 'id' | 'price' | 'category' | 'type' | 'name' | 'openingStyle'>;

/**
 * What cloning a floor buys (#588): its furniture less the porch door and
 * the garden, which the copy leaves behind (the reducer's duplicateFloor).
 */
export function floorClonePrice(items: readonly CloneSource[]): number {
  // Free pieces are copied at their catalogue price (#1132), as the reducer prices them.
  return purchasePrice(items.filter((item) => item.category !== 'outdoor').map(pricedCopy));
}

/**
 * Why cloning a floor holding `items` is refused under the hard budget, or
 * null when it is affordable or the budget is off.
 */
export function floorCloneRefusal(
  layout: Pick<RoomLayout, 'floors' | 'budget'>,
  floorName: string,
  items: readonly CloneSource[]
): string | null {
  const price = floorClonePrice(items);
  const refusal = purchaseRefusal(layout, price);
  return refusal === null
    ? null
    : t('refusals.floorCloneOverBudget', { floor: floorName, amount: `${CURRENCY_SYMBOL}${formatNumber(price)}`, reason: refusal });
}

/** What Demolish pays back for an item: whole currency units. */
export function sellBackRefund(price: number): number {
  return Math.round(Math.max(0, price) * SELL_BACK_RATE);
}

/** What selling `items` back loses: the part of their price not refunded. */
export function sellBackLoss(items: readonly Pick<FurnitureItem, 'id' | 'price'>[]): number {
  let loss = 0;
  for (const item of items) {
    if (item.id === ENTRANCE_DOOR_ID) continue;
    const price = Math.max(0, item.price ?? 0);
    loss += price - sellBackRefund(price);
  }
  return loss;
}

/**
 * What removing `items` costs under the hard budget: the sell-back loss
 * while it is on, nothing while it is off. Every route that takes furniture
 * out of the house (Demolish, Clear floor, Remove floor, Surprise replacing a
 * floor) sells at the same rate, so clearing and rebuying can't dodge it (#534).
 */
export function hardBudgetLoss(
  layout: Pick<RoomLayout, 'budget'>,
  items: readonly Pick<FurnitureItem, 'id' | 'price'>[]
): number {
  return isHardBudgetOn(layout) ? sellBackLoss(items) : 0;
}

/**
 * `layout` with the sale of `items` booked to the write-off, or `layout`
 * itself when nothing is booked. While the hard budget is on every sale
 * books its loss. While it is off (#609) only the furniture it held when it
 * went off does, counted once it is back on, and leaves `held`; what was
 * bought and sold while off books nothing.
 */
export function bookSale<T extends Pick<RoomLayout, 'budget'>>(
  layout: T,
  items: readonly Pick<FurnitureItem, 'id' | 'price'>[]
): T {
  const budget = layout.budget;
  if (!budget) return layout;
  if (isHardBudgetOn(layout)) {
    const loss = sellBackLoss(items);
    return loss === 0 ? layout : { ...layout, budget: { ...budget, writeOff: Math.min(MAX_WRITE_OFF, budget.writeOff + loss) } };
  }
  const held = budget.held;
  if (!held || held.length === 0) return layout;
  const sold = new Set(items.map((item) => item.id));
  if (!held.some((id) => sold.has(id))) return layout;
  const loss = heldSaleLoss(layout, items);
  const { held: _held, ...rest } = budget;
  const left = held.filter((id) => !sold.has(id));
  return {
    ...layout,
    budget: { ...rest, writeOff: Math.min(MAX_WRITE_OFF, budget.writeOff + loss), ...(left.length > 0 ? { held: left } : {}) },
  };
}

/** A template load under the hard budget (#691): the house to apply, or why not. */
export type TemplateLoad<T> =
  | { readonly layout: T; readonly refusal: null; readonly writtenOff: number }
  | { readonly layout: null; readonly refusal: string; readonly writtenOff: 0 };

/**
 * `template` as it replaces `current` (#691). The budget is the player's, not
 * the template's: `current.budget` carries over, enabled flag, write-off and funds,
 * and a house that never had one gets none. The outgoing furniture sells
 * back at SELL_BACK_RATE, the same as Clear floor (#534); with the hard
 * budget switched off, only what it held when it went off is booked (#609).
 * Under the hard budget a template is a purchase like any other: one whose
 * furniture costs more than is then left is refused. `writtenOff` is what
 * that sale lost.
 */
export function loadTemplateUnderBudget<T extends RoomLayout>(current: RoomLayout, template: T, label: string): TemplateLoad<T> {
  const { budget: _theirs, ...rest } = template;
  if (!current.budget) return { layout: rest as T, refusal: null, writtenOff: 0 };
  const sold = bookSale(current, current.floors.flatMap((floor) => floor.items));
  // The outgoing house is gone: nothing of it is held any more (#609).
  const { held: _held, ...budget } = sold.budget ?? current.budget;
  const layout = { ...rest, budget } as T;
  const writtenOff = budget.writeOff - current.budget.writeOff;
  if (!isHardBudgetOn(current)) return { layout, refusal: null, writtenOff };
  const price = purchasePrice(template.floors.flatMap((floor) => floor.items));
  const left = budgetOf(current) - budget.writeOff;
  if (price > 0 && price > left) {
    return {
      layout: null,
      refusal: t('refusals.templateOverBudget', {
        template: label,
        price: `${CURRENCY_SYMBOL}${formatNumber(price)}`,
        left: `${CURRENCY_SYMBOL}${formatNumber(Math.max(0, left))}`,
      }),
      writtenOff: 0,
    };
  }
  return { layout, refusal: null, writtenOff };
}

/**
 * Why a catalogue tile can't be bought under the hard budget, or null when
 * it can (or the hard budget is off: `remaining` null).
 */
export function budgetBlockedReason(price: number, remaining: number | null): string | null {
  if (remaining === null || price <= 0 || price <= remaining) return null;
  return t('refusals.overBudget', { left: `${CURRENCY_SYMBOL}${formatNumber(Math.max(0, remaining))}` });
}

/** A stored write-off the schema accepts. */
function isWriteOff(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_WRITE_OFF;
}

/** Stored funds the schema accepts as they are (#609). */
function isFunds(value: unknown): value is number {
  return typeof value === 'number' && clampFunds(value) === value;
}

/**
 * The hard-budget field as loaded from a save, file or link. It REPAIRS,
 * never refuses (see lib/schema.ts): a non-object means never used, a
 * write-off that isn't a sane amount is clamped, `enabled` other than
 * `false` means on, funds that aren't a number fall back to the default
 * and are otherwise clamped to whole units in range (#609), unknown keys
 * are dropped. Returns `value` itself when it is already clean.
 */
export function repairHardBudget(value: unknown): HardBudget | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const { writeOff: raw, enabled, amount, held } = value as { writeOff?: unknown; enabled?: unknown; amount?: unknown; held?: unknown };
  const off = enabled === false;
  const hasAmount = 'amount' in value;
  const hasHeld = 'held' in value;
  const clean =
    Object.keys(value).length === 1 + (off ? 1 : 0) + (hasAmount ? 1 : 0) + (hasHeld ? 1 : 0) &&
    isWriteOff(raw) &&
    (!hasAmount || isFunds(amount)) &&
    (!hasHeld || (off && isHeld(held)));
  if (clean) return value as HardBudget;
  const writeOff = typeof raw === 'number' && Number.isFinite(raw) ? Math.min(MAX_WRITE_OFF, Math.max(0, raw)) : 0;
  const funds = typeof amount === 'number' ? clampFunds(amount) : null;
  // `held` (#609) only means anything while off: kept as unique, sane ids.
  const ids = off ? repairHeld(held) : [];
  return {
    writeOff,
    ...(off ? { enabled: false as const } : {}),
    ...(funds !== null ? { amount: funds } : {}),
    ...(ids.length > 0 ? { held: ids } : {}),
  };
}

function isHeldId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= MAX_HELD_ID_LENGTH;
}

/** A stored `held` the schema accepts as it is: a non-empty list of unique, sane ids within the cap. */
function isHeld(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_HELD_ITEMS &&
    value.every(isHeldId) &&
    new Set(value).size === value.length
  );
}

/** The usable part of a stored `held`: its sane ids, once each, within the cap. */
function repairHeld(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter(isHeldId))).slice(0, MAX_HELD_ITEMS);
}
