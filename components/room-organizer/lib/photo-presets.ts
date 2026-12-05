/**
 * Shot presets for photo mode (#912, after #626): a camera preset with a
 * chosen hour and weather, set in one tap. The hour and weather are view
 * settings, never the house: a preset edits nothing, and photo mode puts
 * the scene's own hour, weather and clock back as it ends. No React and no
 * Three.js; loaded with the shutter.
 */

import { weatherLabel } from './i18n/names';
import { sunDay } from './solar';
import type { CameraPreset, SunSite, Weather } from './types';

export interface ShotPreset {
  id: string;
  /** English; shown through `shotPresetLabel(id)` (`lib/i18n/names.ts`). */
  label: string;
  /** One of the editor's camera presets (`use-camera-presets`). */
  camera: CameraPreset;
  /** The scene's hour, [0, 24). Sunrise is 06:00 and sunset 18:00 (three/lighting); a true-sun site moves some (`shotHour`). */
  hour: number;
  weather: Weather;
}

/** The shots on offer, in the order the shutter lists them. */
export const SHOT_PRESETS: readonly ShotPreset[] = [
  { id: 'morning', label: 'Morning', camera: 'corner', hour: 8, weather: 'clear' },
  { id: 'midday', label: 'Midday', camera: 'iso', hour: 12.5, weather: 'clear' },
  // An hour before sunset: low, warm light across the front.
  { id: 'golden', label: 'Golden hour', camera: 'front', hour: 17, weather: 'clear' },
  // After dark, the lamps lit.
  { id: 'night', label: 'Night', camera: 'front', hour: 21.5, weather: 'clear' },
  { id: 'rain', label: 'Rainy day', camera: 'corner', hour: 14, weather: 'rain' },
  { id: 'snow', label: 'Snowy day', camera: 'iso', hour: 11, weather: 'snow' },
];

/** What a shot sets in the scene, and what photo mode puts back as it ends. */
export interface ShotConditions {
  hour: number;
  weather: Weather;
  /** The day–night clock (auto-cycle): stopped by a preset, so its hour holds. */
  autoCycle: boolean;
}

/** "07:30": a scene hour as a clock reads it. */
export function sceneHourLabel(hour: number): string {
  const minutes = Math.floor((((hour % 24) + 24) % 24) * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "17:00 · Clear": a photo's or a preset's hour and weather (anything unknown reads Clear). */
export function sceneLabel(hour: number, weather: string): string {
  return `${sceneHourLabel(hour)} · ${weatherLabel(weather)}`;
}

/** The conditions `preset` sets: its hour (`shotHour`) and weather, the clock stopped. */
export function presetConditions(preset: Pick<ShotPreset, 'hour' | 'weather'> & { id?: string }, site: SunSite | null = null): ShotConditions {
  return { hour: shotHour(preset, site), weather: preset.weather, autoCycle: false };
}

/**
 * A preset's hour for a house with a true-sun site (#1106): the golden hour
 * an hour before the true sunset, the morning two hours after the true
 * sunrise, the night two hours past sunset (at 21:30 at the earliest). No
 * site, a day the sun doesn't rise or set, or any other preset: its own hour.
 */
export function shotHour(preset: Pick<ShotPreset, 'hour'> & { id?: string }, site: SunSite | null): number {
  if (!site) return preset.hour;
  const { sunrise, sunset } = sunDay(site.latitude, site.day);
  if (sunrise === null || sunset === null) return preset.hour;
  const quarter = (hour: number) => Math.round(hour * 4) / 4;
  switch (preset.id) {
    case 'golden':
      return quarter(sunset - 1);
    case 'morning':
      return quarter(sunrise + 2);
    case 'night':
      return Math.min(23.75, quarter(Math.max(preset.hour, sunset + 2)));
    default:
      return preset.hour;
  }
}