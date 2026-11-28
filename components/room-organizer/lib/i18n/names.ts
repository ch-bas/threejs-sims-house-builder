/**
 * Shown names of catalogue things in the current language (#1041). A save
 * keeps its English `name`; only what is shown is translated. An item the
 * player renamed keeps the player's name.
 *
 * Stub until the catalogue track fills it: every function returns the
 * English name it is given, so callers can switch to it now.
 */
import type { FurnitureItem } from '../types';

/** The catalogue name for a type (and door/window style), given its English name. */
export function catalogueName(_type: string, englishName: string, _style?: string): string {
  return englishName;
}

/** The name to show for a placed item. */
export function itemLabel(item: Pick<FurnitureItem, 'type' | 'name'> & { openingStyle?: string | undefined }): string {
  return item.name;
}
