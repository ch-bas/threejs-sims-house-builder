import { PAPER_HEIGHT, PAPER_WIDTH, type Vec3, emptyPaperFrame, paperFrame } from '../lib/paper-hold';
import { markSharedGeometry, markSharedTexture } from './builder-utils';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * What the walkers hold (#1205): a newspaper read on the sofa. One kit per
 * walkers' lifetime (hooks/use-npcs): the paper's shape and its printed
 * page are shared by every walker's paper, flagged so, and freed with the
 * kit; each walker's paper (`createNewspaper`) has its own material, freed
 * with the walker.
 */
export interface WalkerProps {
  geometry: ThreeNS.BufferGeometry;
  /** The printed page; null where there is no 2D canvas (tests). */
  page: ThreeNS.Texture | null;
  dispose(): void;
}

/** The paper's thickness (m): a few folded sheets. */
const PAPER_THICKNESS = 0.006;
const PAGE_SIZE = 128;

export function createWalkerProps(THREE: ThreeModule): WalkerProps {
  holdScratch = { inverse: new THREE.Matrix4(), at: new THREE.Vector3() };
  const geometry = new THREE.BoxGeometry(PAPER_WIDTH, PAPER_HEIGHT, PAPER_THICKNESS);
  markSharedGeometry(geometry);
  const page = printedPage(THREE);
  return {
    geometry,
    page,
    dispose() {
      geometry.dispose();
      page?.dispose();
    },
  };
}

/** A tabloid's front, drawn once: a masthead, a photo and columns of grey lines. */
function printedPage(THREE: ThreeModule): ThreeNS.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_SIZE;
  canvas.height = PAGE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#efebe2';
  ctx.fillRect(0, 0, PAGE_SIZE, PAGE_SIZE);
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(8, 8, PAGE_SIZE - 16, 14);
  ctx.fillStyle = '#8a8f96';
  ctx.fillRect(8, 30, 60, 42);
  ctx.fillStyle = '#9a9a9a';
  for (let y = 30; y < PAGE_SIZE - 8; y += 6) {
    if (y < 76) ctx.fillRect(74, y, PAGE_SIZE - 82, 3);
    else for (let x = 8; x < PAGE_SIZE - 8; x += 39) ctx.fillRect(x, y, 34, 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return markSharedTexture(texture);
}

/** A walker's newspaper, hidden until it reads: add it to the walker's group. */
export function createNewspaper(THREE: ThreeModule, props: WalkerProps): ThreeNS.Mesh {
  const material = new THREE.MeshStandardMaterial({ color: props.page ? 0xffffff : 0xe8e4da, map: props.page, roughness: 0.95 });
  const paper = new THREE.Mesh(props.geometry, material);
  paper.name = 'newspaper';
  paper.visible = false;
  paper.castShadow = false;
  paper.matrixAutoUpdate = false;
  return paper;
}

/** The bones a paper is held by: the fingers, and the head it is turned to. */
export interface ReadingBones {
  /** The wrists: which way is across the paper. */
  left: ThreeNS.Object3D;
  right: ThreeNS.Object3D;
  /** The fingers: where its lower edge is held. */
  leftFinger: ThreeNS.Object3D;
  rightFinger: ThreeNS.Object3D;
  head: ThreeNS.Object3D;
}

/** The bones of a person (`clonePerson`'s root) a paper is held by; null for a body without them. */
export function findReadingBones(person: ThreeNS.Object3D): ReadingBones | null {
  const left = person.getObjectByName('Bip01_L_Hand');
  const right = person.getObjectByName('Bip01_R_Hand');
  const head = person.getObjectByName('Bip01_Head');
  if (!left || !right || !head) return null;
  // Held in the fingers (the middle finger's middle joint), not at the wrists.
  const leftFinger = person.getObjectByName('Bip01_L_Finger21') ?? left;
  const rightFinger = person.getObjectByName('Bip01_R_Finger21') ?? right;
  return { left, right, leftFinger, rightFinger, head };
}

/** Made with the first kit (`createWalkerProps`), so a step needs no THREE module. */
let holdScratch: { inverse: ThreeNS.Matrix4; at: ThreeNS.Vector3 } | null = null;
const scratch = { left: [0, 0, 0] as Vec3, right: [0, 0, 0] as Vec3, head: [0, 0, 0] as Vec3, a: [0, 0, 0] as Vec3, b: [0, 0, 0] as Vec3, grip: [0, 0, 0] as Vec3, frame: emptyPaperFrame() };

/** A bone's position in the walker's group, its world matrix up to date. */
function read(bone: ThreeNS.Object3D, out: Vec3, inverse: ThreeNS.Matrix4): void {
  const at = holdScratch!.at.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse);
  out[0] = at.x;
  out[1] = at.y;
  out[2] = at.z;
}

/**
 * Put the paper (a child of `group`, the walker's) between the hands, its
 * lower edge in them and its page to the eyes (`paperFrame`), as the bones
 * stand after this step's mixer update. Allocation-light: once per step per
 * reader.
 */
export function holdNewspaper(paper: ThreeNS.Object3D, group: ThreeNS.Object3D, bones: ReadingBones): void {
  if (!holdScratch) return;
  // Only the bones read, up their chains (the fingers' brings the hands' and the head's most of the way).
  group.updateWorldMatrix(true, false);
  bones.leftFinger.updateWorldMatrix(true, false);
  bones.rightFinger.updateWorldMatrix(true, false);
  bones.head.updateWorldMatrix(true, false);
  const inverse = holdScratch.inverse.copy(group.matrixWorld).invert();
  read(bones.left, scratch.left, inverse);
  read(bones.right, scratch.right, inverse);
  read(bones.head, scratch.head, inverse);
  read(bones.leftFinger, scratch.a, inverse);
  read(bones.rightFinger, scratch.b, inverse);
  for (let k = 0; k < 3; k++) scratch.grip[k] = (scratch.a[k]! + scratch.b[k]!) / 2;
  const { across, up, facing, center } = paperFrame(scratch.left, scratch.right, scratch.head, scratch.grip, scratch.frame);
  paper.matrix.set(across[0], up[0], facing[0], center[0], across[1], up[1], facing[1], center[1], across[2], up[2], facing[2], center[2], 0, 0, 0, 1);
  paper.matrixWorldNeedsUpdate = true;
}
