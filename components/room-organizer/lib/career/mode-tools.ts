/**
 * Which tools each mode shows (#1028): the one table. Home builder shows
 * everything, as before the choice existed; game mode shows the player set,
 * with the professional planning tools left out unless the player asked for
 * every tool. Pure: callers pass the mode and the switch.
 */
import { isElectricalFitting } from '../electrical-types';
import type { AppMode } from './types';
import type { CatalogItem } from '../types';

/** A tool a panel may leave out. */
export type ModeTool =
  // Manage → Layout actions → Export & share
  | 'exportJson'
  | 'importFile'
  | 'inventoryCsv'
  | 'scheduleCsv'
  | 'exportGlb'
  | 'printBlueprint'
  | 'exportSvg'
  | 'exportDxf'
  | 'arView'
  | 'printToScale'
  | 'shareLink'
  // The plan
  | 'measure'
  | 'pinnedDimensions'
  | 'floorPlanTracing'
  // The catalogue
  | 'cctv'
  | 'wifi'
  // The electrical layer (#1112): its fittings and the plan layer
  | 'electrical';

/** Who gets a tool: everyone, or the professional set (home builder, or game mode with every tool). */
export type ToolAudience = 'everyone' | 'professional';

/** The table: every tool once (the type makes a missing one a compile error). */
export const MODE_TOOLS: Readonly<Record<ModeTool, ToolAudience>> = {
  exportJson: 'everyone',
  importFile: 'everyone',
  inventoryCsv: 'professional',
  scheduleCsv: 'professional',
  exportGlb: 'professional',
  printBlueprint: 'professional',
  exportSvg: 'professional',
  exportDxf: 'professional',
  arView: 'everyone',
  printToScale: 'professional',
  shareLink: 'everyone',
  measure: 'everyone',
  pinnedDimensions: 'professional',
  floorPlanTracing: 'professional',
  cctv: 'professional',
  wifi: 'professional',
  electrical: 'professional',
};

/** Every tool, in the table's order. */
export const MODE_TOOL_KEYS: readonly ModeTool[] = Object.keys(MODE_TOOLS) as ModeTool[];

/**
 * Whether a tool shows. `mode` null (a first visit before the choice) is the
 * free builder. `allTools`: game mode's "show every tool" switch.
 */
export function toolShown(tool: ModeTool, mode: AppMode | null, allTools: boolean): boolean {
  if (mode !== 'game' || allTools) return true;
  return Object.hasOwn(MODE_TOOLS, tool) && MODE_TOOLS[tool] === 'everyone';
}

/** The catalogue tool an entry belongs to, if it is one of the left-out ones. */
export function catalogTool(item: Pick<CatalogItem, 'category' | 'type' | 'isWiFiAccessPoint'>): ModeTool | null {
  if (item.category === 'security' || item.type === 'security-camera') return 'cctv';
  if (item.isWiFiAccessPoint === true) return 'wifi';
  if (isElectricalFitting(item.type)) return 'electrical';
  return null;
}

/** Whether a catalogue entry shows (CCTV cameras, Wi-Fi points and the electrical fittings are professional). */
export function catalogItemShown(item: Pick<CatalogItem, 'category' | 'type' | 'isWiFiAccessPoint'>, mode: AppMode | null, allTools: boolean): boolean {
  const tool = catalogTool(item);
  return tool === null || toolShown(tool, mode, allTools);
}

/**
 * Whether an achievement is listed (#1134): one whose tool the mode leaves
 * out can't be earned there, so it is hidden, unless it was earned already.
 */
export function achievementShown(achievement: { readonly tool?: ModeTool }, earned: boolean, mode: AppMode | null, allTools: boolean): boolean {
  return earned || achievement.tool === undefined || toolShown(achievement.tool, mode, allTools);
}

/** Whether a catalogue category or Build Tools tile shows: the security cameras' is professional. */
export function categoryShown(category: string, mode: AppMode | null, allTools: boolean): boolean {
  return category !== 'security' || toolShown('cctv', mode, allTools);
}
