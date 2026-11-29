import { t, type MessageId } from './i18n';
import type { FurnitureCategory, GameMode } from './types';

/**
 * What a Build Tools tile selects: a catalog category, or the interior
 * wall-draw tool, which has no catalog items of its own.
 */
export type BuildToolKey = FurnitureCategory | 'walls';

/**
 * Every tool the bottom-left panel can show, in display order. DESIGN and
 * FURNISH each show a slice of this list (#151): the structure tools shape
 * the building, the rest fill it. Doors/windows lead the DESIGN slice so a
 * fresh mode lands on a category with catalog tiles rather than on the wall
 * toggle.
 */
export const BUILD_TOOLS: readonly BuildToolKey[] = [
  'structure',
  'walls',
  'seating',
  'tables',
  'bedroom',
  'storage',
  'kitchen',
  'bathroom',
  'decor',
  'electronics',
  'security',
  'outdoor',
  'people',
];

/**
 * A Build Tools tile's label. The catalogue strip's title repeats it, so the
 * two never name one category differently (#438).
 */
const BUILD_TOOL_LABELS: Readonly<Record<BuildToolKey, MessageId>> = {
  structure: 'editor.toolStructure',
  walls: 'editor.toolWalls',
  seating: 'editor.toolSeating',
  tables: 'editor.toolTables',
  bedroom: 'editor.toolBedroom',
  storage: 'editor.toolStorage',
  kitchen: 'editor.toolKitchen',
  bathroom: 'editor.toolBathroom',
  decor: 'editor.toolDecor',
  electronics: 'editor.toolElectronics',
  security: 'editor.toolSecurity',
  outdoor: 'editor.toolOutdoor',
  people: 'editor.toolPeople',
};

/** A tile's label in the language shown (#1040). */
export function buildToolLabel(key: BuildToolKey): string {
  return t(BUILD_TOOL_LABELS[key]);
}

/** What the tool panel and the catalogue strip are called: FURNISH lists furniture, not build tools (#641). */
export function buildToolsTitle(mode: GameMode): string {
  return t(mode === 'buy' ? 'editor.toolsFurniture' : 'editor.toolsBuild');
}

const STRUCTURE_KEYS: ReadonlySet<BuildToolKey> = new Set<BuildToolKey>(['walls', 'structure']);

/** True for the tools that build the house itself: walls and openings/stairs. */
export function isStructureCategory(key: BuildToolKey): boolean {
  return STRUCTURE_KEYS.has(key);
}

/**
 * The Build Tools a mode exposes. DESIGN is structure only, FURNISH is
 * furniture only, and EXPLORE has no build HUD at all. Together the two
 * build modes cover every tool exactly once, so nothing becomes
 * unreachable — switching mode is how you get to the other half.
 */
export function categoriesForMode(mode: GameMode): readonly BuildToolKey[] {
  switch (mode) {
    case 'build':
      return BUILD_TOOLS.filter(isStructureCategory);
    case 'buy':
      return BUILD_TOOLS.filter((key) => !isStructureCategory(key));
    case 'live':
      return [];
  }
}

/**
 * The tool to show as selected in `mode`: the user's pick when the mode
 * offers it, otherwise the mode's first tool. Lets the HUD keep one
 * selection across mode switches without an effect to patch it up.
 */
export function resolveToolForMode(mode: GameMode, selected: BuildToolKey): BuildToolKey {
  const tools = categoriesForMode(mode);
  return tools.includes(selected) ? selected : (tools[0] ?? selected);
}

/**
 * The catalog category a tool browses. The wall tool has no items, so it
 * shows the openings that go on walls instead of the whole catalog.
 */
export function catalogCategoryForTool(tool: BuildToolKey): FurnitureCategory {
  return tool === 'walls' ? 'structure' : tool;
}
