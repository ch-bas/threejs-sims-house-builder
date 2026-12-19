/**
 * #1207: when the builder (lib/builder-visit) comes, apart from where they
 * stand so the editor never loads that module statically. `builderVisitWanted`
 * is the scene's gate; `wallToVisit` says whether a change to the active
 * storey's walls is one the wall tool drew.
 */

import type { InteriorWall } from './types';

export interface BuilderVisitConditions {
  /** The scene is up. */
  ready: boolean;
  /** The walkers are on: the people moments' opt-in. */
  walkers: boolean;
  /** The wall tool is on. */
  drawingWalls: boolean;
  /** The 2D plan shows. */
  plan: boolean;
  reducedMotion: boolean;
  /** Photo mode: photos stay clean. */
  photo: boolean;
  /** EXPLORE (a tour too): nothing is drawn there. */
  exploring: boolean;
  /** A move-in plays. */
  moveIn: boolean;
  /** How far the people files have loaded (three/people-model `PeopleStage`). */
  peopleStage: number;
}

/** Whether the builder may show: the wall tool on in 3D, the walkers on, and nothing that keeps a scene still or clean. */
export function builderVisitWanted(c: BuilderVisitConditions): boolean {
  return c.ready && c.walkers && c.drawingWalls && !c.plan && !c.reducedMotion && !c.photo && !c.exploring && !c.moveIn && c.peopleStage >= 1;
}

/** The active storey's wall ids as last seen while the builder may show. */
export interface SeenWalls {
  floorId: string;
  ids: ReadonlySet<string>;
}

/**
 * A change to the active storey's walls: the walls seen now, and the wall
 * that brings the builder, if any: the newest wall not seen before (a room
 * stamp adds several). Nothing comes on the first look (the walls there when
 * the tool opened), on another storey, or when the house on screen is a
 * loaded one (`loaded`: a whole-house load, an undo or a redo; walls it
 * brings back were never drawn now). `left`: the storey changed, the
 * builder goes.
 */
export function wallToVisit(
  seen: SeenWalls | null,
  floorId: string,
  walls: readonly InteriorWall[],
  loaded: boolean
): { seen: SeenWalls; wall: InteriorWall | null; left: boolean } {
  const next: SeenWalls = { floorId, ids: new Set(walls.map((wall) => wall.id)) };
  if (!seen || seen.floorId !== floorId) return { seen: next, wall: null, left: seen !== null };
  if (loaded) return { seen: next, wall: null, left: false };
  for (let i = walls.length - 1; i >= 0; i--) {
    if (!seen.ids.has(walls[i]!.id)) return { seen: next, wall: walls[i]!, left: false };
  }
  return { seen: next, wall: null, left: false };
}
