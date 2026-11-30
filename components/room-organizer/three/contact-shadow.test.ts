// @vitest-environment jsdom
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { measureCpu } from '../lib/__testfixtures__/cpu-time';
import { buildContactShadow, CONTACT_PLANE_GAP, CONTACT_SHADOW_TAG, contactCanvasSize, createFigureContacts, DESKTOP_DENSITY, detachFigureContact, FIGURE_CONTACT_GAP, groundFigureContact, liftContactPatches, paintContactPlan, paintFigureContact, PHONE_DENSITY, removeContactShadows } from './contact-shadow';
import type { ContactPlan } from '../lib/contact-shadow';

const plan = (over: Partial<ContactPlan> = {}): ContactPlan => ({
  storey: 0,
  floorY: 3,
  width: 10,
  depth: 8,
  walls: [{ x1: -5, z1: -4, x2: 5, z2: -4 }],
  doors: [{ x: 0, z: -4, width: 1, depth: 0.7, rotation: 0 }],
  blobs: [
    { id: 'sofa', x: 0, z: 0, width: 2, depth: 1, rotation: 0, raised: false },
    { id: 'table', x: 2, z: 2, width: 1, depth: 1, rotation: 0, raised: true },
  ],
  holes: [{ x: -3, z: 2, width: 1, depth: 2, rotation: 0 }],
  ...over,
});

