import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { collisionPlate, outlineMaterial, outlineStyle } from './outline-style';

const state = (patch: Partial<Parameters<typeof outlineStyle>[0]>) => ({ primary: false, extra: false, highlighted: false, collision: false, ...patch });

describe('outlineStyle (#1182)', () => {
  it('keeps the selection colours and dashes every collision', () => {
    expect(outlineStyle(state({ primary: true }))).toEqual({ accent: 0x00ff00, dashed: false });
    expect(outlineStyle(state({ primary: true, collision: true }))).toEqual({ accent: 0xff6666, dashed: true });
    expect(outlineStyle(state({ extra: true }))).toEqual({ accent: 0x42a5f5, dashed: false });
    expect(outlineStyle(state({ extra: true, collision: true }))).toEqual({ accent: 0x42a5f5, dashed: true });
    expect(outlineStyle(state({ highlighted: true }))).toEqual({ accent: 0xfacc15, dashed: false });
    expect(outlineStyle(state({ collision: true }))).toEqual({ accent: 0xef4444, dashed: true });
  });

  it('outlines nothing that is neither selected, highlighted nor colliding', () => {
    expect(outlineStyle(state({}))).toBeNull();
  });

  it('builds a dashed material only for a dashed outline', () => {
    const dashed = outlineMaterial(THREE, { accent: 0xef4444, dashed: true });
    const plain = outlineMaterial(THREE, { accent: 0x00ff00, dashed: false });
    expect(dashed).toBeInstanceOf(THREE.LineDashedMaterial);
    expect(plain).toBeInstanceOf(THREE.LineBasicMaterial);
    expect(plain).not.toBeInstanceOf(THREE.LineDashedMaterial);
    dashed.dispose();
    plain.dispose();
  });

  it('puts no plate under a hung item, nor where there is no 2D canvas', () => {
    expect(collisionPlate(THREE, 1, 1, 0.8)).toBeNull();
    expect(collisionPlate(THREE, 0, 1, 0)).toBeNull();
    // Node has no document: the plate needs a canvas to draw its stripes.
    expect(collisionPlate(THREE, 1, 1, 0)).toBeNull();
  });
});
