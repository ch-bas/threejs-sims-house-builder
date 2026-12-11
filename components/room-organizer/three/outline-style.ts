import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * The 3D item outline's look (#1182). Selected is green, a highlighted item
 * yellow, an extra in a multi-selection blue. A colliding item is outlined
 * too, selected or not, and its outline is dashed as well as red, so the
 * clash reads without telling red from green.
 */
export interface OutlineStyle {
  accent: number;
  dashed: boolean;
}

export interface OutlineState {
  primary: boolean;
  /** In a multi-selection, not the primary. */
  extra: boolean;
  highlighted: boolean;
  collision: boolean;
}

/** Dash and gap along a colliding item's outline (m). */
const DASH = 0.12;
const GAP = 0.08;

export function outlineStyle({ primary, extra, highlighted, collision }: OutlineState): OutlineStyle | null {
  if (primary) return collision ? { accent: 0xff6666, dashed: true } : { accent: 0x00ff00, dashed: false };
  if (extra) return { accent: 0x42a5f5, dashed: collision };
  if (highlighted) return { accent: 0xfacc15, dashed: collision };
  return collision ? { accent: 0xef4444, dashed: true } : null;
}

/** One stripe pair of the collision plate (m): red then white, so it reads by light and dark too. */
const STRIPE_PERIOD = 0.16;
/** Over the floor and its contact shadow: coplanar faces z-fight (#276). */
export const COLLISION_PLATE_LIFT = 0.008;
/** The plate reaches this far past the footprint (m), so the stripes show around the item. */
const PLATE_MARGIN = 0.1;
/** Items standing lower than this get the plate; hung ones keep the dashed outline alone. */
const FLOOR_STANDING = 0.05;

/**
 * Red and white hazard stripes on the floor under a colliding item (#1182),
 * like the plan's hatch: the 1 px outline alone is hard to see from the
 * usual camera. Its own small texture, freed with the outline by
 * `disposeObject`. Null for a hung item or without a 2D canvas (tests).
 */
export function collisionPlate(THREE: ThreeModule, width: number, depth: number, bottom: number): ThreeNS.Mesh | null {
  if (bottom > FLOOR_STANDING || width <= 0 || depth <= 0 || typeof document === 'undefined') return null;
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
  plate.userData.type = 'collision-plate';
  plate.raycast = () => {};
  return plate;
}

/** The outline's line material; a dashed one needs `computeLineDistances()` on its LineSegments. */
export function outlineMaterial(THREE: ThreeModule, style: OutlineStyle): ThreeNS.LineBasicMaterial {
  return style.dashed
    ? new THREE.LineDashedMaterial({ color: style.accent, linewidth: 2, dashSize: DASH, gapSize: GAP })
    : new THREE.LineBasicMaterial({ color: style.accent, linewidth: 2 });
}
