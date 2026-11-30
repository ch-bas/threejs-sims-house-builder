import { describe, expect, it } from 'vitest';
import { isOcclusionOverlay, isOcclusionOverlayMaterial, markOcclusionOverlay, markOcclusionOverlayMaterial } from './occlusion-overlays';

describe('occlusion overlays (#760)', () => {
  it('covers a tagged object and everything under it, nothing else', () => {
    const ghost = markOcclusionOverlay({ parent: null });
    const part = { parent: { parent: ghost } };
    const sky = { parent: null };
    expect(isOcclusionOverlay(ghost)).toBe(true);
    expect(isOcclusionOverlay(part)).toBe(true);
    expect(isOcclusionOverlay(sky)).toBe(false);
    expect(isOcclusionOverlay(null)).toBe(false);
  });

  it('tags glass by material', () => {
    const glass = markOcclusionOverlayMaterial({});
    expect(isOcclusionOverlayMaterial(glass)).toBe(true);
    expect(isOcclusionOverlayMaterial({})).toBe(false);
    expect(isOcclusionOverlayMaterial(undefined)).toBe(false);
  });
});

describe('overlays tagged where they are made (#760)', () => {
  it('tags wall handles, the measurement and signal rings', async () => {
    const THREE = await import('three');
    const { addWallHandles } = await import('./interior-walls');
    const { renderMeasurement } = await import('./measurement');
    const { addSignalOverlays } = await import('./signal-overlay');
    const scene = new THREE.Scene();
    addWallHandles(THREE, scene, { id: 'w', x1: 0, z1: 0, x2: 2, z2: 0 }, 0);
    renderMeasurement(THREE, scene, [{ x: 0, z: 0 }, { x: 1, z: 1 }]);
    addSignalOverlays(THREE, scene, [{ id: 'ap', type: 'wifi', category: 'electronics', name: 'AP', width: 0.2, depth: 0.2, height: 0.05, color: '#fff', icon: 'W', price: 1, position: { x: 0, z: 0 }, rotation: 0, signalRange: 5, isWiFiAccessPoint: true }]);
    // 2 handles + 2 measurement points + the line + 3 rings.
    expect(scene.children).toHaveLength(8);
    for (const child of scene.children) expect(isOcclusionOverlay(child)).toBe(true);
  });
});
