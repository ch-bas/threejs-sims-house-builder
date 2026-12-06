import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MIN_LIGHT_ELEVATION, stylisedHour, sunDay, sunPosition } from '../lib/solar';
import { addLights, applyTimeOfDay, computeNightSky, computeSiteNightSky, computeSiteSkyProfile, computeSkyProfile } from './lighting';
import type { SunSite, Weather } from '../lib/types';
import type * as ThreeNS from 'three';

const LONDON_JUNE: SunSite = { latitude: 51.5, bearing: 0, day: 172 };
const HOURS = Array.from({ length: 97 }, (_, i) => i / 4);
const WEATHERS: Weather[] = ['clear', 'rain', 'snow'];

function sunLight(scene: ThreeNS.Scene): ThreeNS.DirectionalLight {
  return scene.children.find((obj) => (obj as ThreeNS.DirectionalLight).isDirectionalLight) as ThreeNS.DirectionalLight;
}

/** What the lights of a scene are, after `applyTimeOfDay`: every number that reaches a shader. */
function lightState(scene: ThreeNS.Scene): unknown[] {
  const state: unknown[] = [scene.environmentIntensity];
  scene.traverse((obj) => {
    const light = obj as ThreeNS.Light;
    if (!light.isLight) return;
    state.push(light.type, light.intensity, light.color.getHex(), light.position.toArray(), light.visible);
    const directional = light as ThreeNS.DirectionalLight;
    if (directional.isDirectionalLight) {
      const camera = directional.shadow.camera;
      state.push(directional.target.position.toArray(), camera.left, camera.right, camera.top, camera.bottom, camera.near, camera.far, directional.shadow.normalBias);
    }
  });
  return state;
}

/** A 2D context that draws nothing: the sky's moon and glow textures are canvases. */
function fakeContext(): unknown {
  return new Proxy({}, {
    get: (_target, key) => (key === 'createRadialGradient' || key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}),
    set: () => true,
  });
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: fakeContext }) });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe('true sun in the lighting (#1106)', () => {
  it('leaves the stylised profile untouched without a site', () => {
    for (const weather of WEATHERS) {
      for (const hour of HOURS) {
        expect(computeSiteSkyProfile(hour, weather, null)).toEqual(computeSkyProfile(hour, weather));
        expect(computeSiteNightSky(hour, null)).toEqual(computeNightSky(hour));
      }
    }
  });

  it('drives the scene lights exactly as before when the site is absent', () => {
    const before = new THREE.Scene();
    const after = new THREE.Scene();
    addLights(THREE, before);
    addLights(THREE, after);
    for (const hour of [0, 5.75, 6, 9.5, 12, 17, 18.25, 21.5]) {
      applyTimeOfDay(THREE, before, hour, 'clear');
      applyTimeOfDay(THREE, after, hour, 'clear', undefined, null);
      expect(lightState(after)).toEqual(lightState(before));
    }
  });

  it('turns the light to the true sun by day', () => {
    const profile = computeSiteSkyProfile(9, 'clear', LONDON_JUNE);
    const place = sunPosition(LONDON_JUNE.latitude, LONDON_JUNE.day, 9);
    const [x, y, z] = profile.sun.position;
    const length = Math.hypot(x, y, z);
    expect(x / length).toBeCloseTo(place.direction[0], 6);
    expect(y / length).toBeCloseTo(place.direction[1], 6);
    expect(z / length).toBeCloseTo(place.direction[2], 6);
    // Morning: east, which is +X with the street facing north.
    expect(x).toBeGreaterThan(0);
    expect(profile.twilight).toBe(0);
  });

  it('is night when the sun is below the horizon, and day at 21:00 in a London June until it sets', () => {
    const { sunset } = sunDay(LONDON_JUNE.latitude, LONDON_JUNE.day);
    expect(sunset).not.toBeNull();
    expect(computeSiteSkyProfile((sunset ?? 0) - 0.25, 'clear', LONDON_JUNE).twilight).toBe(0);
    // The stylised sun would be gone at 18:30; the true one is still up.
    expect(computeSkyProfile(18.5).twilight).toBeGreaterThan(0);
    expect(computeSiteSkyProfile(18.5, 'clear', LONDON_JUNE).twilight).toBe(0);
    const winter: SunSite = { latitude: 51.5, bearing: 0, day: 355 };
    const evening = computeSiteSkyProfile(19, 'clear', winter);
    expect(evening.twilight).toBe(1);
    expect(evening.lamps).toBe(1);
  });

  it('keeps a polar night dark at noon and a midnight sun lit at midnight', () => {
    // At 80° the December noon sun is 13° down: a nautical twilight.
    expect(computeSiteSkyProfile(12, 'clear', { latitude: 80, bearing: 0, day: 355 }).twilight).toBeGreaterThan(0.5);
    expect(computeSiteSkyProfile(12, 'clear', { latitude: 88, bearing: 0, day: 355 }).twilight).toBe(1);
    const midnightSun = computeSiteSkyProfile(0, 'clear', { latitude: 80, bearing: 0, day: 172 });
    expect(midnightSun.twilight).toBe(0);
    expect(midnightSun.sun.position[1]).toBeGreaterThan(0);
  });

  it('holds the shadow light no lower than the stylised arc ever went', () => {
    const elevation = ([x, y, z]: readonly [number, number, number]) => (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI;
    // The old arc's lowest light, over the hours the sun (not the moon) lights the lot.
    const lowest = Math.min(...HOURS.filter((hour) => hour >= 6 && hour <= 19.5).map((hour) => elevation(computeSkyProfile(hour).sun.position)));
    expect(MIN_LIGHT_ELEVATION).toBeCloseTo(lowest, 6);
    for (const hour of HOURS) {
      const profile = computeSiteSkyProfile(hour, 'clear', { latitude: 60, bearing: 30, day: 355 });
      if (profile.sun.color === computeSkyProfile(0).sun.color) continue;
      expect(elevation(profile.sun.position), `hour ${hour}`).toBeGreaterThanOrEqual(MIN_LIGHT_ELEVATION - 1e-9);
    }
    // The disc keeps the true sun: at 60° N in December it is never 21.8° up.
    const disc = computeSiteSkyProfile(12, 'clear', { latitude: 60, bearing: 30, day: 355 }).sunDisc;
    expect(elevation(disc)).toBeLessThan(10);
  });

  it('never lights from under the ground', () => {
    for (const hour of HOURS) {
      const profile = computeSiteSkyProfile(hour, 'clear', { latitude: 60, bearing: 45, day: 100 });
      expect(profile.sun.position[1], `hour ${hour}`).toBeGreaterThan(0);
    }
  });

  it('adds and removes no light (the shader programs stay the same)', () => {
    const scene = new THREE.Scene();
    addLights(THREE, scene);
    const count = () => {
      let lights = 0;
      scene.traverse((obj) => {
        if ((obj as ThreeNS.Light).isLight) lights++;
      });
      return lights;
    };
    const before = count();
    for (const hour of [3, 12, 22]) applyTimeOfDay(THREE, scene, hour, 'clear', undefined, LONDON_JUNE);
    expect(count()).toBe(before);
    expect(sunLight(scene).castShadow).toBe(true);
  });

  it('maps the true sun onto the stylised day', () => {
    expect(stylisedHour(0, 79, 12)).toBeGreaterThan(11.5);
  });
});
