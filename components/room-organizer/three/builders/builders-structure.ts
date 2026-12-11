import { DOOR_LEAF_NAME, DOOR_LEAF_PARTS } from '../../lib/door-swing';
import { INTERIOR_WALL_THICKNESS } from '../../lib/opening-snap';
import {
  BIFOLD_STACK,
  DOOR_FRAME,
  SLIDING_PANE_SHARE,
  SLIDING_WINDOW_PANE_SHARE,
  WINDOW_FRAME,
  WINDOW_SASH_OFFSET_SHARE,
  archHead,
  doorStyle,
  sidelightLeafWidth,
  windowStyle,
} from '../../lib/opening-style';
import { BARN_LEAF, BARN_RAIL_RISE, BARN_STANDOFF, SHUTTER_GAP, barnLeafFace, barnLeafTop } from '../../lib/opening-walls';
import { landingLayout, STAIR_STEP_COUNT, stairSteps, winderLayout } from '../../lib/stairs';
import { windowSillHeight } from '../../lib/street';
import { type BuilderContext, EDGE, material, mergeParts, mesh, softBox } from '../builder-utils';
import { markOcclusionOverlayMaterial } from '../occlusion-overlays';
import { EXTERIOR_SILL_KEY, HEAD_TRIM_DEPTH, REVEAL_BOARD, REVEAL_FILL_KEY, REVEAL_HEAD_KEY, SHUTTER_SIDE, WALL_FACE_PARTS } from '../reveals';
import type * as ThreeNS from 'three';

/**
 * Door and window meshes are built to the item's `height` (and a window's
 * `sillHeight`) exactly as the wall holes are cut, so frame and hole stay
 * flush (#212). The furniture effect hands them values already fitted to
 * the storey (`fitOpeningToStorey`, #277), so on a 2 m storey the door is
 * the 1.95 m of its hole rather than 2.05 m through the ceiling.
 */
/** Between a door's open leaf and its jamb: no shared face to z-fight. */
const DOOR_LEAF_JAMB_GAP = 0.004;
/** How far an archway's casings stand proud of a partition's faces, and its reveal fill's soffit over the head's. */
const ARCH_PROUD = 0.002;
/** A tall window's transom, as a share of its height from the sill. */
const TALL_WINDOW_TRANSOM = 0.78;
/** Between a double door's two leaves where they meet. */
const DOOR_LEAF_MEETING_GAP = 0.004;

/** How tall a door's head trim is, and how far it runs past the lining each side. */
const HEAD_TRIM_HEIGHT = 0.07;
const HEAD_TRIM_OVERHANG = 0.035;
/** Between the top of the opening and the trim's underside. */
const HEAD_TRIM_LIFT = 0.002;

/** The storey height a builder assumes when it is given none. */
const DEFAULT_STOREY = 3;

/**
 * The moulded board over a door on the facade (#758). Only a door set into
 * a reveal gets one (`createFurnitureModel`), built hidden: `setBackOpening`
 * shows it on the outdoor face of the wall plane, over the opening and its
 * lining. None on a barn door, which is never set back, nor where it would
 * reach the ceiling of a low storey.
 */
export function addDoorHeadTrim({ THREE, item, hasCollision, opacity, storeyHeight }: BuilderContext, group: ThreeNS.Group): void {
  if (item.type !== 'door' || doorStyle(item) === 'barn') return;
  if (item.height + HEAD_TRIM_LIFT + HEAD_TRIM_HEIGHT > (storeyHeight ?? DEFAULT_STOREY) - HEAD_TRIM_LIFT) return;
  const trimMat = material(THREE, 0xf2efe8, hasCollision, opacity, { roughness: 0.6 });
  const width = item.width + 2 * (REVEAL_BOARD + HEAD_TRIM_OVERHANG);
  const trim = mesh(THREE, softBox(THREE, width, HEAD_TRIM_HEIGHT, HEAD_TRIM_DEPTH, EDGE.wood), trimMat);
  trim.position.set(0, item.height + HEAD_TRIM_LIFT + HEAD_TRIM_HEIGHT / 2, 0);
  trim.userData[REVEAL_HEAD_KEY] = true;
  trim.visible = false;
  group.add(trim);
}

/**
 * A plain leaf with a panel moulding (#758): four raised panels on each
 * face, two tall below and two short above, merged with the slab into one
 * geometry, so the leaf is still one draw. Centred on x and z, standing on
 * y = 0, `w` × `h` × `t`. The panels sink a millimetre into the slab, so no
 * face of theirs shares one of its faces (#276).
 */
function panelledLeaf(THREE: BuilderContext['THREE'], w: number, h: number, t: number): ThreeNS.BufferGeometry {
  const slab = new THREE.BoxGeometry(w, h, t);
  slab.translate(0, h / 2, 0);
  const parts: ThreeNS.BufferGeometry[] = [slab];
  // Proud of the slab by less than the leaf's gap at its jamb, so a leaf swung square still clears it.
  const raise = 0.0035;
  for (const z of [-1, 1]) {
    for (const dx of [-1, 1]) {
      for (const [y, ph] of [[h * 0.29, h * 0.4], [h * 0.75, h * 0.28]] as const) {
        parts.push(placedBox(THREE, w * 0.3, ph, raise, dx * w * 0.2, y, z * (t / 2 + raise / 2 - 0.001), 0.0012));
      }
    }
  }
  return mergeParts(THREE, parts);
}

/** A door, by its type (#922, #1034): one leaf, two, a sliding pane, an open archway, and the doors of Catalogue II. */
export function buildDoor(ctx: BuilderContext): ThreeNS.Group {
  switch (doorStyle(ctx.item)) {
    case 'double':
      return buildDoubleDoor(ctx);
    case 'sliding':
      return buildSlidingDoor(ctx);
    case 'arch':
      return buildArchway(ctx);
    case 'single':
      return buildSingleDoor(ctx);
    case 'french':
      return buildDoubleDoor(ctx, true);
    case 'glazed':
      return buildSingleDoor(ctx, true);
    case 'barn':
      return buildBarnDoor(ctx);
    case 'pocket':
      return buildPocketDoor(ctx);
    case 'bifold':
      return buildBifoldDoor(ctx);
    case 'garage':
      return buildGarageDoor(ctx);
    case 'sidelights':
      return buildSidelightDoor(ctx);
  }
}

/** Door glass, as the sliding door's: it casts no shadow, or the shadow pass would plug the opening (#551). */
function doorGlass(THREE: BuilderContext['THREE'], hasCollision: boolean): ThreeNS.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x90caf9,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: hasCollision ? 0.5 : 0.35,
  });
}

/** A glazed leaf's bottom rail, as a share of its height: a solid kick panel under the glass. */
const GLAZED_KICK_SHARE = 0.22;
/** A glazed leaf's stiles and top rail, metres. */
const GLAZED_STILE = 0.08;

/**
 * A glazed leaf (#1034): stiles and rails round one tall pane, with
 * `bars` glazing bars across it, the timber merged into one mesh. Centred
 * on x and z, standing on y = 0, `w` × `h` × `t`. `kick` keeps a solid
 * panel under the glass (a garden door); without it the glass runs nearly to the floor.
 */
function glazedLeaf(
  THREE: BuilderContext['THREE'],
  w: number,
  h: number,
  t: number,
  frameMat: ThreeNS.Material,
  glassMat: ThreeNS.Material,
  bars: number,
  kick = GLAZED_KICK_SHARE
): ThreeNS.Group {
  const group = new THREE.Group();
  const stile = Math.min(GLAZED_STILE, w * 0.2);
  const bottom = Math.max(stile * 1.4, h * kick);
  const glassW = Math.max(0.01, w - 2 * stile);
  const glassH = Math.max(0.01, h - bottom - stile);
  const part = (pw: number, ph: number, pd: number, x: number, y: number) => {
    const geo = softBox(THREE, pw, ph, pd, EDGE.wood);
    geo.translate(x, y, 0);
    return geo;
  };
  const parts = [
    part(stile, h, t, -w / 2 + stile / 2, h / 2),
    part(stile, h, t, w / 2 - stile / 2, h / 2),
    part(glassW, stile, t, 0, h - stile / 2),
    part(glassW, bottom, t, 0, bottom / 2),
  ];
  for (let i = 1; i <= bars; i++) parts.push(part(glassW, 0.025, t * 0.6, 0, bottom + (glassH * i) / (bars + 1)));
  group.add(mesh(THREE, mergeParts(THREE, parts), frameMat));
  const glass = mesh(THREE, new THREE.BoxGeometry(glassW, glassH, t * 0.25), glassMat);
  glass.position.set(0, bottom + glassH / 2, 0);
  glass.castShadow = false;
  group.add(glass);
  return group;
}

