import { type ContactClearing, type ContactPlan, type FigureSun, NO_FIGURE_SUN, rectCorners } from '../lib/contact-shadow';
import { markSharedGeometry, markSharedTexture, removeAndDispose, type ThreeModule } from './builder-utils';
import { drawsForPhone } from './texture-settings';
import type * as ThreeNS from 'three';

export const CONTACT_SHADOW_TAG = 'contact-shadow';

/**
 * Lift over the floor. It clears the rug, whose top is 17 mm up, so a sofa on
 * a rug still grounds, and zone patches, which stack to 8 mm; a plane under
 * either would be hidden, one flush with them would z-fight (#276).
 */
export const CONTACT_PLANE_GAP = 0.018;

/**
 * How finely a map is painted, and the most it may cost: a big storey gets
 * fewer pixels a metre rather than a bigger canvas. A phone's map is at most
 * 2 MB of canvas and texture, a desktop's 8 MB, per storey.
 */
export interface ContactDensity {
  pixelsPerMetre: number;
  maxSide: number;
  maxPixels: number;
}

export const DESKTOP_DENSITY: ContactDensity = { pixelsPerMetre: 64, maxSide: 2048, maxPixels: 2048 * 1024 };
export const PHONE_DENSITY: ContactDensity = { pixelsPerMetre: 32, maxSide: 1024, maxPixels: 1024 * 512 };

/** A soft layer of a patch: how far it blurs, in metres, and how dark it gets. */
interface Layer {
  blur: number;
  alpha: number;
}

const SOLID_LAYERS: readonly Layer[] = [{ blur: 0.5, alpha: 0.42 }, { blur: 0.16, alpha: 0.6 }];
const RAISED_LAYERS: readonly Layer[] = [{ blur: 0.4, alpha: 0.34 }];
/** A placed person or pet (#670): a small soft pool with a darker core at the feet. */
const FIGURE_LAYERS: readonly Layer[] = [{ blur: 0.24, alpha: 0.4 }, { blur: 0.08, alpha: 0.38 }];
const WALL_BAND = { width: 0.12, blur: 0.3, alpha: 0.5 };

/** Canvas shadows are drawn from a shape this far off the canvas, so only the blur lands on it. */
const OFFSCREEN = 16384;

export interface ContactCanvas {
  width: number;
  height: number;
  scale: number;
}

/** Canvas size for a footprint: the wanted density, capped for a big house. */
export function contactCanvasSize(width: number, depth: number, density: ContactDensity): ContactCanvas {
  const scale = Math.min(
    density.pixelsPerMetre,
    density.maxSide / Math.max(width, depth),
    Math.sqrt(density.maxPixels / (width * depth))
  );
  return { width: Math.max(1, Math.ceil(width * scale)), height: Math.max(1, Math.ceil(depth * scale)), scale };
}

type PaintContext = Pick<
  CanvasRenderingContext2D,
  | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'stroke' | 'globalCompositeOperation' | 'fillStyle'
  | 'strokeStyle' | 'lineWidth' | 'shadowBlur' | 'shadowColor' | 'shadowOffsetX'
>;

