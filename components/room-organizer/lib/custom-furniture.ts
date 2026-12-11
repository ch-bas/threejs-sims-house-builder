/**
 * The player's own furniture (#1110): a box, an L-shape or a cylinder with a
 * typed size, a name, a colour, a category and a price. A placed piece is an
 * ordinary item of type `custom-box` whose `customShape` says its body, so
 * placement, drag, collision (its box), budget, undo and every export treat it
 * like any item. Pure: no React, no Three.js. The saved pieces live in
 * lib/my-furniture.ts.
 */

import { CATEGORIES } from './constants';
import type { CatalogItem, CustomShape, FurnitureCategory, FurnitureItem, Vec2 } from './types';

export const CUSTOM_FURNITURE_TYPE = 'custom-box';

export const CUSTOM_SHAPES: readonly CustomShape[] = ['box', 'l-shape', 'cylinder'];

/** The categories a piece can be filed under: furniture ones, not people, cameras or structure. */
export const CUSTOM_CATEGORIES: readonly FurnitureCategory[] = CATEGORIES.map((category) => category.key).filter(
  (key) => key !== 'people' && key !== 'security' && key !== 'structure'
);

export const MAX_PIECE_NAME_LENGTH = 40;
/** Sides in metres: thinner than this can't be picked on the plan; longer isn't furniture. */
export const MIN_PIECE_SIDE = 0.05;
export const MAX_PIECE_SIDE = 10;
export const MAX_PIECE_PRICE = 1_000_000;
export const CUSTOM_PIECE_ICON = '📦';

/** Points round a cylinder's outline on the plan. */
const CYLINDER_SEGMENTS = 32;

export function isCustomShape(value: unknown): value is CustomShape {
  return typeof value === 'string' && (CUSTOM_SHAPES as readonly string[]).includes(value);
}

export function isCustomCategory(value: unknown): value is FurnitureCategory {
  return typeof value === 'string' && (CUSTOM_CATEGORIES as readonly string[]).includes(value);
}

export function isCustomPiece(item: Pick<FurnitureItem, 'type'>): boolean {
  return item.type === CUSTOM_FURNITURE_TYPE;
}

/** What a piece is made of: the fields a saved piece and a placed one share. */
export interface CustomPieceSpec {
  name: string;
  shape: CustomShape;
  width: number;
  depth: number;
  height: number;
  color: string;
  category: FurnitureCategory;
  price: number;
  /** An imported 3D model drawn in the piece's box (#1179, lib/model-import.ts); its shape is then a box. */
  modelRef?: string;
}

/** The piece as a catalogue entry, so it is placed through the catalogue's own path (ghost, budget, undo). */
export function pieceToCatalogItem(spec: CustomPieceSpec): CatalogItem {
  return {
    type: CUSTOM_FURNITURE_TYPE,
    category: spec.category,
    name: spec.name,
    width: spec.width,
    depth: spec.depth,
    height: spec.height,
    color: spec.color,
    icon: CUSTOM_PIECE_ICON,
    price: spec.price,
    customShape: spec.shape,
    ...(spec.modelRef !== undefined ? { modelRef: spec.modelRef } : {}),
  };
}

/** How thick each arm of an L-shaped piece is, metres: half its shorter side. */
export function lShapeArm(width: number, depth: number): number {
  return Math.min(width, depth) / 2;
}

/**
 * The piece's outline on the plan, in its own frame (x along the width, z
 * along the depth, centred), as the plan, the SVG and the DXF draw it. An
 * L-shape's arms run along its back (−z) and its left (−x) side, as the mesh
 * builds them; a mirrored one has its side arm on the right, as the 3D group's
 * flip shows it. Anything that isn't a custom piece is its rectangle.
 */
export function customOutline(item: Pick<FurnitureItem, 'width' | 'depth' | 'customShape' | 'mirrored'>): Vec2[] {
  const hw = item.width / 2;
  const hd = item.depth / 2;
  switch (item.customShape) {
    case 'l-shape': {
      const arm = lShapeArm(item.width, item.depth);
      const flip = item.mirrored ? -1 : 1;
      const points: Vec2[] = [
        { x: -hw, z: -hd },
        { x: hw, z: -hd },
        { x: hw, z: -hd + arm },
        { x: -hw + arm, z: -hd + arm },
        { x: -hw + arm, z: hd },
        { x: -hw, z: hd },
      ];
      return points.map((point) => ({ x: point.x * flip, z: point.z }));
    }
    case 'cylinder': {
      const points: Vec2[] = [];
      for (let i = 0; i < CYLINDER_SEGMENTS; i += 1) {
        const angle = (i / CYLINDER_SEGMENTS) * Math.PI * 2;
        points.push({ x: Math.cos(angle) * hw, z: Math.sin(angle) * hd });
      }
      return points;
    }
    default:
      return [
        { x: -hw, z: -hd },
        { x: hw, z: -hd },
        { x: hw, z: hd },
        { x: -hw, z: hd },
      ];
  }
}

