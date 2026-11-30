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
