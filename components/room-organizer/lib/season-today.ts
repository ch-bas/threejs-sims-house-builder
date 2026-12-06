/**
 * Where a house without a site takes its season from (#1121): nowhere by
 * default, so it looks as it always did (summer); with the device switch
 * "Seasons follow today's date" on, from today's date on this device, the
 * hemisphere guessed from its time zone. The switch is this device's own:
 * never in the house, its saves or its share links.
 *
 * "Today" is read once, here, for the whole page: every reader agrees on
 * the season even across midnight.
 */

import { safeGetItem, safeSetItem } from './safe-storage';

export const SEASONS_TODAY_KEY = 'standalone-room-organizer-seasons-today';

let followToday: boolean | null = null;
let today: Date | null = null;
const listeners = new Set<() => void>();

/** Whether seasons follow today's date on this device (off unless switched on). */
export function seasonsFollowToday(): boolean {
  followToday ??= safeGetItem(SEASONS_TODAY_KEY) === 'on';
  return followToday;
}

export function setSeasonsFollowToday(on: boolean): void {
  if (on === seasonsFollowToday()) return;
  followToday = on;
  safeSetItem(SEASONS_TODAY_KEY, on ? 'on' : 'off');
  for (const listener of [...listeners]) listener();
}

export function subscribeSeasonsFollowToday(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Today's date, read once per page. */
export function seasonToday(): Date {
  today ??= new Date();
  return today;
}

/**
 * Time zones south of the equator, by prefix or name: the device's
 * hemisphere when no site says. Anything else, and an unknown zone, reads
 * as the north.
 */
const SOUTHERN_PREFIXES = ['Australia/', 'Antarctica/', 'America/Argentina/', 'Indian/'];
const SOUTHERN_ZONES = new Set([
  'Pacific/Auckland', 'Pacific/Chatham', 'Pacific/Fiji', 'Pacific/Tongatapu', 'Pacific/Apia', 'Pacific/Noumea', 'Pacific/Port_Moresby',
  'Pacific/Efate', 'Pacific/Rarotonga', 'Pacific/Tahiti', 'Pacific/Norfolk', 'Pacific/Easter',
  'America/Sao_Paulo', 'America/Buenos_Aires', 'America/Santiago', 'America/Montevideo', 'America/Asuncion', 'America/La_Paz',
  'America/Lima', 'America/Bahia', 'America/Recife', 'America/Fortaleza', 'America/Belem', 'America/Maceio', 'America/Cuiaba',
  'America/Campo_Grande', 'America/Porto_Velho', 'America/Rio_Branco', 'America/Manaus', 'America/Punta_Arenas', 'Atlantic/Stanley',
  'Africa/Johannesburg', 'Africa/Maputo', 'Africa/Harare', 'Africa/Lusaka', 'Africa/Windhoek', 'Africa/Gaborone', 'Africa/Maseru',
  'Africa/Mbabane', 'Africa/Blantyre', 'Africa/Lubumbashi', 'Africa/Luanda', 'Africa/Dar_es_Salaam', 'Africa/Kigali', 'Africa/Bujumbura',
  'Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Dili',
]);
// Indian/ is mostly south (Mauritius, Réunion, Madagascar); these few are north.
const NORTHERN_INDIAN = new Set(['Indian/Maldives', 'Indian/Chagos']);

/** Whether a time zone (IANA name) lies south of the equator. */
export function southernTimeZone(zone: string | undefined): boolean {
  if (!zone) return false;
  if (NORTHERN_INDIAN.has(zone)) return false;
  return SOUTHERN_ZONES.has(zone) || SOUTHERN_PREFIXES.some((prefix) => zone.startsWith(prefix));
}

/** The device's hemisphere as a latitude sign: −1 south, 1 north. */
export function deviceHemisphere(): -1 | 1 {
  let zone: string | undefined;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    zone = undefined;
  }
  return southernTimeZone(zone) ? -1 : 1;
}

/** Tests: forget the switch and the date, or pin the date. */
export function resetSeasonTodayForTests(date: Date | null = null): void {
  followToday = null;
  today = date;
  listeners.clear();
}