/** The jambs either side and the lintel over the top, flush with the wall hole. */
function addDoorFrame(THREE: BuilderContext['THREE'], group: ThreeNS.Group, item: BuilderContext['item'], frameMat: ThreeNS.Material, lintel = true): void {
  const sideGeo = new THREE.BoxGeometry(DOOR_FRAME, item.height, item.depth);
  for (const dx of [-1, 1]) {
    const side = mesh(THREE, sideGeo, frameMat);
    side.position.set(dx * (item.width / 2 - DOOR_FRAME / 2), item.height / 2, 0);
    group.add(side);
  }
  if (!lintel) return;
  const head = mesh(THREE, new THREE.BoxGeometry(item.width, DOOR_FRAME, item.depth), frameMat);
  head.position.set(0, item.height - DOOR_FRAME / 2, 0);
  group.add(head);
}

/**
 * Two leaves meeting in the middle (#922), each on a pivot of its own named
 * `DOOR_LEAF_NAME`, so EXPLORE swings both. The +X leaf runs back towards
 * −X from its hinge, so it turns the other way (`DOOR_LEAF_PARTS` sign −1).
 * Each leaf reaches back past its pivot to just short of the casing, so no
 * slit of light shows down the jamb while it is shut.
 */
function buildDoubleDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext, glazed = false): ThreeNS.Group {
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.7 });
  // A French door's leaves are glazed (#1034): one glass, shared by both.
  const glassMat = glazed ? doorGlass(THREE, hasCollision) : null;
  const handleMat = material(THREE, 0xd7c483, hasCollision, opacity, { metalness: 1, roughness: 0.2 });
  const leafThickness = item.depth * 0.5;
  const hingeX = -item.width / 2 + DOOR_FRAME + leafThickness / 2 + DOOR_LEAF_JAMB_GAP;
  // Each leaf from just inside its casing to just short of the middle.
  const leafWidth = -hingeX - DOOR_LEAF_MEETING_GAP;
  const back = hingeX - (-item.width / 2 + DOOR_FRAME + DOOR_LEAF_MEETING_GAP);
  const leafGeo = glazed ? null : panelledLeaf(THREE, leafWidth + back, item.height * 0.97, leafThickness);
  const side = item.swingOut ? -1 : undefined;
  const handleGeo = new THREE.SphereGeometry(0.04, 12, 10);
  for (const sign of [1, -1] as const) {
    const pivot = new THREE.Group();
    pivot.name = DOOR_LEAF_NAME;
    DOOR_LEAF_PARTS.set(pivot, { ...(sign === -1 ? { sign } : {}), ...(side ? { side } : {}) });
    pivot.position.set(sign * hingeX, 0, 0);
    group.add(pivot);
    if (glassMat) {
      const leaf = glazedLeaf(THREE, leafWidth + back, item.height * 0.97, leafThickness, frameMat, glassMat, 3, 0.14);
      leaf.position.set((sign * (leafWidth - back)) / 2, item.height * 0.015, 0);
      pivot.add(leaf);
    } else if (leafGeo) {
      const slab = mesh(THREE, leafGeo, frameMat);
      slab.position.set((sign * (leafWidth - back)) / 2, item.height * 0.015, 0);
      pivot.add(slab);
    }
    const handle = mesh(THREE, handleGeo, handleMat);
    handle.position.set(sign * (leafWidth - 0.08), item.height * 0.5, item.depth * 0.28);
    pivot.add(handle);
  }
  addDoorFrame(THREE, group, item, frameMat);
  return group;
}

/**
 * Two glazed panes in the frame (#922), one either side of the wall's
 * centre line as the plan draws them: −X fixed, +X sliding behind it. The
 * sliding pane is the door's `DOOR_LEAF_NAME` part with a slide (`DOOR_LEAF_PARTS`),
 * so EXPLORE slides it open instead of turning it.
 */
function buildSlidingDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.5 });
  const glassMat = markOcclusionOverlayMaterial(new THREE.MeshStandardMaterial({
    color: 0x90caf9,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: hasCollision ? 0.5 : 0.35,
  }));
  const inner = item.width - 2 * DOOR_FRAME;
  const paneWidth = inner * SLIDING_PANE_SHARE;
  const paneHeight = item.height - DOOR_FRAME;
  const paneDepth = item.depth * 0.18;
  const rail = 0.05;
  const offset = item.depth / 6;
  const paneGeo = {
    glass: new THREE.BoxGeometry(paneWidth - 2 * rail, paneHeight - 2 * rail, paneDepth * 0.4),
    stile: new THREE.BoxGeometry(rail, paneHeight, paneDepth),
    bar: new THREE.BoxGeometry(paneWidth - 2 * rail, rail, paneDepth),
  };
  for (const side of [-1, 1] as const) {
    const pane = new THREE.Group();
    // −X pane on the −Z side, +X pane on the +Z side: the plan's offsets.
    pane.position.set(side * (inner - paneWidth) / 2, 0, side * offset);
    const glass = mesh(THREE, paneGeo.glass, glassMat);
    glass.position.set(0, paneHeight / 2, 0);
    // Like window glass: the shadow pass would plug the opening (#551).
    glass.castShadow = false;
    pane.add(glass);
    for (const dx of [-1, 1]) {
      const stile = mesh(THREE, paneGeo.stile, frameMat);
      stile.position.set(dx * (paneWidth / 2 - rail / 2), paneHeight / 2, 0);
      pane.add(stile);
    }
    for (const y of [rail / 2, paneHeight - rail / 2]) {
      const bar = mesh(THREE, paneGeo.bar, frameMat);
      bar.position.set(0, y, 0);
      pane.add(bar);
    }
    if (side === 1) {
      pane.name = DOOR_LEAF_NAME;
      DOOR_LEAF_PARTS.set(pane, { slide: -(inner - paneWidth) });
    }
    group.add(pane);
  }
  addDoorFrame(THREE, group, item, frameMat);
  return group;
}

/**
 * An open archway (#922): no leaf, casings up both jambs, and the head filled
 * in down to the arch's curve (`archHead`), which springs from the casings'
 * inner faces so the two meet without a step. The wall's hole stays the
 * rectangle every opening cuts; the head covers its top corners. Casings
 * and head run a hair deeper than a partition is thick, so the hole's square
 * corners show on neither face of one. In an outer wall the frame is set
 * back into its reveal: a second head (`REVEAL_FILL_KEY`) fills the reveal
 * between the facade and the frame, so the facade's hole reads as an arch
 * too (three/reveals.ts `setBackOpening`).
 */
function buildArchway({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.85 });
  const half = item.width / 2;
  const inner = Math.max(0, half - DOOR_FRAME);
  const depth = Math.max(item.depth, INTERIOR_WALL_THICKNESS + 2 * ARCH_PROUD);
  const { spring, crown, rise } = archHead(inner * 2, item.height);
  if (rise > 0) {
    // The circle through both springing points and the crown.
    const radius = (rise * rise + inner * inner) / (2 * rise);
    const centreY = crown - radius;
    const headShape = (lift: number) => {
      const r = radius + lift;
      const startAngle = Math.asin(Math.max(-1, Math.min(1, inner / r)));
      const shape = new THREE.Shape();
      shape.moveTo(half, spring);
      shape.lineTo(half, item.height);
      shape.lineTo(-half, item.height);
      shape.lineTo(-half, spring);
      // Back along the arch, from the −X springing over the crown: clockwise.
      shape.absarc(0, centreY, r, Math.PI / 2 + startAngle, Math.PI / 2 - startAngle, true);
      shape.lineTo(half, spring);
      return shape;
    };
    const head = mesh(THREE, new THREE.ExtrudeGeometry(headShape(0), { depth, bevelEnabled: false, curveSegments: 24 }), frameMat);
    head.position.set(0, 0, -depth / 2);
    group.add(head);
    // Its soffit a couple of millimetres above the head's, where the two overlap.
    const fill = mesh(THREE, new THREE.ExtrudeGeometry(headShape(ARCH_PROUD), { depth: 1, bevelEnabled: false, curveSegments: 24 }), frameMat);
    fill.userData[REVEAL_FILL_KEY] = depth / 2;
    fill.visible = false;
    group.add(fill);
  }
  // Casings up to the springing, where the head takes over.
  const jambHeight = rise > 0 ? spring : item.height;
  const jambGeo = new THREE.BoxGeometry(DOOR_FRAME, jambHeight, depth);
  for (const dx of [-1, 1]) {
    const side = mesh(THREE, jambGeo, frameMat);
    side.position.set(dx * (half - DOOR_FRAME / 2), jambHeight / 2, 0);
    group.add(side);
  }
  return group;
}

function buildSingleDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext, glazed = false): ThreeNS.Group {
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.7 });
  const handleMat = material(THREE, 0xd7c483, hasCollision, opacity, { metalness: 1, roughness: 0.2 });

  const frameThickness = 0.06;
  // The leaf turns on its hinge jamb (local −X; a mirrored door's group is
  // flipped, so +X) in a pivot of its own, which EXPLORE swings open (#605,
  // three/door-leaves.ts). At rest it is shut, as the plan, the exports and
  // DESIGN show it. The pivot stands half a leaf's thickness inside the
  // jamb's face, plus a gap, so the leaf swung square clears the frame and
  // never shares its face (#276).
  const leafWidth = item.width * 0.95;
  const leafThickness = item.depth * 0.5;
  const hingeX = -item.width / 2 + frameThickness + leafThickness / 2 + DOOR_LEAF_JAMB_GAP;
  const pivot = new THREE.Group();
  pivot.name = DOOR_LEAF_NAME;
  // A door set to open out always opens that way in EXPLORE (#917).
  if (item.swingOut) DOOR_LEAF_PARTS.set(pivot, { side: -1 });
  pivot.position.set(hingeX, 0, 0);
  group.add(pivot);

  // Door slab (almost as wide and tall as the wall opening), where it always stood;
  // a glazed door's leaf is a frame round a tall pane in the same place (#1034).
  if (glazed) {
    const leaf = glazedLeaf(THREE, leafWidth, item.height * 0.97, leafThickness, frameMat, doorGlass(THREE, hasCollision), 2);
    leaf.position.set(-hingeX, item.height * 0.015, 0);
    pivot.add(leaf);
  } else {
    const slab = mesh(THREE, panelledLeaf(THREE, leafWidth, item.height * 0.97, leafThickness), frameMat);
    slab.position.set(-hingeX, item.height * 0.015, 0);
    pivot.add(slab);
  }

  // Frame around the slab — three thin boxes (left, right, top).
  const sideGeo = new THREE.BoxGeometry(frameThickness, item.height, item.depth);
  for (const dx of [-1, 1]) {
    const side = mesh(THREE, sideGeo, frameMat);
    side.position.set(dx * (item.width / 2 - frameThickness / 2), item.height / 2, 0);
    group.add(side);
  }
  const lintel = mesh(
    THREE,
    new THREE.BoxGeometry(item.width, frameThickness, item.depth),
    frameMat
  );
  lintel.position.set(0, item.height - frameThickness / 2, 0);
  group.add(lintel);

  // Handle, on the leaf.
  const handle = mesh(THREE, new THREE.SphereGeometry(0.04, 12, 10), handleMat);
  handle.position.set(item.width * 0.35 - hingeX, item.height * 0.5, item.depth * 0.28);
  pivot.add(handle);

  return group;
}

// ---------------------------------------------------------------------------
// Catalogue II doors (#1034)
// ---------------------------------------------------------------------------

/** A barn door's rail over the opening, metres tall. */
const BARN_RAIL = 0.05;

/** A box geometry `w` × `h` × `d` with soft edges, moved to (x, y, z): one part for `mergeParts`. */
function placedBox(THREE: BuilderContext['THREE'], w: number, h: number, d: number, x: number, y: number, z: number, edge: number = EDGE.wood): ThreeNS.BufferGeometry {
  const geo = softBox(THREE, w, h, d, edge);
  geo.translate(x, y, z);
  return geo;
}

/**
 * A barn door (#1034): a plank leaf with a Z brace hung from a black rail,
 * which runs on over the wall to where the leaf slides open (local +X). The
 * leaf is the door's `DOOR_LEAF_NAME` part with a slide, so EXPLORE runs it
 * along the rail; the opening is then clear its whole width. Leaf, rail and
 * fittings are one wall-face part (`barn`, built with +z away from the
 * wall) and the casings another (`barn-trim`): `placeWallFaceParts` hangs
 * them on a partition's +z face, or on the inside of an outer wall, close
 * along its plane past a thin trim. As built they stand as on a partition.
 */
function buildBarnDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const woodMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.8 });
  const ironMat = material(THREE, 0x2b2b2b, hasCollision, opacity, { roughness: 0.4, metalness: 1 });
  const trim = new THREE.Group();
  addDoorFrame(THREE, trim, item, woodMat);
  WALL_FACE_PARTS.set(trim, 'barn-trim');
  group.add(trim);
  const hung = new THREE.Group();
  WALL_FACE_PARTS.set(hung, 'barn');
  hung.position.z = barnLeafFace(false, item.depth);
  group.add(hung);
  const leafZ = BARN_STANDOFF + BARN_LEAF / 2;
  const railTop = item.height + BARN_RAIL_RISE;
  const leafTop = barnLeafTop(item.height);
  const leafHeight = leafTop - 0.01;
  // The rail, over the opening and the wall the leaf parks on.
  const railLength = item.width * 2;
  const rail = mesh(THREE, new THREE.BoxGeometry(railLength, BARN_RAIL * 0.5, 0.012), ironMat);
  rail.position.set(item.width / 2, railTop - BARN_RAIL * 0.25, 0.006);
  hung.add(rail);

  const leaf = new THREE.Group();
  leaf.name = DOOR_LEAF_NAME;
  DOOR_LEAF_PARTS.set(leaf, { slide: item.width - DOOR_FRAME });
  hung.add(leaf);
  // Vertical boards with a hair between them, then the Z brace on the room face.
  const boards = 5;
  const boardW = item.width / boards;
  const planks: ThreeNS.BufferGeometry[] = [];
  for (let i = 0; i < boards; i++) {
    planks.push(placedBox(THREE, boardW - 0.006, leafHeight, BARN_LEAF * 0.7, -item.width / 2 + boardW * (i + 0.5), 0.01 + leafHeight / 2, leafZ - BARN_LEAF * 0.15));
  }
  const brace = 0.12;
  const braceZ = leafZ + BARN_LEAF * 0.35;
  const braceW = item.width - 0.04;
  for (const y of [0.01 + 0.16, 0.01 + leafHeight - 0.16]) planks.push(placedBox(THREE, braceW, brace, BARN_LEAF * 0.3, 0, y, braceZ));
  const span = leafHeight - 0.32 - brace;
  const diagonal = Math.hypot(braceW - brace, span);
  const diag = softBox(THREE, diagonal, brace * 0.8, BARN_LEAF * 0.3, EDGE.wood);
  diag.rotateZ(Math.atan2(span, braceW - brace));
  diag.translate(0, 0.01 + leafHeight / 2, braceZ);
  planks.push(diag);
  leaf.add(mesh(THREE, mergeParts(THREE, planks), woodMat));
  // Two hangers over the rail and a long pull on the room face.
  const fittings: ThreeNS.BufferGeometry[] = [];
  for (const x of [-item.width * 0.32, item.width * 0.32]) {
    fittings.push(placedBox(THREE, 0.05, 0.2, 0.01, x, leafTop - 0.04, 0.012, 0.002));
    const wheel = new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12);
    wheel.rotateX(Math.PI / 2);
    wheel.translate(x, railTop - 0.005, 0.02);
    fittings.push(wheel);
  }
  const pull = new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8);
  pull.translate(-item.width / 2 + 0.1, item.height * 0.5, braceZ + BARN_LEAF * 0.15 + 0.03);
  fittings.push(pull);
  leaf.add(mesh(THREE, mergeParts(THREE, fittings), ironMat));
  return group;
}

/** A pocket door's leaf, metres thick: it slides into a cavity in the wall. */
const POCKET_LEAF = 0.04;

/**
 * A pocket door (#1034): one flush leaf in the middle of the wall, which
 * EXPLORE slides away into the wall beside the opening (local −X), where a
 * partition hides it; the opening is then clear its whole width.
 */
function buildPocketDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.6 });
  const pullMat = material(THREE, 0x3a3a3a, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  addDoorFrame(THREE, group, item, frameMat);
  const inner = Math.max(0.05, item.width - 2 * DOOR_FRAME);
  const height = item.height - DOOR_FRAME - 0.01;
  const leaf = new THREE.Group();
  leaf.name = DOOR_LEAF_NAME;
  // It reaches into the far jamb's rebate shut, and stops a hand's width out of the near one open.
  DOOR_LEAF_PARTS.set(leaf, { slide: -(inner - 0.06) });
  group.add(leaf);
  const parts = [placedBox(THREE, inner + 0.02, height, POCKET_LEAF, 0, 0.01 + height / 2, 0)];
  // Two shallow panels on each face.
  for (const z of [-1, 1]) {
    for (const [y, h] of [[0.01 + height * 0.28, height * 0.4], [0.01 + height * 0.74, height * 0.38]] as const) {
      parts.push(placedBox(THREE, inner * 0.7, h, 0.006, 0, y, z * (POCKET_LEAF / 2 + 0.002), 0.002));
    }
  }
  leaf.add(mesh(THREE, mergeParts(THREE, parts), frameMat));
  // Flush pulls on the leading edge, both faces.
  const pulls = [-1, 1].map((z) => placedBox(THREE, 0.03, 0.14, 0.006, inner / 2 - 0.06, item.height * 0.48, z * (POCKET_LEAF / 2 + 0.004), 0.002));
  leaf.add(mesh(THREE, mergeParts(THREE, pulls), pullMat));
  return group;
}

/** How far a bi-fold folds in EXPLORE, as a share of a quarter turn: its panels end nearly flat together. */
const BIFOLD_FOLD = 0.92;

/**
 * A bi-fold (#1034): two panels hinged together, the first on the −X jamb
 * (+X when mirrored). In EXPLORE the first turns away from the walker and
 * the second, a `DOOR_LEAF_NAME` part hung on it, folds back twice as far
 * (`sign` −2), so the pair stacks against the jamb (`BIFOLD_STACK`).
 */
function buildBifoldDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.6 });
  const handleMat = material(THREE, 0xd7c483, hasCollision, opacity, { metalness: 1, roughness: 0.2 });
  addDoorFrame(THREE, group, item, frameMat);
  const inner = Math.max(0.1, item.width - 2 * DOOR_FRAME);
  const thickness = Math.min(0.035, BIFOLD_STACK / 3);
  const panel = inner / 2 - DOOR_LEAF_JAMB_GAP * 2;
  const height = item.height - DOOR_FRAME - 0.01;
  const side = item.swingOut ? ({ side: -1 } as const) : {};
  const panelParts = () => {
    const parts = [placedBox(THREE, panel, height, thickness, panel / 2, 0.01 + height / 2, 0)];
    // Three raised panels down each face.
    for (const z of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        parts.push(placedBox(THREE, panel * 0.68, height * 0.26, 0.006, panel / 2, 0.01 + height * (0.19 + i * 0.31), z * (thickness / 2 + 0.002), 0.002));
      }
    }
    return mergeParts(THREE, parts);
  };
  const first = new THREE.Group();
  first.name = DOOR_LEAF_NAME;
  DOOR_LEAF_PARTS.set(first, { sign: BIFOLD_FOLD, ...side });
  first.position.set(-inner / 2 + DOOR_LEAF_JAMB_GAP, 0, 0);
  group.add(first);
  first.add(mesh(THREE, panelParts(), frameMat));
  const second = new THREE.Group();
  second.name = DOOR_LEAF_NAME;
  DOOR_LEAF_PARTS.set(second, { sign: -2 * BIFOLD_FOLD, ...side });
  second.position.set(panel + DOOR_LEAF_JAMB_GAP * 2, 0, 0);
  first.add(second);
  second.add(mesh(THREE, panelParts(), frameMat));
  // The knob by the fold, where a hand pushes it shut.
  const knob = mesh(THREE, new THREE.SphereGeometry(0.028, 10, 8), handleMat);
  knob.position.set(0.06, item.height * 0.5, thickness / 2 + 0.02);
  second.add(knob);
  return group;
}

/** A garage door's sections, top to bottom. */
const GARAGE_SECTIONS = 4;
/** How far a garage door tilts open: just short of level, under its head. */
const GARAGE_TILT = -Math.PI / 2 * 0.97;

/**
 * A garage door (#1034): ribbed sections across the opening, hung from a
 * pivot under the head. EXPLORE tilts it up and in (`tilt`) until it lies
 * under the ceiling, and the opening is clear its whole width.
 */
function buildGarageDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const panelMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.45, metalness: 0.2 });
  const trimMat = material(THREE, 0xf2f0ea, hasCollision, opacity, { roughness: 0.6 });
  addDoorFrame(THREE, group, item, trimMat);
  const inner = Math.max(0.1, item.width - 2 * DOOR_FRAME);
  const head = item.height - DOOR_FRAME;
  const height = head - 0.01;
  const pivot = new THREE.Group();
  pivot.name = DOOR_LEAF_NAME;
  DOOR_LEAF_PARTS.set(pivot, { tilt: GARAGE_TILT });
  pivot.position.set(0, head, 0);
  group.add(pivot);
  const thickness = 0.04;
  const section = height / GARAGE_SECTIONS;
  const parts: ThreeNS.BufferGeometry[] = [];
  for (let i = 0; i < GARAGE_SECTIONS; i++) {
    const y = -section * (i + 0.5);
    parts.push(placedBox(THREE, inner + 0.02, section - 0.008, thickness, 0, y, 0, 0.008));
    // A rib along each section, both faces.
    for (const z of [-1, 1]) parts.push(placedBox(THREE, inner - 0.06, section * 0.22, 0.01, 0, y, z * (thickness / 2 + 0.003), 0.003));
  }
  pivot.add(mesh(THREE, mergeParts(THREE, parts), panelMat));
  const handle = mesh(THREE, new THREE.BoxGeometry(0.16, 0.03, 0.03), material(THREE, 0x3a3a3a, hasCollision, opacity, { metalness: 1, roughness: 0.3 }));
  handle.position.set(0, -height + 0.2, -(thickness / 2 + 0.02));
  pivot.add(handle);
  return group;
}

/** The low panel under a side light's glass, metres. */
const SIDELIGHT_PANEL = 0.5;

/**
 * A front door with side lights (#1034): a panelled leaf between two posts,
 * hung on the −X post (+X when mirrored), with a fixed glazed light either
 * side over a low panel. The leaf is as wide as `sidelightLeafWidth`, where
 * the plan, the swing clearance and the walk gap put it.
 */
