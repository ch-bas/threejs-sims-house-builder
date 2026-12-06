/**
 * The quick first job (#1029): a one-room studio for one client with two
 * wishes, half built, so a new player reaches a rating within two minutes.
 * Pure: no React, no Three.js. The commission comes from the commissions
 * module (`generateCommission(…, { quick: true })`), always the same one;
 * the house is its lot with the shell, the openings, a bed, a bathroom and
 * a table already in,
 * and room left (money and floor) for what the wishes ask for.
 *
 * Funds: the hard budget holds the client's budget alone. What came built
 * is priced at nothing: it never eats the player's money, and selling it
 * back (Demolish refunds part of the price) pays nothing either.
 */
import { DEFAULT_ROOF } from '../constants';
import { INITIAL_GROUND_FLOOR } from '../initial-layout';
import { commissionRef, generateCommission } from './commissions';
import { QUICK_JOB_HOUSE_NAME } from './names';
import type { FurnitureItem, InteriorWall, RoomLayout } from '../types';
import type { Commission, CommissionRef, HouseFinding } from './types';

/** The quick job's seed: one fixed commission, the same for every player. */
export const QUICK_JOB_SEED = 1029;
/** Generated for the first level: the simplest lot and wishes. */
export const QUICK_JOB_LEVEL = 1;
/** The studio's lot when a commission names none usable (metres). */
const FALLBACK_LOT = { width: 6, depth: 5 } as const;
/** Lots outside this range get the fallback: the studio's furniture must fit. */
const MIN_SIDE = 4;
const MAX_SIDE = 12;

/** A layout played under a commission (`RoomLayout.commission`, added by the commissions track). */
export type CommissionHouse = RoomLayout & { readonly commission: CommissionRef };

/** The quick job's commission: the commissions module's quick brief. */
export function quickJobCommission(): Commission {
  return generateCommission(QUICK_JOB_SEED, QUICK_JOB_LEVEL, { quick: true });
}

/** What a quick-job house stores about its brief: the commissions module's ref, the brief with it. */
export function quickJobRef(commission: Commission, startedAt: number): CommissionRef {
  return { ...commissionRef(commission, startedAt), quick: true };
}

/** Whether a house is played as the quick job. */
export function isQuickJobHouse(layout: RoomLayout): boolean {
  const ref = (layout as Partial<CommissionHouse>).commission;
  return ref?.quick === true;
}

/** The studio's footprint: the commission's lot, or the fallback when it is out of range. */
export function quickJobLot(commission: Commission): { width: number; depth: number } {
  const { width, depth } = commission.lot;
  const usable = (side: number) => Number.isFinite(side) && side >= MIN_SIDE && side <= MAX_SIDE;
  return usable(width) && usable(depth) ? { width, depth } : FALLBACK_LOT;
}

/** The studio's bathroom in the back corner (m): wide along the back wall, deep into the room. */
const BATH_WIDTH = 1.8;
const BATH_DEPTH = 1.6;

/**
 * The half-built studio: the front door, a window front and back, a bed
 * with its nightstand in the corner, a small bathroom (two walls and a
 * door) round a toilet and a basin at the back, and a table for two, each
 * priced at nothing (the client paid for them before the job). A kitchen
 * and anything else the wishes want are left to the player. The bathroom
 * and the table are why following the hints earns a fair rating (#1131):
 * the critic marks an open toilet and meals eaten standing. Positions
 * follow the opening snap (north wall z = −depth/2, rotation 0; south
 * +depth/2, π); the front door keeps clear of the porch's middle 1.4 m.
 */
