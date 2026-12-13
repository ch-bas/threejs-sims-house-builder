import type * as ThreeNS from 'three';

/**
 * #1197: children. Rocketbox has no child clips: a child plays the set of
 * its gender, made on an adult rig. The bones' turns fit any rig, but the
 * hips' track is in the adult rig's metres: played as is it lifts a child
 * off the ground. So a child plays copies of the clips with the hips'
 * track scaled by its hip height over the rig's (`childHipScale`), as the
 * rocketbox-threejs loader does: the feet stay on the ground, and the
 * sit's step back and any travel scale with the body. Pure three.js math,
 * no loading.
 */

const PELVIS = 'Bip01_Pelvis';
const TOE = 'Bip01_L_Toe0';

/** How high the hips stand above the toes in a rig's rest pose (its own units), or NaN without those bones. */
export function restHipHeight(scene: ThreeNS.Object3D): number {
  scene.updateMatrixWorld(true);
  const pelvis = scene.getObjectByName(PELVIS);
  const toe = scene.getObjectByName(TOE);
  if (!pelvis || !toe) return Number.NaN;
  return pelvis.matrixWorld.elements[13]! - toe.matrixWorld.elements[13]!;
}

/** A child's hip height over the reference rig's: what its clips' hips are scaled by. 1 when either can't be read. */
export function childHipScale(child: ThreeNS.Object3D, reference: ThreeNS.Object3D): number {
  const scale = restHipHeight(child) / restHipHeight(reference);
  return Number.isFinite(scale) && scale > 0.3 && scale < 1.2 ? scale : 1;
}

const scaled = new WeakMap<ThreeNS.AnimationClip, Map<number, ThreeNS.AnimationClip>>();

/** One clip with its hips' track scaled by `scale` (a copy, cached per clip and scale; other tracks shared). */
export function scaleHipClip(clip: ThreeNS.AnimationClip, scale: number): ThreeNS.AnimationClip {
  if (scale === 1) return clip;
  let byScale = scaled.get(clip);
  if (!byScale) scaled.set(clip, (byScale = new Map()));
  let made = byScale.get(scale);
  if (!made) {
    const hips = `${PELVIS}.position`;
    const tracks = clip.tracks.map((track) => {
      if (track.name !== hips) return track;
      const copy = track.clone();
      for (let i = 0; i < copy.values.length; i++) copy.values[i] = copy.values[i]! * scale;
      return copy;
    });
    made = clip.clone();
    made.tracks = tracks;
    byScale.set(scale, made);
  }
  return made;
}

/** Every clip of a list, scaled (`scaleHipClip`). */
export function scaleHipClips(clips: readonly ThreeNS.AnimationClip[], scale: number): ThreeNS.AnimationClip[] {
  return clips.map((clip) => scaleHipClip(clip, scale));
}
