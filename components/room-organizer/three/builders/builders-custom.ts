/**
 * The player's own furniture (#1110): a box, an L-shape or a cylinder, the
 * item's exact width × depth × height in its colour. The L's arms run along
 * its back (−z) and its left (−x) side, each `lShapeArm` thick, as the plan
 * outline (`customOutline`) draws them. Every body stays inside the item's box.
 */
import { lShapeArm } from '../../lib/custom-furniture';
import { type BuilderContext, EDGE, mergeParts, mesh, softBox } from '../builder-utils';
import { surfaceMaterial } from '../furniture-materials';
import type * as ThreeNS from 'three';

/** Facets round a cylinder piece. */
const CYLINDER_SEGMENTS = 32;

export function buildCustomPiece(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, baseColor } = ctx;
  const group = new THREE.Group();
  const { width: w, depth: d, height: h } = item;
  let body: ThreeNS.BufferGeometry;
  switch (item.customShape) {
    case 'l-shape': {
      const arm = lShapeArm(w, d);
      body = mergeParts(THREE, [
        softBox(THREE, w, h, arm, EDGE.wood).translate(0, h / 2, -d / 2 + arm / 2),
        softBox(THREE, arm, h, d - arm, EDGE.wood).translate(-w / 2 + arm / 2, h / 2, arm / 2),
      ]);
      break;
    }
    case 'cylinder':
      // A unit cylinder stretched to the box: round on a square, oval on a rectangle.
      body = new THREE.CylinderGeometry(0.5, 0.5, h, CYLINDER_SEGMENTS).scale(w, 1, d).translate(0, h / 2, 0);
      break;
    default:
      body = softBox(THREE, w, h, d, EDGE.wood).translate(0, h / 2, 0);
      break;
  }
  group.add(mesh(THREE, body, surfaceMaterial(ctx, baseColor, 'painted')));
  return group;
}