function buildSidelightDoor({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const leafMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.45 });
  const trimMat = material(THREE, 0xf4f1ea, hasCollision, opacity, { roughness: 0.6 });
  const brassMat = material(THREE, 0xd7c483, hasCollision, opacity, { metalness: 1, roughness: 0.2 });
  const glassMat = doorGlass(THREE, hasCollision);
  addDoorFrame(THREE, group, item, trimMat);
  const half = item.width / 2;
  const leaf = sidelightLeafWidth(item.width);
  const head = item.height - DOOR_FRAME;
  // The posts either side of the leaf, outside its span.
  const postGeo = new THREE.BoxGeometry(DOOR_FRAME, head, item.depth);
  for (const dx of [-1, 1]) {
    const post = mesh(THREE, postGeo, trimMat);
    post.position.set(dx * (leaf / 2 + DOOR_FRAME / 2), head / 2, 0);
    group.add(post);
  }
  // The side lights: a panel, then the glass up to the head.
  const lightW = Math.max(0.02, half - DOOR_FRAME - leaf / 2 - DOOR_FRAME);
  const lightX = (half - DOOR_FRAME + leaf / 2 + DOOR_FRAME) / 2;
  const glassH = Math.max(0.02, head - SIDELIGHT_PANEL);
  for (const dx of [-1, 1]) {
    const panel = mesh(THREE, softBox(THREE, lightW, SIDELIGHT_PANEL, item.depth * 0.5, EDGE.wood), trimMat);
    panel.position.set(dx * lightX, SIDELIGHT_PANEL / 2, 0);
    group.add(panel);
    const glass = mesh(THREE, new THREE.BoxGeometry(lightW, glassH, item.depth * 0.15), glassMat);
    glass.position.set(dx * lightX, SIDELIGHT_PANEL + glassH / 2, 0);
    glass.castShadow = false;
    group.add(glass);
  }
  // The leaf, on its pivot at the −X post's face.
  const thickness = item.depth * 0.5;
  const hingeX = -leaf / 2 + thickness / 2 + DOOR_LEAF_JAMB_GAP;
  const pivot = new THREE.Group();
  pivot.name = DOOR_LEAF_NAME;
  if (item.swingOut) DOOR_LEAF_PARTS.set(pivot, { side: -1 });
  pivot.position.set(hingeX, 0, 0);
  group.add(pivot);
  const leafW = leaf - thickness - 2 * DOOR_LEAF_JAMB_GAP;
  const leafH = head - 0.01;
  const centre = -hingeX;
  const parts = [placedBox(THREE, leafW, leafH, thickness, centre, 0.01 + leafH / 2, 0)];
  // Four raised panels on each face, and a small light high up.
  const glazeH = leafH * 0.2;
  for (const z of [-1, 1]) {
    for (const dx of [-1, 1]) {
      for (const [y, h] of [[0.01 + leafH * 0.22, leafH * 0.3], [0.01 + leafH * 0.56, leafH * 0.26]] as const) {
        parts.push(placedBox(THREE, leafW * 0.34, h, 0.008, centre + dx * leafW * 0.21, y, z * (thickness / 2 + 0.003), 0.003));
      }
    }
  }
  pivot.add(mesh(THREE, mergeParts(THREE, parts), leafMat));
  const lite = mesh(THREE, new THREE.BoxGeometry(leafW * 0.7, glazeH, thickness + 0.004), glassMat);
  lite.position.set(centre, 0.01 + leafH * 0.82, 0);
  lite.castShadow = false;
  pivot.add(lite);
  // Brass furniture: a knob, a letter plate.
  const knob = mesh(THREE, new THREE.SphereGeometry(0.04, 12, 10), brassMat);
  knob.position.set(centre + leafW / 2 - 0.09, item.height * 0.48, thickness / 2 + 0.04);
  pivot.add(knob);
  const knobOut = knob.clone();
  knobOut.position.z = -knob.position.z;
  pivot.add(knobOut);
  const plate = mesh(THREE, new THREE.BoxGeometry(0.26, 0.05, 0.01), brassMat);
  plate.position.set(centre, item.height * 0.4, -(thickness / 2 + 0.01));
  pivot.add(plate);
  return group;
}

export function buildWindow(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const group = new THREE.Group();
  const frameMat = material(THREE, 0xf5f5f5, hasCollision, opacity, { roughness: 0.5 });
  const sillMat = material(THREE, 0xe6e6e6, hasCollision, opacity, { roughness: 0.6 });
  const glassMat = markOcclusionOverlayMaterial(new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: hasCollision ? 0.5 : 0.4,
  }));
  // Windows sit at their sill (own `sillHeight` or the shared datum), not on
  // the floor — the wall cuts read the same helper so the frame fills the
  // hole exactly (#212, #204); a sill dropped to fit a low storey arrives
  // here as the item's `sillHeight` (#277).
  const sillHeight = windowSillHeight(item);
  const frameThickness = WINDOW_FRAME;
  const style = windowStyle(item);
  // A round or an arched window has a shaped frame of its own (#1034).
  if (style === 'round') return buildRoundWindow(ctx, sillHeight, frameMat, glassMat);
  if (style === 'arched') return buildArchedWindow(ctx, sillHeight, frameMat, sillMat, glassMat, frameThickness);
  // Glass pane.
  const glass = mesh(
    THREE,
    new THREE.BoxGeometry(item.width * 0.93, item.height * 0.93, item.depth * 0.2),
    glassMat
  );
  glass.position.set(0, sillHeight + item.height / 2, 0);
  // The wall is cut around the window so the sun comes in (#132); the shadow
  // pass ignores opacity, so a casting pane would plug 93 % of that hole
  // again (#551). The frame and mullions still cast, like dormer glass (#369).
  glass.castShadow = false;
  glass.userData.litGlass = true;
  group.add(glass);

  // Outer frame (4 sides).
  const horizGeo = new THREE.BoxGeometry(item.width, frameThickness, item.depth);
  const top = mesh(THREE, horizGeo, frameMat);
  top.position.set(0, sillHeight + item.height - frameThickness / 2, 0);
  group.add(top);
  const bottom = mesh(THREE, horizGeo, frameMat);
  bottom.position.set(0, sillHeight + frameThickness / 2, 0);
  group.add(bottom);

  const vertGeo = new THREE.BoxGeometry(frameThickness, item.height, item.depth);
  for (const dx of [-1, 1]) {
    const side = mesh(THREE, vertGeo, frameMat);
    side.position.set(dx * (item.width / 2 - frameThickness / 2), sillHeight + item.height / 2, 0);
    group.add(side);
  }

  // Cross mullion — vertical + horizontal — for the classic 4-pane look;
  // a tall window has a transom high up instead, a fixed one no bars (#922);
  // a shuttered one is a four-pane window, and the rest bring their own (#1034).
  const mullionThickness = frameThickness * 0.5;
  if (style === 'standard' || style === 'shuttered') {
    const vMullion = mesh(
      THREE,
      new THREE.BoxGeometry(mullionThickness, item.height * 0.93, item.depth * 0.55),
      frameMat
    );
    vMullion.position.set(0, sillHeight + item.height / 2, 0);
    group.add(vMullion);
  }
  if (style === 'standard' || style === 'shuttered' || style === 'tall') {
    const hMullion = mesh(
      THREE,
      new THREE.BoxGeometry(item.width * 0.93, mullionThickness, item.depth * 0.55),
      frameMat
    );
    hMullion.position.set(0, sillHeight + item.height * (style === 'tall' ? TALL_WINDOW_TRANSOM : 0.5), 0);
    group.add(hMullion);
  }

  addWindowDetails(ctx, group, style, sillHeight, frameMat, frameThickness);

  // Outer sill — the ledge under the window. The wall below it is the
  // wall itself: the hole starts at the sill (#212), so no filler (#362).
  // It stays on the wall plane when the window is set into a reveal (#758).
  addOutsideSill(THREE, group, item, sillHeight, sillMat, frameThickness);

  return group;
}

// ---------------------------------------------------------------------------
// Catalogue II windows (#1034)
// ---------------------------------------------------------------------------

/** A high strip window's panes: about this wide, divided by slim mullions. */
const STRIP_PANE = 0.6;
/** A casement sash's frame, metres, inside the window frame. */
const CASEMENT_SASH = 0.045;
/** Shutters: their thickness, and how far they stand off the wall's face. */
const SHUTTER_THICKNESS = 0.025;
const SHUTTER_STANDOFF = 0.008;
/** The shutters' paint, whatever the glass is tinted. */
const SHUTTER_COLOR = 0x56715f;

/** A sash's frame (its stiles and rails), metres: a sash window's two and a sliding window's two panes (#621). */
const WINDOW_SASH = 0.04;
/** How far a sash window's meeting rails stand above the middle of its frame, as a share of its height. */
const SASH_MEETING_LIFT = 0.04;
/** How far the horns of a sash window's upper sash run on below its meeting rail, metres. */
const SASH_HORN = 0.035;

/** A sash's frame round a pane, centred at (cx, cy) in the window's plane at depth z: two stiles and two rails. */
function sashFrame(THREE: BuilderContext['THREE'], w: number, h: number, depth: number, cx: number, cy: number, z: number): ThreeNS.BufferGeometry[] {
  return [
    placedBox(THREE, WINDOW_SASH, h, depth, cx - w / 2 + WINDOW_SASH / 2, cy, z, 0.003),
    placedBox(THREE, WINDOW_SASH, h, depth, cx + w / 2 - WINDOW_SASH / 2, cy, z, 0.003),
    placedBox(THREE, w - 2 * WINDOW_SASH, WINDOW_SASH, depth, cx, cy - h / 2 + WINDOW_SASH / 2, z, 0.003),
    placedBox(THREE, w - 2 * WINDOW_SASH, WINDOW_SASH, depth, cx, cy + h / 2 - WINDOW_SASH / 2, z, 0.003),
  ];
}

/**
 * A sash window (#621): two sashes that slide up and down, the upper one on
 * the −Z side, the lower one on +Z, their meeting rails overlapping a little
 * above the middle, each two panes wide with horns under the upper sash's
 * stiles, and a brass catch on the meeting rail.
 */