/** A 2D context that records calls with the composite mode each ran in. */
function recorder() {
  const calls: string[] = [];
  const ctx = {
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    shadowBlur: 0,
    shadowColor: '',
    shadowOffsetX: 0,
    clearRect: () => calls.push('clear'),
    beginPath: () => {},
    moveTo: (x: number) => calls.push(`move:${Math.round(x)}`),
    lineTo: () => {},
    closePath: () => {},
    fill: () => calls.push(`fill:${ctx.globalCompositeOperation}:${ctx.shadowBlur}`),
    stroke: () => calls.push(`stroke:${ctx.globalCompositeOperation}`),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('contactCanvasSize (#754)', () => {
  it('uses the density asked for', () => {
    expect(contactCanvasSize(12, 10, DESKTOP_DENSITY)).toMatchObject({ width: 768, height: 640, scale: 64 });
    expect(contactCanvasSize(12, 10, PHONE_DENSITY)).toMatchObject({ width: 384, height: 320, scale: 32 });
  });

  it.each([[60, 40], [32, 32], [40, 6]])('keeps a %i × %i m storey within its budget', (width, depth) => {
    for (const density of [DESKTOP_DENSITY, PHONE_DENSITY]) {
      const size = contactCanvasSize(width, depth, density);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(density.maxSide + 1);
      expect(size.width * size.height).toBeLessThanOrEqual(density.maxPixels * 1.01);
      expect(size.scale).toBeLessThan(density.pixelsPerMetre);
    }
  });

  it('gives a phone at most 2 MB of canvas a storey', () => {
    const size = contactCanvasSize(40, 40, PHONE_DENSITY);
    expect(size.width * size.height * 4).toBeLessThanOrEqual(2 * 1024 * 1024 * 1.01);
  });
});

describe('paintContactPlan (#754)', () => {
  const size = contactCanvasSize(10, 8, DESKTOP_DENSITY);
  const filled = (calls: string[], mode: string) => calls.filter((call) => call.startsWith(`fill:${mode}`));

  it('wipes doors after the walls, before the furniture, and holes last', () => {
    const { ctx, calls } = recorder();
    paintContactPlan(ctx, plan(), size);
    const kinds = calls.filter((call) => !call.startsWith('move'));
    expect(kinds[0]).toBe('stroke:source-over');
    expect(kinds[1]).toMatch(/^fill:destination-out/);
    expect(kinds.at(-1)).toMatch(/^fill:destination-out/);
    expect(filled(calls, 'destination-out')).toHaveLength(2);
  });

  it('gives a solid item a tight core and a raised one only the wide patch', () => {
    const { ctx, calls } = recorder();
    paintContactPlan(ctx, plan({ walls: [], doors: [], holes: [] }), size);
    const blurs = filled(calls, 'source-over').map((call) => Number(call.split(':')[2]));
    expect(blurs).toHaveLength(3);
    expect(Math.min(...blurs)).toBeLessThan(Math.max(...blurs));
    expect(blurs.at(-1)).toBeGreaterThan(blurs[1]!);
  });

  it('paints a placed person a small patch, softer than a sofa (#670)', () => {
    const { ctx, calls } = recorder();
    const person = { id: 'p', x: 0, z: 0, width: 0.3, depth: 0.2, rotation: 0, raised: false, figure: true as const };
    paintContactPlan(ctx, plan({ walls: [], doors: [], holes: [], blobs: [person] }), size);
    const blurs = filled(calls, 'source-over').map((call) => Number(call.split(':')[2]));
    expect(blurs).toHaveLength(2);
    // Tighter than the solid layers (0.5 m and 0.16 m of blur).
    expect(Math.max(...blurs)).toBeLessThan(0.5 * size.scale);
  });

  // The intent is no blow-up (about 1 ms of CPU today); measured in CPU
  // time so a busy machine can't fail it (#733).
  it('stays quick on a 150-item floor', () => {
    const blobs = Array.from({ length: 150 }, (_, i) => ({ id: `${i}`, x: i % 10, z: i % 7, width: 1, depth: 1, rotation: 0.3, raised: i % 2 === 0 }));
    const { ctx } = recorder();
    const { cpuMs } = measureCpu(() => paintContactPlan(ctx, plan({ blobs }), size));
    expect(cpuMs).toBeLessThan(50);
  });
});

describe('buildContactShadow (#754)', () => {
  const stubCanvas = () => {
    const { ctx } = recorder();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  };

  it('lies flat just over the storey floor and never catches a pointer ray', () => {
    stubCanvas();
    const mesh = buildContactShadow(THREE, plan())!;
    expect(mesh.position.y).toBeCloseTo(3 + CONTACT_PLANE_GAP, 6);
    expect(mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 6);
    expect(mesh.castShadow).toBe(false);
    const hits: THREE.Intersection[] = [];
    mesh.raycast(new THREE.Raycaster(), hits);
    expect(hits).toEqual([]);
  });

  it('writes no depth, so it cannot hide what stands in it', () => {
    stubCanvas();
    const material = buildContactShadow(THREE, plan())!.material as THREE.MeshBasicMaterial;
    expect(material.depthWrite).toBe(false);
    expect(material.transparent).toBe(true);
  });

  it('repaints without a held item, once, and puts it back', () => {
    const { ctx, calls } = recorder();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    const scene = new THREE.Scene();
    const mesh = buildContactShadow(THREE, plan({ walls: [], doors: [], holes: [] }))!;
    scene.add(mesh);
    const map = (mesh.material as THREE.MeshBasicMaterial).map!;
    const version = map.version;
    calls.length = 0;
    liftContactPatches(scene, 0, new Set(['sofa']));
    expect(calls[0]).toBe('clear');
    // The table's one layer; the sofa's two are gone.
    expect(calls.filter((call) => call.startsWith('fill:source-over'))).toHaveLength(1);
    expect(map.version).toBeGreaterThan(version);
    calls.length = 0;
    liftContactPatches(scene, 0, new Set());
    expect(calls.filter((call) => call.startsWith('fill:source-over'))).toHaveLength(3);
  });

  it('paints a dropped item back where it landed', () => {
    const { ctx, calls } = recorder();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    const scene = new THREE.Scene();
    const mesh = buildContactShadow(THREE, plan({ walls: [], doors: [], holes: [], blobs: [plan().blobs[0]!] }))!;
    scene.add(mesh);
    liftContactPatches(scene, 0, new Set(['sofa']));
    calls.length = 0;
    liftContactPatches(scene, 0, new Set(), new Map([['sofa', { x: 3, z: 0 }]]));
    // The sofa's first corner, 1 m left of its centre, now at x = 2 m: 2 × 64 + 320 px.
    expect(calls.filter((call) => call.startsWith('move'))[0]).toBe(`move:${Math.round(2 * 64 + 320 - 16384)}`);
  });

  it('leaves another storey\'s map alone', () => {
    const { ctx, calls } = recorder();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    const scene = new THREE.Scene();
    scene.add(buildContactShadow(THREE, plan({ storey: 1 }))!);
    calls.length = 0;
    liftContactPatches(scene, 0, new Set(['sofa']));
    expect(calls).toEqual([]);
  });

  it('frees its texture when removed', () => {
    stubCanvas();
    const scene = new THREE.Scene();
    const mesh = buildContactShadow(THREE, plan())!;
    scene.add(mesh);
    const map = (mesh.material as THREE.MeshBasicMaterial).map!;
    const dispose = vi.fn();
    map.addEventListener('dispose', dispose);
    removeContactShadows(scene);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(scene.children.some((child) => child.userData.type === CONTACT_SHADOW_TAG)).toBe(false);
  });
});

describe('walker contact discs (#670)', () => {
  const THREE_RUNTIME = THREE as unknown as typeof import('./three-runtime');
  // The map tests above stub the canvas without a gradient.
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('paints a radial falloff, darkest at the centre and clear at the rim', () => {
    const stops: Array<[number, string]> = [];
    const ctx = {
      fillStyle: '' as unknown,
      createRadialGradient: () => ({ addColorStop: (at: number, colour: string) => stops.push([at, colour]) }),
      fillRect: vi.fn(),
    };
    paintFigureContact(ctx as unknown as Parameters<typeof paintFigureContact>[0], 64, 0.6);
    const alpha = (colour: string) => Number(/,([\d.]+)\)$/.exec(colour)![1]);
    expect(stops[0]).toEqual([0, 'rgba(0,0,0,0.600)']);
    expect(alpha(stops.at(-1)![1])).toBe(0);
    for (let i = 1; i < stops.length; i++) expect(alpha(stops[i]![1])).toBeLessThan(alpha(stops[i - 1]![1]));
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 64, 64);
  });

  it('keeps the disc on the ground while the walker is lifted or scaled', () => {
    const contacts = createFigureContacts(THREE_RUNTIME);
    const walker = new THREE.Group();
    walker.position.set(1, 3, 2);
    walker.scale.setScalar(0.96);
    contacts.attach(walker);
    const disc = walker.getObjectByName('figure-contact') as THREE.Mesh;
    const world = () => {
      walker.updateMatrixWorld(true);
      return disc.getWorldPosition(new THREE.Vector3());
    };
    expect(world().y).toBeCloseTo(3 + FIGURE_CONTACT_GAP, 6);
    // Into a seat 0.2 m higher than the clip's, then a stride's bob.
    walker.position.y = 3.2;
    groundFigureContact(walker, 3);
    expect(world().y).toBeCloseTo(3 + FIGURE_CONTACT_GAP, 6);
    expect(world().x).toBeCloseTo(1, 6);
    // Never a pointer target, never a caster.
    expect(disc.castShadow).toBe(false);
    const hits: THREE.Intersection[] = [];
    disc.raycast(new THREE.Raycaster(new THREE.Vector3(1, 5, 2), new THREE.Vector3(0, -1, 0)), hits);
    expect(hits).toHaveLength(0);
    contacts.dispose();
  });

  it('shares one geometry and material, and leaves them alone when a walker goes', () => {
    const contacts = createFigureContacts(THREE_RUNTIME);
    const a = new THREE.Group();
    const b = new THREE.Group();
    contacts.attach(a);
    contacts.attach(b);
    contacts.attach(a);
    expect(a.children).toHaveLength(1);
    const discA = a.children[0] as THREE.Mesh;
    const discB = b.children[0] as THREE.Mesh;
    expect(discA.geometry).toBe(discB.geometry);
    expect(discA.material).toBe(discB.material);
    const disposed = vi.fn();
    (discA.material as THREE.Material).addEventListener('dispose', disposed);
    detachFigureContact(a);
    expect(a.children).toHaveLength(0);
    // A detached walker no longer has a disc to ground.
    groundFigureContact(a, 0);
    expect(disposed).not.toHaveBeenCalled();
    contacts.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
  });
});