/** Paint the plan on a canvas whose origin is the house centre, in pixels per `scale`. */
export function paintContactPlan(ctx: PaintContext, plan: ContactPlan, { width, height, scale }: ContactCanvas): void {
  const px = (x: number): number => x * scale + width / 2;
  const pz = (z: number): number => z * scale + height / 2;
  const shade = (layer: Layer): void => {
    ctx.shadowBlur = layer.blur * scale;
    ctx.shadowColor = `rgba(0,0,0,${layer.alpha})`;
  };
  const trace = (corners: ReadonlyArray<[number, number]>, shift = 0, fresh = true): void => {
    if (fresh) ctx.beginPath();
    corners.forEach(([x, z], i) => {
      if (i === 0) ctx.moveTo(px(x) + shift, pz(z));
      else ctx.lineTo(px(x) + shift, pz(z));
    });
    ctx.closePath();
  };
  const wipe = (clearings: readonly ContactClearing[]): void => {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.shadowOffsetX = 0;
    ctx.shadowColor = 'transparent';
    for (const clearing of clearings) {
      trace(rectCorners(clearing));
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  // Everything drawn past the canvas edge; shadowOffset, which no transform
  // touches, brings the blur back in place.
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  ctx.shadowOffsetX = OFFSCREEN;

  ctx.lineWidth = WALL_BAND.width * scale;
  shade(WALL_BAND);
  for (const wall of plan.walls) {
    ctx.beginPath();
    ctx.moveTo(px(wall.x1) - OFFSCREEN, pz(wall.z1));
    ctx.lineTo(px(wall.x2) - OFFSCREEN, pz(wall.z2));
    ctx.stroke();
  }
  wipe(plan.doors);

  // One fill a layer, every patch of its kind in one path: a canvas shadow
  // blurs once per fill, and a blur a patch cost about 70 ms on a 150-item
  // floor at every repaint. Black over black composes the same in any order;
  // only patches that overlap now share one patch's darkness instead of
  // stacking.
  ctx.shadowOffsetX = OFFSCREEN;
  for (const [layers, kind] of [[SOLID_LAYERS, 'solid'], [RAISED_LAYERS, 'raised'], [FIGURE_LAYERS, 'figure']] as const) {
    const blobs = plan.blobs.filter((blob) => (blob.figure ? 'figure' : blob.raised ? 'raised' : 'solid') === kind);
    if (blobs.length === 0) continue;
    for (const layer of layers) {
      shade(layer);
      ctx.beginPath();
      for (const blob of blobs) trace(rectCorners(blob), -OFFSCREEN, false);
      ctx.fill();
    }
  }
  wipe(plan.holes);
}

/** What each map on screen was painted from, to repaint it without a held item. */
const paintedPlans = new WeakMap<ThreeNS.Object3D, { plan: ContactPlan; size: ContactCanvas }>();

/**
 * One storey's contact map: a single textured quad over the footprint. Black
 * with alpha, which darkens what's under it exactly as a multiply would.
 */
export function buildContactShadow(THREE: ThreeModule, plan: ContactPlan): ThreeNS.Mesh | null {
  const size = contactCanvasSize(plan.width, plan.depth, drawsForPhone() ? PHONE_DENSITY : DESKTOP_DENSITY);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paintContactPlan(ctx, plan, size);

  const texture = new THREE.CanvasTexture(canvas);
  // Soft by construction: mipmaps would add a third for nothing visible.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(plan.width, plan.depth),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, fog: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = plan.floorY + CONTACT_PLANE_GAP;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // Never in the way of a pointer ray.
  mesh.raycast = () => {};
  mesh.userData.type = CONTACT_SHADOW_TAG;
  paintedPlans.set(mesh, { plan, size });
  return mesh;
}

/**
 * Repaint a storey's map without the items in `lifted`, once as a drag opens:
 * a held item leaves no dark patch behind it. An empty set puts them back as a
 * drag ends, at `moves` for the items that were dropped elsewhere, so a drop
 * the reducer leaves unchanged doesn't keep them lifted. The caller
 * invalidates.
 */
export function liftContactPatches(
  scene: ThreeNS.Scene,
  storey: number,
  lifted: ReadonlySet<string>,
  moves?: ReadonlyMap<string, { x: number; z: number }>
): void {
  for (const obj of scene.children) {
    const painted = paintedPlans.get(obj);
    if (!painted || painted.plan.storey !== storey) continue;
    const texture = ((obj as ThreeNS.Mesh).material as ThreeNS.MeshBasicMaterial).map;
    const ctx = (texture?.image as HTMLCanvasElement | undefined)?.getContext('2d');
    if (!texture || !ctx) continue;
    ctx.clearRect(0, 0, painted.size.width, painted.size.height);
    const blobs = painted.plan.blobs.flatMap((blob) => {
      if (lifted.has(blob.id)) return [];
      const moved = moves?.get(blob.id);
      return [moved ? { ...blob, x: moved.x, z: moved.z } : blob];
    });
    paintContactPlan(ctx, { ...painted.plan, blobs }, painted.size);
    texture.needsUpdate = true;
  }
}

export function removeContactShadows(scene: ThreeNS.Scene): void {
  for (const obj of scene.children.filter((child) => child.userData.type === CONTACT_SHADOW_TAG)) {
    removeAndDispose(scene, obj);
  }
}

/**
 * Walkers' contact shadows (#670): a small soft disc under each one's feet,
 * moved with the walker like any child, instead of a cast shadow. Walkers
 * cast none, so their steps never recompute the static shadow map. The baked
 * storey map can't carry them: it is repainted only at a drag's start and
 * drop, never per move.
 */

/** Over the storey's baked map, which is at CONTACT_PLANE_GAP, and the rug. */
export const FIGURE_CONTACT_GAP = 0.022;
/** Across the disc, in metres: about a shoulder's width, so it reads as standing, not hovering. */
export const FIGURE_CONTACT_SIZE = 0.66;
const FIGURE_CONTACT_TEXELS = 64;
const FIGURE_CONTACT_ALPHA = 0.62;

/** How wide a walker's sun streak is, in metres: a body's width. */
const FIGURE_STREAK_WIDTH = 0.44;
/** How far the streak starts behind the feet, as a share of its length, so it joins the disc. */
const FIGURE_STREAK_BACK = 0.06;
const FIGURE_STREAK_TEXELS = { width: 32, length: 128 } as const;
/** The streak under a noon sun; a lower, weaker sun scales it down (`FigureSun.strength`). */
const FIGURE_STREAK_ALPHA = 0.75;

/** A walker's two ground patches: the disc at its feet and the streak away from the sun. */
interface FigureGround {
  disc: ThreeNS.Mesh;
  streak: ThreeNS.Mesh;
  owner: FigureOwner;
  /** How far the streak may run from the feet, in metres: 0 where the sun can't reach (indoors, upstairs). */
  reach: number;
}

/** A streak shorter than this isn't drawn. */
const FIGURE_STREAK_MIN = 0.2;

/** What every walker's patches share: the sun they follow, and who carries them. */
interface FigureOwner {
  sun: FigureSun;
  roots: Set<ThreeNS.Object3D>;
}

/** Each walker's patches, by the walker's root group. */
const figureContacts = new WeakMap<ThreeNS.Object3D, FigureGround>();

export interface FigureContacts {
  /** Put a disc (and the sun's streak) under a walker's root, whose origin is at its feet. */
  attach(root: ThreeNS.Object3D): void;
  /**
   * Point every walker's streak away from the sun: on an hour or weather
   * change, never per frame. True when anything changed (repaint).
   */
  setSun(sun: FigureSun): boolean;
  /** Free the shared geometry, texture and material, once every walker is gone. */
  dispose(): void;
}

type GradientContext = Pick<
  CanvasRenderingContext2D,
  'createRadialGradient' | 'createLinearGradient' | 'fillRect' | 'fillStyle' | 'globalCompositeOperation'
>;

/** A radial falloff from `alpha` at the centre to clear at the rim, eased so the rim has no edge. */
export function paintFigureContact(ctx: Pick<GradientContext, 'createRadialGradient' | 'fillRect' | 'fillStyle'>, size: number, alpha: number): void {
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const stop of [0, 0.25, 0.5, 0.75, 1]) {
    const fade = (1 - stop) ** 1.5;
    gradient.addColorStop(stop, `rgba(0,0,0,${(alpha * fade).toFixed(3)})`);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
}

/**
 * The sun streak: darkest just past the feet (the canvas's top row), fading
 * to nothing at the tip, and soft across. Two gradients multiplied, the
 * second through `destination-in`.
 */
export function paintFigureStreak(ctx: GradientContext, width: number, length: number, alpha: number): void {
  const along = ctx.createLinearGradient(0, 0, 0, length);
  for (const [stop, share] of [[0, 0.6], [0.08, 1], [0.4, 0.75], [0.75, 0.35], [1, 0]] as const) {
    along.addColorStop(stop, `rgba(0,0,0,${(alpha * share).toFixed(3)})`);
  }
  ctx.fillStyle = along;
  ctx.fillRect(0, 0, width, length);
  const across = ctx.createLinearGradient(0, 0, width, 0);
  for (const [stop, share] of [[0, 0], [0.2, 0.75], [0.5, 1], [0.8, 0.75], [1, 0]] as const) {
    across.addColorStop(stop, `rgba(0,0,0,${share})`);
  }
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, width, length);
  ctx.globalCompositeOperation = 'source-over';
}

function canvasTexture(THREE: ThreeModule, width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void): ThreeNS.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  const texture = markSharedTexture(new THREE.CanvasTexture(canvas));
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

/** One shared disc and streak (geometry, texture, material) for all walkers. */
export function createFigureContacts(THREE: ThreeModule): FigureContacts {
  const discTexture = canvasTexture(THREE, FIGURE_CONTACT_TEXELS, FIGURE_CONTACT_TEXELS, (ctx) =>
    paintFigureContact(ctx, FIGURE_CONTACT_TEXELS, FIGURE_CONTACT_ALPHA)
  );
  const streakTexture = canvasTexture(THREE, FIGURE_STREAK_TEXELS.width, FIGURE_STREAK_TEXELS.length, (ctx) =>
    paintFigureStreak(ctx, FIGURE_STREAK_TEXELS.width, FIGURE_STREAK_TEXELS.length, FIGURE_STREAK_ALPHA)
  );
  const discGeometry = new THREE.PlaneGeometry(FIGURE_CONTACT_SIZE, FIGURE_CONTACT_SIZE);
  discGeometry.rotateX(-Math.PI / 2);
  markSharedGeometry(discGeometry);
  // One metre long along +Z from just behind the feet: laid flat, the
  // texture's top row (the feet end) is at -Z, then slid forward.
  const streakGeometry = new THREE.PlaneGeometry(FIGURE_STREAK_WIDTH, 1);
  streakGeometry.rotateX(-Math.PI / 2);
  streakGeometry.translate(0, 0, 0.5 - FIGURE_STREAK_BACK);
  markSharedGeometry(streakGeometry);
  // Fogged like the ground it darkens, should the scene ever get fog.
  const ground = { transparent: true, depthWrite: false, toneMapped: false, fog: true } as const;
  const discMaterial = new THREE.MeshBasicMaterial({ map: discTexture, ...ground });
  const streakMaterial = new THREE.MeshBasicMaterial({ map: streakTexture, ...ground });
  const owner: FigureOwner = { sun: NO_FIGURE_SUN, roots: new Set() };
  const patch = (geometry: ThreeNS.BufferGeometry, material: ThreeNS.Material, name: string): ThreeNS.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // Never in the way of a tap on the walker.
    mesh.raycast = () => {};
    return mesh;
  };
  const showSun = (): void => {
    streakMaterial.opacity = owner.sun.strength;
    // Night and overcast: no draw at all.
    streakMaterial.visible = owner.sun.strength > 0;
  };
  showSun();
  return {
    attach(root) {
      if (figureContacts.has(root)) return;
      const disc = patch(discGeometry, discMaterial, FIGURE_CONTACT_NAME);
      const streak = patch(streakGeometry, streakMaterial, FIGURE_STREAK_NAME);
      root.add(disc, streak);
      figureContacts.set(root, { disc, streak, owner, reach: Number.POSITIVE_INFINITY });
      owner.roots.add(root);
      groundFigureContact(root, root.position.y);
    },
    setSun(sun) {
      const was = owner.sun;
      if (was.yaw === sun.yaw && was.length === sun.length && was.strength === sun.strength) return false;
      owner.sun = sun;
      showSun();
      for (const root of owner.roots) {
        const ground = figureContacts.get(root);
        if (ground) aimStreak(root, ground);
      }
      return true;
    },
    dispose() {
      discGeometry.dispose();
      streakGeometry.dispose();
      discMaterial.dispose();
      streakMaterial.dispose();
      discTexture.dispose();
      streakTexture.dispose();
      owner.roots.clear();
    },
  };
}

