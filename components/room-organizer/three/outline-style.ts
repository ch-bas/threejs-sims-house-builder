import { CONTACT_PLANE_GAP } from './contact-shadow';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * The 3D item outline's look (#1182). Selected is green, a highlighted item
 * yellow, an extra in a multi-selection blue. A colliding item is outlined
 * too, selected or not, and its outline is dashed as well as red, over red
 * and white stripes on the floor, so the clash reads without telling red
 * from green. Those collision marks are editing aids: never in a photo, in
 * EXPLORE, the walkthrough or a tour (`marks` false), where a colliding
 * item keeps only its red tint.
 */
export interface OutlineLook {
  accent: number;
  dashed: boolean;
}

export interface OutlineState {
  primary: boolean;
  /** In a multi-selection, not the primary. */
  extra: boolean;
  highlighted: boolean;
  collision: boolean;
  /** Collision marks shown: not in photo mode, EXPLORE, the walkthrough or a tour. */
  marks: boolean;
}

/**
 * The outline's two looks: clear and colliding (null: no outline then), and
 * which one the item has now. A drag switches between them live
 * (`setDragMarks`) and goes back to the built one at its end.
 */
export interface OutlineLooks {
  clear: OutlineLook | null;
  colliding: OutlineLook | null;
  collision: boolean;
}

/** Dash and gap along a colliding item's outline (m); a clear one has no gap. */
const DASH = 0.12;
const GAP = 0.08;

export function outlineLooks({ primary, extra, highlighted, collision, marks }: OutlineState): OutlineLooks | null {
  const accent = primary ? 0x00ff00 : extra ? 0x42a5f5 : highlighted ? 0xfacc15 : null;
  const clear = accent === null ? null : { accent, dashed: false };
  const colliding: OutlineLook | null = primary
    ? { accent: 0xff6666, dashed: marks }
    : accent !== null
      ? { accent, dashed: marks }
      : marks
        ? { accent: 0xef4444, dashed: true }
        : null;
  if ((collision ? colliding : clear) === null) return null;
  return { clear, colliding, collision };
}

/** The look an item has now: its built one. */
export function builtLook(looks: OutlineLooks): OutlineLook | null {
  return looks.collision ? looks.colliding : looks.clear;
}

/** One stripe pair of the collision plate (m): red then white, so it reads by light and dark too. */
const STRIPE_PERIOD = 0.16;
/**
 * Over the floor, the zone patches, a rug's top (17 mm) and the contact
 * shadow: coplanar faces z-fight (#276).
 */
export const COLLISION_PLATE_LIFT = CONTACT_PLANE_GAP + 0.002;
/** The plate reaches this far past the footprint (m), so the stripes show around the item. */
const PLATE_MARGIN = 0.1;
/** Items standing lower than this get the plate; hung ones keep the dashed outline alone. */
const FLOOR_STANDING = 0.05;

/**
 * Whether an item gets a floor plate: it stands on the floor (not hung), and
 * not on sloped garden ground, where a flat plate would cut into the slope.
 */
export function plateFits(bottom: number, onSlope: boolean): boolean {
  return bottom <= FLOOR_STANDING && !onSlope;
}

/**
 * Red and white hazard stripes on the floor under a colliding item (#1182),
 * like the plan's hatch: the 1 px outline alone is hard to see from the
 * usual camera. Its own small texture, freed with the outline by
 * `disposeObject`. Null without a 2D canvas (tests) or a footprint.
 */
export function collisionPlate(THREE: ThreeModule, width: number, depth: number): ThreeNS.Mesh | null {
  if (width <= 0 || depth <= 0 || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
  // One diagonal band across the tile, wrapping at the corners: tiles join seamlessly.
  for (const shift of [-32, 0, 32]) {
    ctx.beginPath();
    ctx.moveTo(shift, 0);
    ctx.lineTo(shift + 16, 0);
    ctx.lineTo(shift + 48, 32);
    ctx.lineTo(shift + 32, 32);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const plateWidth = width + 2 * PLATE_MARGIN;
  const plateDepth = depth + 2 * PLATE_MARGIN;
  texture.repeat.set(plateWidth / STRIPE_PERIOD, plateDepth / STRIPE_PERIOD);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(plateWidth, plateDepth),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.7, depthWrite: false })
  );
  plate.rotation.x = -Math.PI / 2;
  plate.userData.type = PLATE_TYPE;
  plate.raycast = () => {};
  return plate;
}

const PLATE_TYPE = 'collision-plate';
const OUTLINE_TYPE = 'selection-outline';

/**
 * The outline's line material: always the dashed kind, so a drag can switch
 * the dash on and off (a gap of 0 draws it solid, as a plain line).
 */
export function outlineMaterial(THREE: ThreeModule, look: OutlineLook): ThreeNS.LineDashedMaterial {
  return new THREE.LineDashedMaterial({ color: look.accent, linewidth: 2, dashSize: DASH, gapSize: look.dashed ? GAP : 0 });
}

const looksOf = new WeakMap<ThreeNS.Object3D, OutlineLooks>();

/** Remember an outline's looks, for `setDragMarks`. */
export function rememberLooks(outline: ThreeNS.Object3D, looks: OutlineLooks): void {
  looksOf.set(outline, looks);
}

function applyLook(outline: ThreeNS.LineSegments, look: OutlineLook | null, colliding: boolean): void {
  outline.visible = look !== null;
  const material = outline.material as ThreeNS.LineDashedMaterial;
  if (look) {
    material.color.setHex(look.accent);
    material.gapSize = look.dashed ? GAP : 0;
  }
  const plate = outline.children.find((child) => child.userData.type === PLATE_TYPE);
  if (plate) plate.visible = colliding && look?.dashed === true;
}

/**
 * The dragged item's collision marks, live (#1182): `true` colliding,
 * `false` clear, `null` back to what was built (the drag ended). Touches
 * only the outline's colour, dash and plate visibility: nothing is rebuilt
 * or dispatched per move.
 */
export function setDragMarks(group: ThreeNS.Object3D, live: boolean | null): void {
  const outline = group.children.find((child) => child.userData.type === OUTLINE_TYPE) as ThreeNS.LineSegments | undefined;
  const looks = outline ? looksOf.get(outline) : undefined;
  if (!outline || !looks) return;
  const colliding = live ?? looks.collision;
  applyLook(outline, colliding ? looks.colliding : looks.clear, colliding);
}