export function quickJobItems(width: number, depth: number): FurnitureItem[] {
  const halfW = width / 2;
  const halfD = depth / 2;
  const bathX = halfW - BATH_WIDTH;
  const bathZ = halfD - BATH_DEPTH;
  const items: FurnitureItem[] = [
    {
      id: 'quick-door', type: 'door', category: 'structure', name: 'Door', width: 0.9, depth: 0.12, height: 2.05,
      color: '#6D4C41', icon: '🚪', price: 0, position: { x: Math.min(halfW - 0.8, Math.max(1.2, halfW - 1.4)), z: -halfD }, rotation: 0,
    },
    {
      id: 'quick-window-front', type: 'window', category: 'structure', name: 'Window', width: 1.2, depth: 0.12, height: 1.2,
      color: '#90CAF9', icon: '🪟', price: 0, position: { x: -halfW + 1.3, z: -halfD }, rotation: 0,
    },
    {
      // Clear of the bathroom's wall on a small lot.
      id: 'quick-window-back', type: 'window', category: 'structure', name: 'Window', width: 1.2, depth: 0.12, height: 1.2,
      color: '#90CAF9', icon: '🪟', price: 0, position: { x: Math.min(0, bathX - 0.8), z: halfD }, rotation: Math.PI,
    },
    {
      id: 'quick-bed', type: 'bed', category: 'bedroom', name: 'Double Bed', width: 2.0, depth: 1.6, height: 0.6,
      color: '#E8E8E8', icon: '🛏️', price: 0, position: { x: -halfW + 1.05, z: -halfD + 0.85 }, rotation: 0,
    },
    // A toilet and a basin in the back corner, behind the bathroom's walls:
    // a home nobody can wash in is refused at the move-in (the critic's
    // dealbreakers), and the quick job teaches the wishes, not that.
    {
      id: 'quick-toilet', type: 'toilet', category: 'bathroom', name: 'Toilet', width: 0.4, depth: 0.7, height: 0.8,
      color: '#FAFAFA', icon: '🚽', price: 0, position: { x: halfW - 0.35, z: halfD - 0.4 }, rotation: Math.PI,
    },
    {
      id: 'quick-basin', type: 'bathroom-sink', category: 'bathroom', name: 'Bathroom Sink', width: 0.6, depth: 0.45, height: 0.85,
      color: '#FAFAFA', icon: '🪞', price: 0, position: { x: halfW - 1.1, z: halfD - 0.25 }, rotation: Math.PI,
    },
    {
      // The bathroom's door, in its front wall, opening out into the room.
      id: 'quick-bath-door', type: 'door', category: 'structure', name: 'Door', width: 0.9, depth: 0.12, height: 2.05,
      color: '#6D4C41', icon: '🚪', price: 0, position: { x: halfW - BATH_WIDTH / 2, z: bathZ }, rotation: Math.PI,
    },
    {
      id: 'quick-nightstand', type: 'nightstand', category: 'bedroom', name: 'Nightstand', width: 0.5, depth: 0.4, height: 0.6,
      color: '#8B4513', icon: '🕯️', price: 0, position: { x: -halfW + 2.4, z: -halfD + 0.25 }, rotation: 0,
    },
  ];
  // A table for the two of them, past the foot of the bed, a chair at each end
  // facing it. Only where the studio has the room (the brief's own lot does).
  if (width >= FALLBACK_LOT.width && depth >= FALLBACK_LOT.depth) {
    const table = { x: -halfW + 1.8, z: halfD - 2.1 };
    items.push(
      {
        id: 'quick-table', type: 'table', category: 'tables', name: 'Table', width: 1.5, depth: 0.8, height: 0.75,
        color: '#CD853F', icon: '🟫', price: 0, position: table, rotation: 0,
      },
      {
        id: 'quick-chair-west', type: 'chair', category: 'seating', name: 'Chair', width: 0.5, depth: 0.5, height: 0.8,
        color: '#8B4513', icon: '🪑', price: 0, position: { x: table.x - 1.0, z: table.z }, rotation: Math.PI / 2,
      },
      {
        id: 'quick-chair-east', type: 'chair', category: 'seating', name: 'Chair', width: 0.5, depth: 0.5, height: 0.8,
        color: '#8B4513', icon: '🪑', price: 0, position: { x: table.x + 1.0, z: table.z }, rotation: -Math.PI / 2,
      }
    );
  }
  return items;
}

/** The bathroom's two walls, closing off the back corner. */
export function quickJobWalls(width: number, depth: number): InteriorWall[] {
  const halfW = width / 2;
  const halfD = depth / 2;
  const bathX = halfW - BATH_WIDTH;
  const bathZ = halfD - BATH_DEPTH;
  return [
    { id: 'quick-bath-wall-side', x1: bathX, z1: halfD, x2: bathX, z2: bathZ },
    { id: 'quick-bath-wall-front', x1: bathX, z1: bathZ, x2: halfW, z2: bathZ },
  ];
}

/**
 * The quick job's house: the studio half built on the commission's lot,
 * the hard budget on, the brief stored with it. `startedAt`: ms since the
 * epoch. Its name is the saved English one, like every saved name.
 */
export function quickJobLayout(commission: Commission, startedAt: number): CommissionHouse {
  const { width, depth } = quickJobLot(commission);
  const items = quickJobItems(width, depth);
  const interiorWalls = quickJobWalls(width, depth);
  const budget = Math.max(0, Math.round(commission.budget));
  return {
    name: QUICK_JOB_HOUSE_NAME,
    width,
    height: depth,
    floors: [{ ...INITIAL_GROUND_FLOOR, items, interiorWalls }],
    roof: DEFAULT_ROOF,
    floorPlanOpacity: 0.5,
    floorPlanFitMode: 'stretch',
    budget: { writeOff: 0, amount: budget },
    commission: quickJobRef(commission, startedAt),
  };
}

/** How many items the player added to a quick-job house (never below 0). */
export function quickJobAdded(layout: RoomLayout): number {
  const placed = layout.floors.reduce((sum, floor) => sum + floor.items.filter((item) => !isQuickJobPiece(item.id)).length, 0);
  return Math.max(0, placed);
}

/** Whether an item is one the quick job's studio came with (its ids start `quick-`; copies get fresh ids). */
export function isQuickJobPiece(id: string): boolean {
  return id.startsWith('quick-');
}

/**
 * The critic's findings with what the quick job's own pieces cost taken out
 * (#1131): a fault that names only pieces the studio came with (the bath
 * door opening onto the living space, the bed beside the player's kitchen)
 * is the job's, not the player's. Good findings and findings naming anything
 * the player placed stay; so do findings naming no item (dealbreakers among
 * them). Any other commission's findings pass unchanged. Pure, deterministic.
 */
export function forgiveQuickJobPieces<T extends Pick<HouseFinding, 'weight' | 'itemIds'>>(findings: readonly T[], commission: Pick<Commission, 'quick'>): T[] {
  if (commission.quick !== true) return [...findings];
  return findings.filter((finding) => finding.weight >= 0 || !finding.itemIds || finding.itemIds.length === 0 || !finding.itemIds.every(isQuickJobPiece));
}