function addSashes({ THREE, item, hasCollision, opacity }: BuilderContext, group: ThreeNS.Group, sillHeight: number, frameMat: ThreeNS.Material, frameThickness: number): void {
  const innerW = item.width - 2 * frameThickness;
  const innerH = item.height - 2 * frameThickness;
  const bottom = sillHeight + frameThickness;
  const meet = bottom + innerH * (0.5 + SASH_MEETING_LIFT);
  const depth = item.depth * 0.22;
  const zOff = item.depth * WINDOW_SASH_OFFSET_SHARE;
  const upperH = bottom + innerH - (meet - WINDOW_SASH / 2);
  const lowerH = meet + WINDOW_SASH / 2 - bottom;
  const upperY = meet - WINDOW_SASH / 2 + upperH / 2;
  const lowerY = bottom + lowerH / 2;
  const parts: ThreeNS.BufferGeometry[] = [
    ...sashFrame(THREE, innerW, upperH, depth, 0, upperY, -zOff),
    ...sashFrame(THREE, innerW, lowerH, depth, 0, lowerY, zOff),
    // A glazing bar down the middle of each sash: two over two.
    placedBox(THREE, WINDOW_SASH * 0.5, upperH - 2 * WINDOW_SASH, depth * 0.7, 0, upperY, -zOff, 0.002),
    placedBox(THREE, WINDOW_SASH * 0.5, lowerH - 2 * WINDOW_SASH, depth * 0.7, 0, lowerY, zOff, 0.002),
  ];
  // The horns: the upper sash's stiles run on below its meeting rail.
  for (const dx of [-1, 1]) {
    parts.push(placedBox(THREE, WINDOW_SASH * 0.8, SASH_HORN, depth, dx * (innerW / 2 - WINDOW_SASH / 2), meet - WINDOW_SASH / 2 - SASH_HORN / 2, -zOff, 0.003));
  }
  group.add(mesh(THREE, mergeParts(THREE, parts), frameMat));
  const brassMat = material(THREE, hasCollision ? 0xff0000 : 0xc9a227, hasCollision, opacity, { metalness: 1, roughness: 0.35 });
  const catches = mergeParts(THREE, [
    placedBox(THREE, 0.07, 0.012, 0.03, 0, meet + WINDOW_SASH / 2 + 0.006, zOff + depth / 2 - 0.01, 0.003),
    placedBox(THREE, 0.04, 0.02, 0.012, 0, bottom + WINDOW_SASH + 0.03, zOff + depth / 2 + 0.006, 0.003),
  ]);
  group.add(mesh(THREE, catches, brassMat));
}

/**
 * A sliding window (#621): two panes in their own frames that slide side to
 * side, overlapping in the middle, the −X one on the −Z side (as the plan
 * draws them, `openingPlanMarks`), with a pull on each meeting stile.
 */
function addSlidingPanes({ THREE, item, hasCollision, opacity }: BuilderContext, group: ThreeNS.Group, sillHeight: number, frameMat: ThreeNS.Material, frameThickness: number): void {
  const inner = item.width / 2 - frameThickness;
  const innerH = item.height - 2 * frameThickness;
  const pane = inner * 2 * SLIDING_WINDOW_PANE_SHARE;
  const midY = sillHeight + item.height / 2;
  const depth = item.depth * 0.22;
  const zOff = item.depth * WINDOW_SASH_OFFSET_SHARE;
  const parts: ThreeNS.BufferGeometry[] = [
    ...sashFrame(THREE, pane, innerH, depth, -inner + pane / 2, midY, -zOff),
    ...sashFrame(THREE, pane, innerH, depth, inner - pane / 2, midY, zOff),
  ];
  group.add(mesh(THREE, mergeParts(THREE, parts), frameMat));
  const pullMat = material(THREE, hasCollision ? 0xff0000 : 0x3a3a3a, hasCollision, opacity, { metalness: 1, roughness: 0.3 });
  const pulls = mergeParts(THREE, [
    placedBox(THREE, 0.015, 0.12, 0.015, -inner + pane - WINDOW_SASH / 2, midY, -zOff - depth / 2 - 0.0075, 0.004),
    placedBox(THREE, 0.015, 0.12, 0.015, inner - pane + WINDOW_SASH / 2, midY, zOff + depth / 2 + 0.0075, 0.004),
  ]);
  group.add(mesh(THREE, pulls, pullMat));
}

/** The parts the window styles of #1034 add inside the frame: casement sashes, strip mullions, shutters; and those of #621. */
function addWindowDetails(
  ctx: BuilderContext,
  group: ThreeNS.Group,
  style: ReturnType<typeof windowStyle>,
  sillHeight: number,
  frameMat: ThreeNS.Material,
  frameThickness: number
): void {
  const { THREE, item, hasCollision, opacity } = ctx;
  const innerW = item.width - 2 * frameThickness;
  const innerH = item.height - 2 * frameThickness;
  const midY = sillHeight + item.height / 2;
  if (style === 'sash') {
    addSashes(ctx, group, sillHeight, frameMat, frameThickness);
    return;
  }
  if (style === 'slider') {
    addSlidingPanes(ctx, group, sillHeight, frameMat, frameThickness);
    return;
  }
  if (style === 'strip') {
    // Slim mullions dividing the run into panes of about STRIP_PANE.
    const panes = Math.max(2, Math.round(innerW / STRIP_PANE));
    const parts: ThreeNS.BufferGeometry[] = [];
    for (let i = 1; i < panes; i++) {
      parts.push(placedBox(THREE, frameThickness * 0.5, innerH, item.depth * 0.55, -innerW / 2 + (innerW * i) / panes, midY, 0, 0.002));
    }
    group.add(mesh(THREE, mergeParts(THREE, parts), frameMat));
    return;
  }
  if (style === 'casement') {
    // Two side-hung sashes, each a frame proud of the glass, meeting on a
    // centre mullion, with a lever handle on the inside.
    const sashW = innerW / 2;
    const parts: ThreeNS.BufferGeometry[] = [placedBox(THREE, frameThickness * 0.6, innerH, item.depth * 0.7, 0, midY, 0, 0.002)];
    for (const dx of [-1, 1]) {
      const cx = dx * sashW / 2;
      parts.push(
        placedBox(THREE, CASEMENT_SASH, innerH, item.depth * 0.45, cx - sashW / 2 + CASEMENT_SASH / 2, midY, 0, 0.003),
        placedBox(THREE, CASEMENT_SASH, innerH, item.depth * 0.45, cx + sashW / 2 - CASEMENT_SASH / 2, midY, 0, 0.003),
        placedBox(THREE, sashW - 2 * CASEMENT_SASH, CASEMENT_SASH, item.depth * 0.45, cx, sillHeight + frameThickness + CASEMENT_SASH / 2, 0, 0.003),
        placedBox(THREE, sashW - 2 * CASEMENT_SASH, CASEMENT_SASH, item.depth * 0.45, cx, sillHeight + item.height - frameThickness - CASEMENT_SASH / 2, 0, 0.003)
      );
    }
    group.add(mesh(THREE, mergeParts(THREE, parts), frameMat));
    const handleMat = material(THREE, 0x3a3a3a, hasCollision, opacity, { metalness: 1, roughness: 0.3 });
    const handles = [-1, 1].map((dx) => placedBox(THREE, 0.02, 0.1, 0.02, dx * (frameThickness * 0.3 + 0.03), midY, item.depth * 0.35 + 0.012, 0.004));
    group.add(mesh(THREE, mergeParts(THREE, handles), handleMat));
    return;
  }
  if (style !== 'shuttered') return;
  // Louvred shutters folded back on the outside of the wall either side,
  // each half the window wide, on the wall plane: one wall-face part
  // (`shutters`, +z away from the wall) that `placeWallFaceParts` turns to
  // an outer wall's outdoor side and hides in a partition. They take no
  // part in the set-back into a reveal. As built they are on local −z.
  const shutterMat = material(THREE, hasCollision ? 0xff0000 : SHUTTER_COLOR, hasCollision, opacity, { roughness: 0.7 });
  const shutterW = item.width / 2;
  const z = SHUTTER_STANDOFF + SHUTTER_THICKNESS / 2;
  const rail = 0.05;
  const slats = Math.max(4, Math.round((item.height - 2 * rail) / 0.09));
  const shutters = new THREE.Group();
  WALL_FACE_PARTS.set(shutters, 'shutters');
  shutters.scale.z = -1;
  for (const dx of [-1, 1]) {
    const cx = dx * (item.width / 2 + SHUTTER_GAP + shutterW / 2);
    const parts: ThreeNS.BufferGeometry[] = [
      placedBox(THREE, rail, item.height, SHUTTER_THICKNESS, cx - shutterW / 2 + rail / 2, 0, 0),
      placedBox(THREE, rail, item.height, SHUTTER_THICKNESS, cx + shutterW / 2 - rail / 2, 0, 0),
      placedBox(THREE, shutterW - 2 * rail, rail, SHUTTER_THICKNESS, cx, item.height / 2 - rail / 2, 0),
      placedBox(THREE, shutterW - 2 * rail, rail, SHUTTER_THICKNESS, cx, -item.height / 2 + rail / 2, 0),
      placedBox(THREE, shutterW - 2 * rail, item.height * 0.06, SHUTTER_THICKNESS, cx, 0, 0),
    ];
    const pitch = (item.height - 2 * rail) / slats;
    for (let i = 0; i < slats; i++) {
      const slat = softBox(THREE, shutterW - 2 * rail, pitch * 0.8, SHUTTER_THICKNESS * 0.35, 0.002);
      slat.rotateX(-0.5);
      slat.translate(cx, -item.height / 2 + rail + pitch * (i + 0.5), 0);
      parts.push(slat);
    }
    const shutter = mesh(THREE, mergeParts(THREE, parts), shutterMat);
    shutter.position.set(0, midY, z);
    SHUTTER_SIDE.set(shutter, dx < 0 ? -1 : 1);
    shutters.add(shutter);
  }
  group.add(shutters);
}

