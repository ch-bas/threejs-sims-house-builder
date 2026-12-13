import { EXPRESSION_FACES, type Expression, type ExpressionFace, PLEASED_SECONDS, boneSmileUnder, easeExpressionFace, restingExpressionFace, walkerExpression } from '../lib/npc-expression';
import { type FaceShapes, findFaceShapes, poseFaceShapes } from './person-expression';
import type { NeedKind } from '../lib/npc-needs';
import type * as ThreeNS from 'three';

/**
 * The walkers' expressions at work (#1209), loaded once the walkers start
 * (hooks/use-npcs `loadWalkerFaces`), in a chunk of their own so the
 * editor's first chunk stays as it was: the expression a walker wears now
 * (lib/npc-expression), eased onto its face shapes (three/person-expression).
 */

/** A walker's expression, its eased face, and seconds of looking pleased left. */
export interface WalkerExpression {
  now: Expression;
  face: ExpressionFace;
  pleasedLeft: number;
}

/** What a walker carries for its face: its expression, and its body's shapes (null: none; absent: not looked up). */
export interface ExpressiveWalker {
  expression?: WalkerExpression;
}
export interface ShapedBody {
  faceShapes?: FaceShapes | null;
}

const expressionOf = (walker: ExpressiveWalker): WalkerExpression => (walker.expression ??= { now: 'content', face: restingExpressionFace(), pleasedLeft: 0 });

/**
 * One step of a walker's expression (`delta` seconds; `still`: put at once,
 * reduced motion), on the body `root` drawn now. Returns its face as
 * written, for the eyelids and the cheeks.
 */
export function expressWalker(
  walker: ExpressiveWalker,
  body: ShapedBody,
  root: ThreeNS.Object3D,
  { hour, energy, wants }: { hour: number; energy: number; wants: NeedKind | null },
  delta: number,
  still: boolean
): Readonly<ExpressionFace> {
  const expression = expressionOf(walker);
  expression.pleasedLeft = Math.max(0, expression.pleasedLeft - delta);
  expression.now = walkerExpression({ hour, energy, wants, pleasedLeft: expression.pleasedLeft });
  easeExpressionFace(expression.face, EXPRESSION_FACES[expression.now], delta, still);
  if (body.faceShapes === undefined) body.faceShapes = findFaceShapes(root);
  if (body.faceShapes) poseFaceShapes(body.faceShapes, expression.face);
  return expression.face;
}

/** A meal or a chat leaves the walker pleased for a while. */
export function pleaseWalker(walker: ExpressiveWalker): void {
  expressionOf(walker).pleasedLeft = PLEASED_SECONDS;
}

/** A walker given another body (a redress) wears its expression on it at once. */
export function reposeWalker(walker: ExpressiveWalker, body: ShapedBody, root: ThreeNS.Object3D): void {
  if (!walker.expression) return;
  body.faceShapes = findFaceShapes(root);
  if (body.faceShapes) poseFaceShapes(body.faceShapes, walker.expression.face);
}

export { boneSmileUnder };
