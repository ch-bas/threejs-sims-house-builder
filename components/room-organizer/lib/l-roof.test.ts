import { describe, expect, it } from 'vitest';
import { footprintOutline, isInsideBuilding } from './footprint';
import { L_ROOF_FASCIA_DEPTH, L_ROOF_MITRE_GAP, L_ROOF_VERGE_THICKNESS, lRoofFaces, lRoofFascia, mitreReach, type LRoofFace } from './l-roof';
import { ROOF_EAVE_OVERHANG, lRoofWings, roofAsBuilt, ridgeAlongX, roofPeakHeight, roofPitchDegrees, type RoofWing } from './roof-shape';
import type { FootprintCorner, FootprintCutout, RoofSpec } from './types';

const o = ROOF_EAVE_OVERHANG;
const CORNERS: readonly FootprintCorner[] = ['nw', 'ne', 'sw', 'se'];

function building(corner: FootprintCorner, width = 10, height = 8, cut: Partial<FootprintCutout> = {}) {
  return { width, height, cutout: { corner, width: 4, depth: 3, ...cut } };
}

/** The wing's roof heights at a plan point: [bottom, top], or null off the wing. An independent reading of `RoofWing`. */
function wingSpan(wing: RoofWing, hip: boolean, x: number, z: number, main: RoofWing): [number, number] | null {
  const u = wing.axis === 'x' ? x : z;
  const v = wing.axis === 'x' ? z : x;
  const across = Math.abs(v - wing.ridgeAt);
  if (across > wing.halfSpan) return null;
  const k = wing.slope;
  if (hip) {
    const [a, b] = [wing.along[0] - o, wing.along[1] + o];
    if (u < a || u > b) return null;
    return [0, k * Math.min(wing.halfSpan - across, u - a, b - u)];
  }
  const top = wing.peak - k * across;
  const [a, b] = wing.along;
  if (wing.under && (v < wing.under.across[0] || v > wing.under.across[1])) {
    // Past the main gable walls the side wing keeps only what stands above the
    // main wing's slope on its side (there just a verge), from the valley out (#1143).
    const mainV = main.axis === 'x' ? z : x;
    const high = wing.along[1] > main.ridgeAt + 1e-9;
    const mainSlope = main.slope * (high ? main.ridgeAt + main.halfSpan - mainV : mainV - (main.ridgeAt - main.halfSpan));
    const bottom = Math.max(0, mainSlope);
    if (u >= a && u <= b && top > bottom) return [bottom, top];
  } else if (u >= a && u <= b) return [0, top];
  const verge = (wing.gableEnds[0] && u >= a - o && u < a) || (wing.gableEnds[1] && u > b && u <= b + o);
  return verge ? [Math.max(0, top - L_ROOF_VERGE_THICKNESS), top] : null;
}

function spansAt(wings: readonly RoofWing[], roof: RoofSpec, x: number, z: number): Array<[number, number]> {
  return wings.map((wing) => wingSpan(wing, roof.style === 'hipped', x, z, wings[0]!)).filter((span): span is [number, number] => span !== null);
}

function expectedTop(roof: RoofSpec, b: ReturnType<typeof building>, x: number, z: number): number | null {
  const spans = spansAt(lRoofWings(roof, b)!, roof, x, z);
  return spans.length ? Math.max(...spans.map(([, top]) => top)) : null;
}

function insidePlan(points: LRoofFace['points'], x: number, z: number): boolean {
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const c = points[(i + 1) % points.length]!;
    const side = (c.x - a.x) * (z - a.z) - (c.z - a.z) * (x - a.x);
    if (Math.abs(side) < 1e-12) continue;
    if (sign === 0) sign = Math.sign(side);
    else if (Math.sign(side) !== sign) return false;
  }
  return true;
}