/** The surround of a round or arched window round its glass, as a frame-coloured shape filling the wall's square hole. */
function surroundShape(
  THREE: BuilderContext['THREE'],
  item: BuilderContext['item'],
  sillHeight: number,
  cut: (shape: ThreeNS.Path, lift: number) => void,
  lift = 0
): ThreeNS.Shape {
  const half = item.width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-half, sillHeight);
  shape.lineTo(half, sillHeight);
  shape.lineTo(half, sillHeight + item.height);
  shape.lineTo(-half, sillHeight + item.height);
  shape.lineTo(-half, sillHeight);
  const hole = new THREE.Path();
  cut(hole, lift);
  shape.holes.push(hole);
  return shape;
}

/** How far a round or arched window's surround stands proud of a partition, and its reveal fill's opening inside the surround's. */
const SURROUND_PROUD = 0.002;

/**
 * Add a surround (`surroundShape`) to a window, and the matching reveal fill
 * (`REVEAL_FILL_KEY`), as the archway does: the wall's hole stays the
 * rectangle every opening cuts, the surround covers its corners, and in an
 * outer wall the fill carries the shape out to the facade.
 */
function addSurround(
  THREE: BuilderContext['THREE'],
  group: ThreeNS.Group,
  item: BuilderContext['item'],
  sillHeight: number,
  frameMat: ThreeNS.Material,
  cut: (shape: ThreeNS.Path, lift: number) => void
): void {
  const depth = item.depth;
  const surround = mesh(THREE, new THREE.ExtrudeGeometry(surroundShape(THREE, item, sillHeight, cut), { depth, bevelEnabled: false, curveSegments: 32 }), frameMat);
  surround.position.z = -depth / 2;
  group.add(surround);
  const fill = mesh(THREE, new THREE.ExtrudeGeometry(surroundShape(THREE, item, sillHeight, cut, SURROUND_PROUD), { depth: 1, bevelEnabled: false, curveSegments: 32 }), frameMat);
  fill.userData[REVEAL_FILL_KEY] = depth / 2;
  fill.visible = false;
  group.add(fill);
}

/** A round window's frame ring, metres wide. */
const ROUND_RING = 0.07;

/**
 * A round window (#1034): a disc of glass in a white ring, with a cross of
 * glazing bars, set in a surround that fills the square hole's corners.
 */
function buildRoundWindow(ctx: BuilderContext, sillHeight: number, frameMat: ThreeNS.Material, glassMat: ThreeNS.MeshStandardMaterial): ThreeNS.Group {
  const { THREE, item } = ctx;
  const group = new THREE.Group();
  const radius = Math.max(0.05, Math.min(item.width, item.height) / 2 - 0.02);
  const cy = sillHeight + item.height / 2;
  addSurround(THREE, group, item, sillHeight, frameMat, (hole, lift) => {
    hole.absarc(0, cy, radius + lift, 0, Math.PI * 2, true);
  });
  // The ring, a little proud of the surround on both faces.
  const ring = new THREE.Shape();
  ring.absarc(0, cy, radius, 0, Math.PI * 2, false);
  const inner = new THREE.Path();
  inner.absarc(0, cy, radius - ROUND_RING, 0, Math.PI * 2, true);
  ring.holes.push(inner);
  const ringDepth = item.depth + 0.02;
  const ringMesh = mesh(THREE, new THREE.ExtrudeGeometry(ring, { depth: ringDepth, bevelEnabled: false, curveSegments: 32 }), frameMat);
  ringMesh.position.z = -ringDepth / 2;
  group.add(ringMesh);
  const glass = mesh(THREE, new THREE.CylinderGeometry(radius - ROUND_RING * 0.5, radius - ROUND_RING * 0.5, item.depth * 0.2, 32), glassMat);
  glass.rotation.x = Math.PI / 2;
  glass.position.set(0, cy, 0);
  glass.castShadow = false;
  glass.userData.litGlass = true;
  group.add(glass);
  const bar = (radius - ROUND_RING) * 2;
  const bars = mergeParts(THREE, [
    placedBox(THREE, 0.03, bar, item.depth * 0.5, 0, cy, 0, 0.002),
    placedBox(THREE, bar, 0.03, item.depth * 0.5, 0, cy, 0, 0.002),
  ]);
  group.add(mesh(THREE, bars, frameMat));
  return group;
}

/**
 * An arched window (#1034): a tall sash under a round head (`archHead`
 * across its inner width), a mullion and a transom where the arch springs,
 * and the outside sill; the surround fills the hole's top corners.
 */
function buildArchedWindow(ctx: BuilderContext, sillHeight: number, frameMat: ThreeNS.Material, sillMat: ThreeNS.Material, glassMat: ThreeNS.MeshStandardMaterial, frameThickness: number): ThreeNS.Group {
  const { THREE, item } = ctx;
  const group = new THREE.Group();
  const half = item.width / 2;
  const inner = Math.max(0.05, half - frameThickness);
  const { spring, crown, rise } = archHead(inner * 2, item.height);
  const radius = rise > 0 ? (rise * rise + inner * inner) / (2 * rise) : 0;
  const centreY = sillHeight + crown - radius;
  addSurround(THREE, group, item, sillHeight, frameMat, (hole, lift) => {
    const r = radius + lift;
    const start = Math.asin(Math.max(-1, Math.min(1, inner / Math.max(r, 1e-6))));
    hole.moveTo(-inner, sillHeight + frameThickness - lift);
    hole.lineTo(inner, sillHeight + frameThickness - lift);
    hole.lineTo(inner, sillHeight + spring);
    if (rise > 0) hole.absarc(0, centreY, r, Math.PI / 2 - start, Math.PI / 2 + start, false);
    else hole.lineTo(-inner, sillHeight + spring);
    hole.lineTo(-inner, sillHeight + frameThickness - lift);
  });
  const glass = mesh(THREE, new THREE.BoxGeometry(inner * 2, crown - frameThickness, item.depth * 0.2), glassMat);
  glass.position.set(0, sillHeight + frameThickness + (crown - frameThickness) / 2, 0);
  glass.castShadow = false;
  glass.userData.litGlass = true;
  group.add(glass);
  const bars = mergeParts(THREE, [
    placedBox(THREE, frameThickness * 0.5, spring - frameThickness, item.depth * 0.55, 0, sillHeight + (frameThickness + spring) / 2, 0, 0.002),
    placedBox(THREE, inner * 2, frameThickness * 0.5, item.depth * 0.55, 0, sillHeight + spring, 0, 0.002),
  ]);
  group.add(mesh(THREE, bars, frameMat));
  addOutsideSill(THREE, group, item, sillHeight, sillMat, frameThickness);
  return group;
}

/** The ledge under a window, on the wall plane even when the window is set back (#362, #758). */
function addOutsideSill(THREE: BuilderContext['THREE'], group: ThreeNS.Group, item: BuilderContext['item'], sillHeight: number, sillMat: ThreeNS.Material, frameThickness: number): void {
  const sill = mesh(
    THREE,
    new THREE.BoxGeometry(item.width + 0.08, frameThickness * 1.2, item.depth * 2.2),
    sillMat
  );
  sill.position.set(0, sillHeight, 0);
  sill.userData[EXTERIOR_SILL_KEY] = true;
  group.add(sill);
}