export const FIGURE_CONTACT_NAME = 'figure-contact';
export const FIGURE_STREAK_NAME = 'figure-streak';

/** Take a walker's patches off before the walker is disposed: their geometry and material are shared. */
export function detachFigureContact(root: ThreeNS.Object3D): void {
  const ground = figureContacts.get(root);
  if (!ground) return;
  ground.disc.removeFromParent();
  ground.streak.removeFromParent();
  ground.owner.roots.delete(root);
  figureContacts.delete(root);
}

/**
 * The streak away from the sun in world terms, whichever way the walker
 * faces, no longer than its reach; none where it can't reach at all.
 */
function aimStreak(root: ThreeNS.Object3D, { streak, owner, disc, reach }: FigureGround): void {
  const length = Math.min(owner.sun.length, reach);
  streak.visible = owner.sun.strength > 0 && length >= FIGURE_STREAK_MIN;
  if (!streak.visible) return;
  const scale = root.scale.y || 1;
  const shrink = disc.scale.x;
  streak.rotation.y = owner.sun.yaw - root.rotation.y;
  streak.scale.set(shrink / scale, 1, (length * shrink) / scale);
}

/** The sun a walker's streak follows now (none before `attach`). */
export function figureSunOf(root: ThreeNS.Object3D): FigureSun {
  return figureContacts.get(root)?.owner.sun ?? NO_FIGURE_SUN;
}

/**
 * Keep a walker's patches on the ground at `groundY` (world) while its root
 * rises off it: lifted into a seat, bobbing in its stride; shrunk by
 * `slopeScale` on a slope or a step (`figureSlopeScale`), and the streak
 * turned against the walker's own heading and cut at `reach` metres (0: no
 * streak, as indoors and upstairs). Cheap enough to call every step: it sets
 * a few numbers and paints nothing.
 */
export function groundFigureContact(root: ThreeNS.Object3D, groundY: number, slopeScale = 1, reach = Number.POSITIVE_INFINITY): void {
  const ground = figureContacts.get(root);
  if (!ground) return;
  ground.reach = reach;
  const scale = root.scale.y || 1;
  const y = (groundY + FIGURE_CONTACT_GAP - root.position.y) / scale;
  ground.disc.position.y = y;
  // Just over the disc: the two blend the same in either order, but never fight.
  ground.streak.position.y = y + 0.001 / scale;
  ground.disc.scale.set(slopeScale, 1, slopeScale);
  aimStreak(root, ground);
}
