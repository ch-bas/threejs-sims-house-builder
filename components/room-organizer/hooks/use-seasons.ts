import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useEditorView } from '../contexts/editor-view-context';
import { type GardenLook, type Season, foliageOfType, passedMidnight, pickDayWeather } from '../lib/seasons';
import { applyOutdoorSeason } from '../three/outdoor';
import { gardenLooks, setGardenSeason, subscribeGardenLooks } from './garden-store';
import { useHouseSeason } from './use-house-season';
import type { EditorViewStore } from './editor-view-store';
import type { FurnitureItem, SunSite } from '../lib/types';
import type * as ThreeNS from 'three';

/** How the furniture effect draws each garden piece now; `key` changes whenever any look does. */
export interface GardenLooks {
  key: string;
  lookOf(item: Pick<FurnitureItem, 'id' | 'type'>): GardenLook | undefined;
}

/**
 * The garden pieces' looks: the catalogue's trees and hedges in the house's
 * season (#1121), and in EXPLORE the plants as they grow, wilt and ripen
 * (#1122). Build and Buy show every plant at its catalogue size, the box
 * that collides and that the plan draws.
 */
export function useGardenLooks(sunSite: SunSite | undefined): GardenLooks {
  const { season } = useHouseSeason(sunSite);
  const living = useEditorView((state) => state.gameMode === 'live');
  const growing = useSyncExternalStore(subscribeGardenLooks, gardenLooks, gardenLooks);
  return useMemo(
    () => ({
      key: `${season ?? ''}|${living ? JSON.stringify([...growing]) : ''}`,
      lookOf: (item) => {
        const grown = living ? growing.get(item.id) : undefined;
        // No season (no site, the device switch off): the catalogue's own colours.
        const turns = season !== null && foliageOfType(item.type) !== null;
        if (!grown && !turns) return undefined;
        return { ...(turns && season ? { season } : {}), ...grown };
      },
    }),
    [season, living, growing]
  );
}

export interface UseSeasonSceneOptions {
  viewStore: EditorViewStore;
  sunSite: SunSite | undefined;
  /** The 3D scene is built and shown. */
  enabled: boolean;
  sceneRef: React.MutableRefObject<ThreeNS.Scene | null>;
  invalidate: () => void;
  requestShadowUpdate: () => void;
}

/**
 * The season in the scene (#1121): the lot's planting and lawn turn with
 * it (the catalogue's trees and hedges follow through the furniture
 * effect), and while the time cycle runs each new day draws its weather
 * from the season's odds. Colours only: no light and no new shader.
 */
export function useSeasonScene({ viewStore, sunSite, enabled, sceneRef, invalidate, requestShadowUpdate }: UseSeasonSceneOptions): Season | null {
  const { season } = useHouseSeason(sunSite);
  // The walkers build a snowman only in winter.
  useEffect(() => setGardenSeason(season), [season]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!enabled || !scene) return;
    if (applyOutdoorSeason(scene, season)) requestShadowUpdate();
    invalidate();
  }, [enabled, season, sceneRef, invalidate, requestShadowUpdate]);

  // A new day of the cycle brings the season's weather: snow only in
  // winter, rain most in autumn. Only in EXPLORE with the cycle running (a
  // slider drag or a preset past midnight is the player's own choice of
  // hour), only with a season, and never over a weather the player picked
  // this session: theirs stays.
  const seasonRef = useRef(season);
  seasonRef.current = season;
  useEffect(() => {
    let rolling = false;
    let picked = false;
    return viewStore.subscribe((state, previous) => {
      if (!rolling && state.view.weather !== previous.view.weather) picked = true;
      const season = seasonRef.current;
      if (picked || season === null || state.gameMode !== 'live' || !state.autoCycleLighting) return;
      if (!passedMidnight(previous.view.timeOfDay, state.view.timeOfDay)) return;
      const weather = pickDayWeather(season, Math.random);
      if (weather === state.view.weather) return;
      rolling = true;
      try {
        state.actions.setView((view) => ({ ...view, weather }));
      } finally {
        rolling = false;
      }
    });
  }, [viewStore]);
  return season;
}