export function buildStairs(ctx: BuilderContext): ThreeNS.Group {
  if (ctx.item.stairsShape === 'winder' || landingLayout(ctx.item)) return buildWinderStairs(ctx);
  return buildStraightStairs(ctx);
}

/** Handrail height above the stairs' pitch line, and the rail's radius. */
const RAIL_HEIGHT = 0.9;
const RAIL_RADIUS = 0.03;
/** A closed string: this thick across the pitch, this far above the nosings, this wide. */
const STRINGER_DEPTH = 0.25;
const STRINGER_LIP = 0.03;
const STRINGER_WIDTH = 0.06;

/**
 * The outline of a closed string in the stair's (z, y) plane (#658): its
 * top edge runs along the nosings, a lip above them, from the first nosing
 * to the last; it is `STRINGER_DEPTH` thick across the pitch, cut level
 * at the floor, and ends square under the top nosing against the floor
 * above. A tilted box used to hang 0.36 m over the floor at the foot, stop
 * short of the landing and stand 0.22 m proud of the treads.
 */
export function stringerOutline(depth: number, height: number, stepCount: number): Array<[number, number]> {
  const hd = depth / 2;
  const going = depth / stepCount;
  const rise = height / stepCount;
  const slope = height / depth;
  const top = (z: number) => rise + STRINGER_LIP + (z + hd) * slope;
  // Vertical thickness of a band `STRINGER_DEPTH` thick across the pitch.
  const drop = STRINGER_DEPTH * Math.hypot(depth, height) / depth;
  const zEnd = hd - going;
  // Where the bottom edge meets the floor: the foot is cut level there.
  const zFoot = Math.min(zEnd, -hd + Math.max(0, drop - rise - STRINGER_LIP) / slope);
  return [
    [-hd, 0],
    [-hd, top(-hd)],
    [zEnd, top(zEnd)],
    [zEnd, Math.max(0, top(zEnd) - drop)],
    [zFoot, 0],
  ];
}

function buildStraightStairs({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const stepMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.85 });
  const railMat = material(THREE, 0x424242, hasCollision, opacity, { roughness: 0.5, metalness: 1 });

  // Item height is the rise to the next floor; build steps that span the depth.
  const stepCount = 14;
  const stepRise = item.height / stepCount;
  const stepRun = item.depth / stepCount;

  // Every step is the same size — allocate one geometry and share it across
  // all steps (matches the hoisted stringer/rail geometry below).
  const stepGeo = new THREE.BoxGeometry(item.width, stepRise, stepRun + 0.04);
  for (let i = 0; i < stepCount; i++) {
    const step = mesh(THREE, stepGeo, stepMat);
    step.position.set(
      0,
      stepRise * (i + 0.5),
      -item.depth / 2 + stepRun * (i + 0.5)
    );
    group.add(step);
  }

  // A closed string along each side, following the nosings (#658).
  const outline = stringerOutline(item.depth, item.height, stepCount);
  const shape = new THREE.Shape();
  outline.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
  shape.closePath();
  // Drawn in the (z, y) plane and extruded across x; the extrusion runs
  // from x = 0 to −width, so it is centred on its side afterwards.
  const stringerGeo = new THREE.ExtrudeGeometry(shape, { depth: STRINGER_WIDTH, bevelEnabled: false });
  stringerGeo.rotateY(-Math.PI / 2);
  stringerGeo.translate(STRINGER_WIDTH / 2, 0, 0);
  for (const dx of [-1, 1]) {
    const stringer = mesh(THREE, stringerGeo, stepMat);
    stringer.position.set(dx * (item.width / 2 - STRINGER_WIDTH / 2), 0, 0);
    group.add(stringer);
  }

  // Handrails at RAIL_HEIGHT above the pitch line, inside the stair's
  // width, stopping where they reach the floor above so they never pierce
  // it beside the stairwell (#388). A post carries each rail's foot.
  const climb = item.height - RAIL_HEIGHT;
  if (climb > 0) {
    const fraction = climb / item.height;
    const railLength = Math.hypot(item.depth, item.height) * fraction;
    const railGeo = new THREE.CylinderGeometry(RAIL_RADIUS, RAIL_RADIUS, railLength, 10);
    const postGeo = new THREE.CylinderGeometry(RAIL_RADIUS, RAIL_RADIUS, RAIL_HEIGHT, 8);
    const railX = item.width / 2 - RAIL_RADIUS;
    const runEnd = -item.depth / 2 + item.depth * fraction;
    for (const dx of [-1, 1]) {
      const rail = mesh(THREE, railGeo, railMat);
      rail.rotation.x = Math.atan2(item.depth, item.height);
      rail.position.set(dx * railX, RAIL_HEIGHT + climb / 2, (-item.depth / 2 + runEnd) / 2);
      group.add(rail);
      const post = mesh(THREE, postGeo, railMat);
      post.position.set(dx * railX, RAIL_HEIGHT / 2, -item.depth / 2 + RAIL_RADIUS);
      group.add(post);
    }
  }

  return group;
}

/**
 * Half-turn winder stair (#205): up flight, a fan of winders turning 180°,
 * return flight — laid out by lib/stairs.ts, the same layout the stairwell
 * cut above uses. Each tread is a slab of one rise; a newel post stands at
 * the turn and a spine wall divides the flights.
 */
function buildWinderStairs({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const treadMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.85 });
  const spineMat = material(THREE, 0xefe9df, hasCollision, opacity, { roughness: 0.9 });
  const newelMat = material(THREE, 0x5d4037, hasCollision, opacity, { roughness: 0.6 });
  const steps = stairSteps(item, item.height);
  const rise = item.height / STAIR_STEP_COUNT;

  for (const step of steps) {
    // Outline is [x, z]; the shape lives in XY with y = −z so that rotating
    // −90° about X lays it flat with extrusion pointing up.
    const shape = new THREE.Shape(step.outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: rise, bevelEnabled: false });
    geometry.rotateX(-Math.PI / 2);
    const tread = mesh(THREE, geometry, treadMat);
    tread.position.y = step.top - rise;
    group.add(tread);
  }

  // An L or U on a landing (#1180): a newel at the landing's inner corner,
  // and a U's spine between its flights up to the landing.
  const landing = landingLayout(item);
  if (landing) {
    const turnX = landing.shape === 'l-landing' ? landing.landing.x1 : 0;
    addNewel(THREE, group, newelMat, item.height, turnX, landing.landing.z0);
    if (landing.shape === 'u-landing') addSpine(THREE, group, spineMat, item.depth, landing.landing.z0, steps);
    return group;
  }

  // Spine wall between the flights, up to the turn, and the newel at the turn.
  // The turn comes from the same layout the treads and the stairwell hole use
  // — a winder too shallow for its fan lays out straight and gets neither (#278).
  const layout = winderLayout(item);
  if (!layout) return group;
  addSpine(THREE, group, spineMat, item.depth, layout.fanZ, steps);
  addNewel(THREE, group, newelMat, item.height, 0, layout.fanZ);

  return group;
}

/** The wall between a half-turn's flights, from the foot up to the turn at `turnZ`. */
function addSpine(
  THREE: BuilderContext['THREE'],
  group: ThreeNS.Group,
  spineMat: ThreeNS.Material,
  depth: number,
  turnZ: number,
  steps: ReturnType<typeof stairSteps>
): void {
  const spineLength = turnZ + depth / 2;
  // Capped at the stair's height, like the newel, so a short one stays inside its box.
  const top = steps[steps.length - 1]!.top;
  const spineHeight = Math.min(top, Math.max(0.9, top * 0.5));
  if (spineLength > 0.05) {
    const spine = mesh(THREE, new THREE.BoxGeometry(0.08, spineHeight, spineLength), spineMat);
    spine.position.set(0, spineHeight / 2, -depth / 2 + spineLength / 2);
    group.add(spine);
  }
}

/** The newel post at a flight's turn: never taller than the stair, so a short one stays inside its box. */
function addNewel(THREE: BuilderContext['THREE'], group: ThreeNS.Group, newelMat: ThreeNS.Material, height: number, x: number, z: number): void {
  const newelHeight = Math.min(height, height * 0.55 + 0.9);
  const newel = mesh(THREE, new THREE.BoxGeometry(0.1, newelHeight, 0.1), newelMat);
  newel.position.set(x, newelHeight / 2, z);
  group.add(newel);
}