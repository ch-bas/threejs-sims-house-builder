import { describe, expect, it } from 'vitest';
import { FURNITURE_CATALOG } from '../constants';
import { isElectricalFitting } from '../electrical-types';
import { BUILD_TOOLS } from '../modes';
import { ACHIEVEMENTS } from '../achievements';
import { achievementShown, catalogItemShown, categoryShown, MODE_TOOL_KEYS, MODE_TOOLS, toolShown } from './mode-tools';
import type { CatalogItem } from '../types';

describe('mode tools table (#1028)', () => {
  it('home builder and a first visit show every tool', () => {
    for (const tool of MODE_TOOL_KEYS) {
      expect(toolShown(tool, 'home', false)).toBe(true);
      expect(toolShown(tool, null, false)).toBe(true);
    }
  });

  it('game mode leaves the professional tools out', () => {
    const hidden = MODE_TOOL_KEYS.filter((tool) => !toolShown(tool, 'game', false));
    expect(hidden).toEqual(
      expect.arrayContaining(['exportDxf', 'exportSvg', 'printToScale', 'pinnedDimensions', 'cctv', 'wifi', 'floorPlanTracing'])
    );
    // The player keeps saving, sharing, AR and the distance tool.
    for (const tool of ['exportJson', 'importFile', 'shareLink', 'arView', 'measure'] as const) {
      expect(toolShown(tool, 'game', false)).toBe(true);
    }
    expect(hidden.every((tool) => MODE_TOOLS[tool] === 'professional')).toBe(true);
  });

  it('"show every tool" brings them all back in game mode', () => {
    for (const tool of MODE_TOOL_KEYS) expect(toolShown(tool, 'game', true)).toBe(true);
  });

  it('an unknown tool name never shows in game mode', () => {
    expect(toolShown('constructor' as never, 'game', false)).toBe(false);
  });

  it('the catalogue: cameras, Wi-Fi points and electrical fittings are professional, the rest is everyone’s', () => {
    const hidden: readonly CatalogItem[] = FURNITURE_CATALOG.filter((item) => !catalogItemShown(item, 'game', false));
    expect(hidden.length).toBeGreaterThan(0);
    for (const item of hidden) expect(item.category === 'security' || item.isWiFiAccessPoint === true || isElectricalFitting(item.type)).toBe(true);
    // The electrical layer (#1112): every fitting steps aside in game mode.
    expect(hidden.filter((item) => isElectricalFitting(item.type)).map((item) => item.type).sort()).toEqual(['ceiling-light', 'double-socket', 'light-switch', 'socket']);
    expect(FURNITURE_CATALOG.every((item) => catalogItemShown(item, 'home', false))).toBe(true);
    expect(FURNITURE_CATALOG.every((item) => catalogItemShown(item, 'game', true))).toBe(true);
  });

  it('the Build Tools tiles: only the cameras step aside', () => {
    expect(BUILD_TOOLS.filter((key) => !categoryShown(key, 'game', false))).toEqual(['security']);
    expect(BUILD_TOOLS.every((key) => categoryShown(key, 'home', false))).toBe(true);
  });

  it('hides an achievement whose tool the mode leaves out, unless it was earned (#1134)', () => {
    const wifi = ACHIEVEMENTS.find((achievement) => achievement.id === 'wifi-everywhere')!;
    expect(wifi.tool).toBe('wifi');
    expect(achievementShown(wifi, false, 'game', false)).toBe(false);
    expect(achievementShown(wifi, true, 'game', false)).toBe(true);
    expect(achievementShown(wifi, false, 'game', true)).toBe(true);
    expect(achievementShown(wifi, false, 'home', false)).toBe(true);
    // Every listed goal in game mode can be earned there: no hidden tool behind it.
    const listed = ACHIEVEMENTS.filter((achievement) => achievementShown(achievement, false, 'game', false));
    expect(listed.map((achievement) => achievement.id)).not.toContain('wifi-everywhere');
    expect(listed).toHaveLength(ACHIEVEMENTS.length - 1);
  });
});