function area(points: LRoofFace['points']): number {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[0]!;
    const b = points[i]!;
    const c = points[i + 1]!;
    x += (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
    y += (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    z += (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }
  return Math.hypot(x, y, z) / 2;
}

/** The highest roof surface straight above a plan point, or null when the ray meets nothing. */
function rayTop(faces: readonly LRoofFace[], x: number, z: number): number | null {
  let top: number | null = null;
  for (const face of faces) {
    if (face.normal.y <= 1e-6 || !insidePlan(face.points, x, z)) continue;
    const p = face.points[0]!;
    const y = p.y - (face.normal.x * (x - p.x) + face.normal.z * (z - p.z)) / face.normal.y;
    top = top === null ? y : Math.max(top, y);
  }
  return top;
}

/** Signed volume and the sum of area vectors: a closed surface has the second at zero. */
function closure(faces: readonly LRoofFace[]): { volume: number; areaVector: number } {
  let volume = 0;
  const sum = { x: 0, y: 0, z: 0 };
  for (const { points } of faces) {
    const a = points[0]!;
    for (let i = 1; i + 1 < points.length; i++) {
      const b = points[i]!;
      const c = points[i + 1]!;
      const n = {
        x: (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
        y: (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
        z: (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
      };
      sum.x += n.x / 2;
      sum.y += n.y / 2;
      sum.z += n.z / 2;
      volume += (a.x * n.x + a.y * n.y + a.z * n.z) / 6;
    }
  }
  return { volume, areaVector: Math.hypot(sum.x, sum.y, sum.z) };
}

/** The roof's volume by integrating the wings' vertical spans over the plan: their union at each point. */
function gridVolume(roof: RoofSpec, b: ReturnType<typeof building>, step = 0.02): number {
  const wings = lRoofWings(roof, b)!;
  const hw = b.width / 2 + o;
  const hd = b.height / 2 + o;
  let volume = 0;
  for (let x = -hw + step / 2; x < hw; x += step) {
    for (let z = -hd + step / 2; z < hd; z += step) {
      const spans = spansAt(wings, roof, x, z).sort((p, q) => p[0] - q[0]);
      let length = 0;
      let reach = -Infinity;
      for (const [lo, hi] of spans) {
        if (hi <= reach) continue;
        length += hi - Math.max(lo, reach);
        reach = hi;
      }
      volume += length * step * step;
    }
  }
  return volume;
}

const ROOFS: RoofSpec[] = [{ style: 'gable' }, { style: 'hipped' }, { style: 'gable', ridge: 'x' }, { style: 'gable', ridge: 'z', pitch: 1.4 }, { style: 'hipped', pitch: 0.6 }];

describe('the roof over an L (#785): wings', () => {
  it('is null for a rectangle and for a flat roof or none', () => {
    expect(lRoofWings('gable', { width: 10, height: 8 })).toBeNull();
    expect(lRoofWings('flat', building('ne'))).toBeNull();
    expect(lRoofFaces('none', building('ne'))).toBeNull();
  });

  it('runs the wider wing through on a gable, and the chosen ridge when there is one', () => {
    // 10 × 8 less 4 × 3: the x wing spans 5 m, the z wing 6 m.
    const [main, other] = lRoofWings('gable', building('ne'))!;
    expect(main!.axis).toBe('z');
    expect(main!.gableEnds).toEqual(['north', 'south']);
    expect(other!.gableEnds).toEqual([null, 'east']);
    // The side wing runs from its gable into the main ridge.
    expect(other!.along).toEqual([main!.ridgeAt, 5]);
    expect(ridgeAlongX('gable', 10, 8, building('ne').cutout)).toBe(false);
    const [chosen] = lRoofWings({ style: 'gable', ridge: 'x' }, building('ne'))!;
    expect(chosen!.axis).toBe('x');
    expect(chosen!.gableEnds).toEqual(['west', 'east']);
  });

  it('runs the main ridge along x on a terrace (party walls east or west)', () => {
    // 12 × 6 less 2 × 2: the z wing is wider, so without party walls it would run through.
    const b = building('ne', 12, 6, { width: 2, depth: 2 });
    expect(lRoofWings('gable', b)![0]!.axis).toBe('z');
    for (const neighbours of [{ west: true }, { east: true }]) {
      const built = roofAsBuilt({ style: 'gable' as const }, { cutout: b.cutout, neighbours });
      expect(lRoofWings(built, b)![0]!.axis).toBe('x');
      expect(roofAsBuilt({ style: 'gable' as const, ridge: 'z' as const }, { cutout: b.cutout, neighbours }).ridge).toBe('x');
    }
    // A rectangle, a hipped roof or a detached house are left as they are.
    const gable = { style: 'gable' as const };
    expect(roofAsBuilt(gable, { neighbours: { west: true } })).toBe(gable);
    expect(roofAsBuilt(gable, { cutout: b.cutout })).toBe(gable);
    const hipped = { style: 'hipped' as const };
    expect(roofAsBuilt(hipped, { cutout: b.cutout, neighbours: { west: true } })).toBe(hipped);
  });

  it('shares one slope, and never lifts the side ridge over the main one', () => {
    for (const roof of ROOFS) {
      for (const corner of CORNERS) {
        const [main, other] = lRoofWings(roof, building(corner))!;
        expect(other!.peak).toBeLessThanOrEqual(main!.peak + 1e-12);
        if (other!.halfSpan <= main!.halfSpan && roof.style === 'gable') {
          expect(other!.peak / other!.halfSpan).toBeCloseTo(main!.peak / main!.halfSpan, 12);
        }
      }
    }
  });

  it('peaks and names its pitch from the main wing, and the pitch scales it', () => {
    const b = building('sw');
    const peak = roofPeakHeight('gable', 10, 8, b.cutout);
    expect(peak).toBeCloseTo(Math.min(2.5, 3 + o), 9);
    expect(roofPeakHeight({ style: 'gable', pitch: 1.2 }, 10, 8, b.cutout)).toBeCloseTo(peak * 1.2, 9);
    expect(roofPitchDegrees('gable', 10, 8, b.cutout)).toBeCloseTo((Math.atan2(peak, 3 + o) * 180) / Math.PI, 9);
    // Without a cut the rectangle's numbers stand.
    expect(roofPeakHeight('gable', 10, 8)).toBeCloseTo(Math.min(2.5, 4 + o), 9);
  });
});

describe('the roof over an L (#785): the peak and pitch named are the ones built', () => {
  it('sweeps houses and cuts: built top == roofPeakHeight, every hipped slope at the named pitch', () => {
    const misses: string[] = [];
    for (const [width, height] of [[10, 8], [8, 10], [12, 6], [6, 12], [9, 9], [20, 14]] as const) {
      for (const corner of CORNERS) {
        for (const cw of [1, 2, 4]) {
          for (const cd of [1, 3]) {
            const cutout = { corner, width: cw, depth: cd };
            for (const roof of [{ style: 'hipped' }, { style: 'hipped', pitch: 1.5 }, { style: 'gable' }] as RoofSpec[]) {
              const faces = lRoofFaces(roof, { width, height, cutout })!;
              const top = Math.max(...faces.flatMap((face) => face.points.map((p) => p.y)));
              const peak = roofPeakHeight(roof, width, height, cutout);
              if (Math.abs(top - peak) > 1e-9) misses.push(`${roof.style} ${width}×${height} ${corner} ${cw}×${cd}: built ${top} named ${peak}`);
              if (roof.style !== 'hipped') continue;
              const degrees = roofPitchDegrees(roof, width, height, cutout);
              for (const face of faces) {
                if (face.slot !== 'shingle') continue;
                const angle = (Math.acos(face.normal.y) * 180) / Math.PI;
                if (Math.abs(angle - degrees) > 1e-6) misses.push(`hipped ${width}×${height} ${corner} ${cw}×${cd}: face at ${angle}° not ${degrees}°`);
              }
            }
          }
        }
      }
    }
    expect(misses).toEqual([]);
  }, 30_000);
});

describe('the roof over an L (#785): a closed body', () => {
  for (const roof of ROOFS) {
    for (const corner of CORNERS) {
      it(`${JSON.stringify(roof)} over a ${corner} cut has no gap and no face inside`, () => {
        const b = building(corner);
        const faces = lRoofFaces(roof, b)!;
        const { volume, areaVector } = closure(faces);
        expect(areaVector).toBeLessThan(1e-6);
        // The divergence volume is the union's: an inner face left in, or a hole, would change it.
        expect(volume).toBeGreaterThan(0);
        expect(Math.abs(volume - gridVolume(roof, b)) / volume).toBeLessThan(0.005);
      });
    }
  }

  it('matches the expected surface everywhere over the eaves, valleys included', () => {
    const misses: string[] = [];
    for (const roof of ROOFS) {
      for (const corner of CORNERS) {
        const b = building(corner);
        const faces = lRoofFaces(roof, b)!;
        const grown = { width: b.width + 2 * o, height: b.height + 2 * o, cutout: b.cutout };
        for (let x = -5.6; x < 5.6; x += 0.173) {
          for (let z = -4.6; z < 4.6; z += 0.191) {
            const top = rayTop(faces, x, z);
            const expected = isInsideBuilding(grown, x, z) ? expectedTop(roof, b, x, z) : null;
            const wrong = expected === null ? top !== null : top === null || Math.abs(top - expected) > 1e-6;
            if (wrong) misses.push(`${roof.style}/${corner} at ${x.toFixed(2)},${z.toFixed(2)}: ${top} not ${expected}`);
          }
        }
      }
    }
    expect(misses).toEqual([]);
  }, 30_000);

  it('closes on odd proportions too: a thin wing, a deep cut, a square house', () => {
    const shapes = [building('ne', 6, 12, { width: 4, depth: 1 }), building('sw', 12, 6, { width: 1, depth: 4 }), building('nw', 9, 9, { width: 4.5, depth: 4.5 })];
    for (const b of shapes) {
      for (const roof of ROOFS) {
        const faces = lRoofFaces(roof, b)!;
        const { volume, areaVector } = closure(faces);
        expect(areaVector).toBeLessThan(1e-6);
        expect(Math.abs(volume - gridVolume(roof, b)) / volume).toBeLessThan(0.005);
      }
    }
  }, 30_000);

  it('wears gable ends only on the three ends, and shingles only on top', () => {
    const faces = lRoofFaces('gable', building('ne'))!;
    const sides = new Set(faces.map((face) => face.slot).filter((slot) => slot === 'north' || slot === 'south' || slot === 'east' || slot === 'west'));
    expect([...sides].sort()).toEqual(['east', 'north', 'south']);
    for (const face of faces) {
      if (face.slot === 'shingle') expect(face.normal.y).toBeGreaterThan(0);
      if (face.slot === 'soffit') expect(face.normal.y).toBeLessThan(0);
    }
    // The main wing's end against the side wing is a whole gable, wall finish down to the eaves:
    // nothing of the side wing shows in front of it.
    const [main] = lRoofWings('gable', building('ne'))!;
    const inner = (main!.peak - L_ROOF_VERGE_THICKNESS) / main!.peak;
    const south = faces.filter((face) => face.slot === 'south').reduce((sum, face) => sum + area(face.points), 0);
    expect(south).toBeCloseTo(main!.halfSpan * main!.peak * inner * inner, 6);
    // A hipped roof has no gable ends and no bargeboards.
    expect(new Set(lRoofFaces('hipped', building('ne'))!.map((face) => face.slot))).toEqual(new Set(['shingle', 'soffit']));
  });
});

describe('the roof over an L (#785): parity with the plan', () => {
  it('covers exactly the outline the plan draws, grown by the eaves', () => {
    for (const roof of ROOFS) {
      for (const corner of CORNERS) {
        const b = building(corner);
        const outline = footprintOutline(b, o);
        let area = 0;
        outline.forEach((p, i) => {
          const q = outline[(i + 1) % outline.length]!;
          area += (p.x * q.z - q.x * p.z) / 2;
        });
        // Looking up from below: the downward faces at the eaves' level are the soffit's outline.
        const soffit = lRoofFaces(roof, b)!.filter((face) => face.normal.y < -0.999 && face.points.every((p) => Math.abs(p.y) < 1e-9));
        const covered = soffit.reduce((sum, face) => {
          let a = 0;
          face.points.forEach((p, i) => {
            const q = face.points[(i + 1) % face.points.length]!;
            a += (p.x * q.z - q.x * p.z) / 2;
          });
          return sum + Math.abs(a);
        }, 0);
        // The y = 0 soffit is the outline less the verges' sloping undersides, which a gable lifts.
        if (roof.style === 'hipped') expect(covered).toBeCloseTo(Math.abs(area), 6);
        else expect(covered).toBeLessThan(Math.abs(area));
        for (const face of lRoofFaces(roof, b)!) {
          for (const p of face.points) {
            expect(isInsideBuilding({ width: b.width + 2 * o + 1e-6, height: b.height + 2 * o + 1e-6, cutout: b.cutout }, p.x, p.z)).toBe(true);
          }
        }
      }
    }
  });
});

describe('the roof over an L (#785): fascia', () => {
  it('runs a hipped roof’s boards round the whole outline, meeting without overlap', () => {
    const b = building('se');
    const runs = lRoofFascia('hipped', b);
    expect(runs).toHaveLength(6);
    const half = L_ROOF_FASCIA_DEPTH / 2;
    // Along x: the edge plus half a board each end; along z: less as much.
    const lengths = runs.map((run) => Math.hypot(run.x2 - run.x1, run.z2 - run.z1)).sort((p, q) => p - q);
    const edges = footprintOutline(b, o).map((p, i, all) => {
      const q = all[(i + 1) % all.length]!;
      return Math.abs(q.z - p.z) < 1e-9 ? Math.abs(q.x - p.x) + 2 * half : Math.abs(q.z - p.z) - 2 * half;
    });
    expect(lengths).toEqual(edges.sort((p, q) => p - q).map((n) => expect.closeTo(n, 9)));
  });

  it('runs a gable’s boards along the eaves only, never under another wing', () => {
    const b = building('ne');
    const runs = lRoofFascia('gable', b);
    // The main wing's two eaves (one cut short at the inner corner), the side wing's two past the main wing.
    expect(runs).toHaveLength(4);
    const [main] = lRoofWings('gable', b)!;
    const eastEave = main!.ridgeAt + main!.halfSpan;
    for (const run of runs) {
      const midX = (run.x1 + run.x2) / 2;
      const midZ = (run.z1 + run.z2) / 2;
      // Every board sits on the outline's edge.
      const onEdge = footprintOutline(b, o).some((p, i, all) => {
        const q = all[(i + 1) % all.length]!;
        return Math.abs((q.x - p.x) * (midZ - p.z) - (q.z - p.z) * (midX - p.x)) < 1e-9;
      });
      expect(onEdge).toBe(true);
      if (Math.abs(run.z1 - run.z2) < 1e-9 && run.z1 > 0) expect(Math.min(run.x1, run.x2)).toBeGreaterThanOrEqual(eastEave - L_ROOF_FASCIA_DEPTH);
    }
  });
});

describe('the roof over an L (#1143): the side wing meets the main verge', () => {
  const gables: RoofSpec[] = [{ style: 'gable' }, { style: 'gable', ridge: 'x' }, { style: 'gable', ridge: 'z' }, { style: 'gable', ridge: 'z', pitch: 1.4 }, { style: 'gable', ridge: 'x', pitch: 0.6 }];
  const shapes = [
    ...CORNERS.map((corner) => building(corner)),
    // The odd proportions of "closes on odd proportions too".
    building('ne', 6, 12, { width: 4, depth: 1 }),
    building('sw', 12, 6, { width: 1, depth: 4 }),
    building('nw', 9, 9, { width: 4.5, depth: 4.5 }),
    // The largest cut: one-metre wings.
    building('se', 10, 8, { width: 9, depth: 7 }),
    // A side wing far wider than the main one under a chosen ridge along x.
    building('ne', 12, 6, { width: 2, depth: 2 }),
    building('sw', 6, 12, { width: 2, depth: 2 }),
  ];
  const cases = shapes.flatMap((b) => gables.map((roof) => ({ b, roof, name: `${JSON.stringify(roof)} ${b.width}×${b.height} ${JSON.stringify(b.cutout)}` })));

  it('runs the side wing’s slope on over the verge down to the valley, so no step shows at the gable', () => {
    const misses: string[] = [];
    let sampled = 0;
    for (const { b, roof, name } of cases) {
      const [main, side] = lRoofWings(roof, b)!;
      const faces = lRoofFaces(roof, b)!;
      const high = side!.along[1] > main!.ridgeAt + 1e-9;
      // Over the main verges on the side wing's side, from just short of the main eave inward.
      for (const inset of [0.01, 0.05, 0.15, 0.4, 1]) {
        // Only up to the main ridge: past it is the main wing's other slope.
        if (inset >= main!.halfSpan) continue;
        const v = main!.ridgeAt + (high ? 1 : -1) * (main!.halfSpan - inset);
        for (const depth of [0.05, 0.5, 0.95]) {
          for (const u of [main!.along[0] - o * depth, main!.along[1] + o * depth]) {
            const [x, z] = main!.axis === 'x' ? [u, v] : [v, u];
            const sideAcross = Math.abs((side!.axis === 'x' ? z : x) - side!.ridgeAt);
            const mainTop = main!.slope * inset;
            const expected = sideAcross <= side!.halfSpan ? Math.max(side!.peak - side!.slope * sideAcross, mainTop) : mainTop;
            const top = rayTop(faces, x, z);
            sampled++;
            if (top === null || Math.abs(top - expected) > 1e-6) misses.push(`${name} at ${x},${z}: ${top} not ${expected}`);
          }
        }
      }
      // No bargeboard stands in a main gable wall's plane: that was the stepped notch.
      for (const face of faces) {
        if (face.slot !== 'barge') continue;
        const n = main!.axis === 'x' ? face.normal.x : face.normal.z;
        const at = main!.axis === 'x' ? face.points[0]!.x : face.points[0]!.z;
        if (Math.abs(Math.abs(n) - 1) < 1e-9 && main!.along.some((wall) => Math.abs(at - wall) < 1e-9)) misses.push(`${name}: a barge face in the gable wall's plane`);
      }
    }
    expect(misses).toEqual([]);
    expect(sampled).toBeGreaterThan(cases.length * 24);
  });

  it('keeps every odd shape a closed body', () => {
    for (const { b, roof, name } of cases) {
      const faces = lRoofFaces(roof, b)!;
      const { volume, areaVector } = closure(faces);
      expect(areaVector, name).toBeLessThan(1e-6);
      expect(Math.abs(volume - gridVolume(roof, b, 0.04)) / volume, name).toBeLessThan(0.01);
    }
  }, 30_000);

  it('mitres the side wing’s eave boards to the main verge they meet, and nothing else', () => {
    for (const { b, roof, name } of cases) {
      const [main] = lRoofWings(roof, b)!;
      const runs = lRoofFascia(roof, b);
      let mitred = 0;
      for (const run of runs) {
        for (const [k, x, z] of [[run.mitre1, run.x1, run.z1], [run.mitre2, run.x2, run.z2]] as const) {
          if (k === undefined) continue;
          mitred++;
          expect(k, name).toBeCloseTo(main!.slope, 12);
          // The end is the foot of the main verge: on the main eave line, at the bargeboard.
          const [u, v] = main!.axis === 'x' ? [x, z] : [z, x];
          expect(Math.min(...[-1, 1].map((sign) => Math.abs(v - (main!.ridgeAt + sign * main!.halfSpan)))), name).toBeLessThan(1e-9);
          expect(Math.min(Math.abs(u - (main!.along[0] - o)), Math.abs(u - (main!.along[1] + o))), name).toBeLessThan(1e-9);
        }
      }
      expect(mitred, name).toBeGreaterThan(0);
    }
    for (const b of shapes) expect(lRoofFascia('hipped', b).some((run) => run.mitre1 !== undefined || run.mitre2 !== undefined)).toBe(false);
  });

  it('runs a mitred end along the verge’s top, just under it', () => {
    for (const slope of [0.3, 0.7, 1.6]) {
      for (const y of [-0.03, 0, 0.07]) expect(slope * mitreReach(y, slope) - y).toBeCloseTo(L_ROOF_MITRE_GAP, 12);
    }
  });
});
