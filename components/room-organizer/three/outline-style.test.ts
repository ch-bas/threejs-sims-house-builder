import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONTACT_PLANE_GAP } from './contact-shadow';
import { builtLook, COLLISION_PLATE_LIFT, collisionPlate, outlineLooks, outlineMaterial, plateFits, rememberLooks, setDragMarks, type OutlineState } from './outline-style';

const state = (patch: Partial<OutlineState>): OutlineState => ({ primary: false, extra: false, highlighted: false, collision: false, marks: true, ...patch });
const look = (patch: Partial<OutlineState>) => {
  const looks = outlineLooks(state(patch));
  return looks ? builtLook(looks) : null;
};

describe('outlineLooks (#1182)', () => {
  it('keeps the selection colours and dashes every collision', () => {
    expect(look({ primary: true })).toEqual({ accent: 0x00ff00, dashed: false });
    expect(look({ primary: true, collision: true })).toEqual({ accent: 0xff6666, dashed: true });
    expect(look({ extra: true })).toEqual({ accent: 0x42a5f5, dashed: false });
    expect(look({ extra: true, collision: true })).toEqual({ accent: 0x42a5f5, dashed: true });
    expect(look({ highlighted: true })).toEqual({ accent: 0xfacc15, dashed: false });
    expect(look({ collision: true })).toEqual({ accent: 0xef4444, dashed: true });
  });

  it('outlines nothing that is neither selected, highlighted nor colliding', () => {
    expect(outlineLooks(state({}))).toBeNull();
  });

  it('shows no collision marks in a photo, EXPLORE, the walkthrough or a tour', () => {
    expect(outlineLooks(state({ collision: true, marks: false }))).toBeNull();
    // A selection keeps today's look there: pink, solid.
    expect(look({ primary: true, collision: true, marks: false })).toEqual({ accent: 0xff6666, dashed: false });
  });

  it('knows both looks, for a drag to switch between them', () => {
    expect(outlineLooks(state({ primary: true }))).toEqual({
      clear: { accent: 0x00ff00, dashed: false },
      colliding: { accent: 0xff6666, dashed: true },
      collision: false,
    });
    expect(outlineLooks(state({ collision: true }))!.clear).toBeNull();
  });
});

describe('the collision plate', () => {
  it('stands clear of the contact shadow and a rug’s top (17 mm)', () => {
    expect(COLLISION_PLATE_LIFT).toBeGreaterThan(CONTACT_PLANE_GAP);
    expect(COLLISION_PLATE_LIFT).toBeGreaterThan(0.017);
  });

  it('fits only under a floor-standing item off sloped ground', () => {
    expect(plateFits(0, false)).toBe(true);
    expect(plateFits(0.8, false)).toBe(false);
    expect(plateFits(0, true)).toBe(false);
  });

  it('needs a footprint and a 2D canvas', () => {
    expect(collisionPlate(THREE, 0, 1)).toBeNull();
    // Node has no document: the plate needs a canvas to draw its stripes.
    expect(collisionPlate(THREE, 1, 1)).toBeNull();
  });
});

describe('outlineMaterial and setDragMarks', () => {
  it('draws a clear outline solid (no gap) and a colliding one dashed', () => {
    const solid = outlineMaterial(THREE, { accent: 0x00ff00, dashed: false });
    const dashed = outlineMaterial(THREE, { accent: 0xef4444, dashed: true });
    expect(solid).toBeInstanceOf(THREE.LineDashedMaterial);
    expect(solid.gapSize).toBe(0);
    expect(dashed.gapSize).toBeGreaterThan(0);
    solid.dispose();
    dashed.dispose();
  });

  it('switches the dragged item’s marks live and puts the built ones back', () => {
    const looks = outlineLooks(state({ primary: true }))!;
    const outline = new THREE.LineSegments(new THREE.BufferGeometry(), outlineMaterial(THREE, builtLook(looks)!));
    outline.userData.type = 'selection-outline';
    const plate = new THREE.Mesh();
    plate.userData.type = 'collision-plate';
    plate.visible = false;
    outline.add(plate);
    rememberLooks(outline, looks);
    const group = new THREE.Group();
    group.add(outline);
    const material = outline.material as THREE.LineDashedMaterial;

    setDragMarks(group, true);
    expect(material.color.getHex()).toBe(0xff6666);
    expect(material.gapSize).toBeGreaterThan(0);
    expect(plate.visible).toBe(true);

    setDragMarks(group, false);
    expect(material.color.getHex()).toBe(0x00ff00);
    expect(material.gapSize).toBe(0);
    expect(plate.visible).toBe(false);

    setDragMarks(group, true);
    setDragMarks(group, null);
    expect(material.color.getHex()).toBe(0x00ff00);
    expect(plate.visible).toBe(false);
    expect(outline.visible).toBe(true);
  });

  it('hides a collision-only outline while the drag is clear', () => {
    const looks = outlineLooks(state({ collision: true }))!;
    const outline = new THREE.LineSegments(new THREE.BufferGeometry(), outlineMaterial(THREE, builtLook(looks)!));
    outline.userData.type = 'selection-outline';
    rememberLooks(outline, looks);
    const group = new THREE.Group();
    group.add(outline);
    setDragMarks(group, false);
    expect(outline.visible).toBe(false);
    setDragMarks(group, null);
    expect(outline.visible).toBe(true);
  });

  it('leaves a group without an outline alone', () => {
    expect(() => setDragMarks(new THREE.Group(), true)).not.toThrow();
  });
});
