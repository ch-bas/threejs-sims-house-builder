import { markOcclusionOverlay } from './occlusion-overlays';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * The mood diamonds over the walkers (#617): every diamond is an instance of
 * one mesh, so the whole household is one draw call however many walkers
 * there are. Unlit (a basic material): no light is added and the lamp pool
 * is untouched; the facets are shaded by a vertex colour, lighter on top,
 * which the instance's mood colour multiplies. Positions and colours are
 * written in place each step and uploaded only when one changed. The mesh is
 * tagged as an overlay, so the settled frame's ambient occlusion leaves it
 * alone, and it casts no shadow.
 */
export interface WalkerMoods {
  readonly mesh: ThreeNS.InstancedMesh;
  /** Start a frame's diamonds. */
  begin(): void;
  /** One diamond centred at (x, y, z), in `colour` (sRGB hex), `size` times the usual. Past the capacity, ignored. */
  put(x: number, y: number, z: number, colour: number, size: number): void;
  /** End the frame; true when what is drawn changed. */
  end(): boolean;
  dispose(): void;
}

/** Diamonds the mesh holds: walkers are a few per storey. */
export const WALKER_MOODS_CAPACITY = 48;
/** The diamond's width and height (m), at size 1. */
const DIAMOND_WIDTH = 0.16;
const DIAMOND_HEIGHT = 0.3;
/** The facets' shade: the upper ones lighter, the lower darker, as if lit from above. */
const SHADE_TOP = 1;
const SHADE_BOTTOM = 0.62;

export function createWalkerMoods(THREE: ThreeModule, scene: ThreeNS.Object3D): WalkerMoods {
  const geometry = new THREE.OctahedronGeometry(0.5, 0).toNonIndexed();
  geometry.scale(DIAMOND_WIDTH, DIAMOND_HEIGHT, DIAMOND_WIDTH);
  // Shade each facet by whether it is on the upper or lower half, and by
  // its side, so the turning edges read.
  const position = geometry.getAttribute('position');
  const shades = new Float32Array(position.count * 3);
  for (let face = 0; face < position.count / 3; face++) {
    let y = 0;
    let x = 0;
    for (let corner = 0; corner < 3; corner++) {
      y += position.getY(face * 3 + corner);
      x += position.getX(face * 3 + corner);
    }
    const shade = (y > 0 ? SHADE_TOP : SHADE_BOTTOM) * (x > 0 ? 1 : 0.86);
    shades.fill(shade, face * 9, face * 9 + 9);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const mesh = new THREE.InstancedMesh(geometry, material, WALKER_MOODS_CAPACITY);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(WALKER_MOODS_CAPACITY * 3), 3);
  mesh.count = 0;
  mesh.name = 'walker-moods';
  // The instances move with the walkers: no bounding sphere to cull by.
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  markOcclusionOverlay(mesh);
  scene.add(mesh);

  const matrices = mesh.instanceMatrix.array as Float32Array;
  const colours = mesh.instanceColor.array as Float32Array;
  const scratch = new THREE.Color();
  let count = 0;
  let matrixDirty = false;
  let colourDirty = false;

  // Compared as stored (float32), so an unmoved diamond uploads nothing.
  const write = (array: Float32Array, index: number, value: number): boolean => {
    const stored = Math.fround(value);
    if (array[index] === stored) return false;
    array[index] = stored;
    return true;
  };

  return {
    mesh,
    begin() {
      count = 0;
      matrixDirty = false;
      colourDirty = false;
    },
    put(x, y, z, colour, size) {
      if (count >= WALKER_MOODS_CAPACITY) return;
      // A scale and a translation: the matrix's diagonal and its last column;
      // the rest stays the identity's the mesh started with.
      const m = count * 16;
      if (write(matrices, m, size)) matrixDirty = true;
      if (write(matrices, m + 5, size)) matrixDirty = true;
      if (write(matrices, m + 10, size)) matrixDirty = true;
      if (write(matrices, m + 12, x)) matrixDirty = true;
      if (write(matrices, m + 13, y)) matrixDirty = true;
      if (write(matrices, m + 14, z)) matrixDirty = true;
      // Instance colours are in the working (linear) space: through Color, as a hex is sRGB.
      scratch.setHex(colour);
      const c = count * 3;
      if (write(colours, c, scratch.r)) colourDirty = true;
      if (write(colours, c + 1, scratch.g)) colourDirty = true;
      if (write(colours, c + 2, scratch.b)) colourDirty = true;
      count += 1;
    },
    end() {
      let changed = matrixDirty || colourDirty;
      if (matrixDirty) mesh.instanceMatrix.needsUpdate = true;
      if (colourDirty && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (mesh.count !== count) {
        mesh.count = count;
        changed = true;
      }
      return changed;
    },
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