/** Where a piece's name goes on the plan: a point in world metres and the room it has across the sheet. */
export interface PieceLabelSpot {
  x: number;
  z: number;
  /** The horizontal chord through the spot, metres: the name is written upright, so this is its room. */
  span: number;
}

/**
 * Where the plan writes a piece's name (#1110), as the plan turns it
 * (`itemWorldOutline`'s convention): an L's on its longer arm's middle (its
 * centre is the empty corner), anything else on its centre. The span is the
 * part's width along the sheet's horizontal through that point, so a turned
 * piece's name is held to what it covers on screen.
 */
export function pieceLabelSpot(item: Pick<FurnitureItem, 'width' | 'depth' | 'customShape' | 'mirrored' | 'rotation'> & { position: Vec2 }): PieceLabelSpot {
  const theta = item.rotation ?? 0;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const hw = item.width / 2;
  const hd = item.depth / 2;
  // The part the name sits on, in the piece's frame: centre and size.
  let local = { x: 0, z: 0 };
  let size = { w: item.width, d: item.depth };
  if (item.customShape === 'l-shape') {
    const arm = lShapeArm(item.width, item.depth);
    const flip = item.mirrored ? -1 : 1;
    if (item.width >= item.depth) {
      local = { x: 0, z: -hd + arm / 2 };
      size = { w: item.width, d: arm };
    } else {
      local = { x: (-hw + arm / 2) * flip, z: 0 };
      size = { w: arm, d: item.depth };
    }
  }
  // The sheet's horizontal, (1, 0) in world metres, runs along (cos θ, sin θ) in the piece's frame.
  const along = { x: Math.abs(cos), z: Math.abs(sin) };
  let span: number;
  if (item.customShape === 'cylinder') {
    const a = size.w / 2;
    const b = size.d / 2;
    span = 2 / Math.sqrt((along.x / a) ** 2 + (along.z / b) ** 2);
  } else {
    span = Math.min(along.x > 1e-9 ? size.w / along.x : Infinity, along.z > 1e-9 ? size.d / along.z : Infinity);
  }
  return {
    x: item.position.x + local.x * cos + local.z * sin,
    z: item.position.z - local.x * sin + local.z * cos,
    span,
  };
}

/** Whether `item` has an outline of its own on the plan (an L-shape or a cylinder), not just its rectangle. */
export function hasCustomOutline(item: Pick<FurnitureItem, 'type' | 'customShape'>): boolean {
  return isCustomPiece(item) && (item.customShape === 'l-shape' || item.customShape === 'cylinder');
}

/** A field of the new-piece form that can be wrong. */
export type PieceField = 'name' | 'width' | 'depth' | 'height' | 'price';

/** The new-piece form as typed. */
export interface PieceDraft {
  name: string;
  shape: CustomShape;
  width: string;
  depth: string;
  height: string;
  color: string;
  category: FurnitureCategory;
  price: string;
}

export type PieceDraftResult = { ok: true; spec: CustomPieceSpec } | { ok: false; field: PieceField };

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * The piece the form describes, or the first field that is wrong. Lengths go
 * through `parseLength` (metres, feet-inches, fractions; passed in so this
 * stays free of the shown unit); the price is a whole amount of money. The
 * name is kept as typed, only trimmed and capped.
 */
export function readPieceDraft(draft: PieceDraft, parseLength: (text: string) => number | null): PieceDraftResult {
  const name = draft.name.trim().slice(0, MAX_PIECE_NAME_LENGTH);
  if (!name) return { ok: false, field: 'name' };
  const sides: Array<['width' | 'depth' | 'height', number | null]> = [
    ['width', parseLength(draft.width)],
    ['depth', parseLength(draft.depth)],
    ['height', parseLength(draft.height)],
  ];
  for (const [field, value] of sides) {
    if (value === null || !Number.isFinite(value) || value < MIN_PIECE_SIDE || value > MAX_PIECE_SIDE) return { ok: false, field };
  }
  const priceText = draft.price.trim();
  const price = priceText === '' ? 0 : Number(priceText);
  if (!Number.isFinite(price) || price < 0 || price > MAX_PIECE_PRICE) return { ok: false, field: 'price' };
  return {
    ok: true,
    spec: {
      name,
      shape: draft.shape,
      width: round(sides[0]![1]!),
      depth: round(sides[1]![1]!),
      height: round(sides[2]![1]!),
      color: HEX_COLOR.test(draft.color) ? draft.color : '#8d6e63',
      category: draft.category,
      price: Math.round(price),
    },
  };
}

/** Millimetres: a typed 2' 6" keeps its exact metres to a sane precision. */
function round(metres: number): number {
  return Math.round(metres * 1000) / 1000;
}
