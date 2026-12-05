/**
 * Video clips from photo mode (#1118): what a clip shows, step by step. A
 * clip is a fixed number of steps at a fixed rate; each step is one camera
 * pose (and, for the time-lapse, one hour), drawn and handed to the
 * recorder. Three kinds: a 360° orbit of the house from where the camera
 * stands, a dawn-to-night time-lapse from a still camera (the lamps come on
 * as it gets dark), and a walk through the storey's rooms at eye height.
 *
 * Pure: no React, no three.js, no DOM. The recorder (`three/clip-recorder`)
 * and the hook (`hooks/use-capture`) do the drawing and the restoring.
 */

import { interpolatePose, type CameraPose, type TweenVec3 } from './camera-tween';
import { exportFileName } from './plan-export/download';
import type { Vec2 } from './types';

export type ClipKind = 'orbit' | 'timelapse' | 'path';

/** The clips on offer, in the order the shutter lists them. */
export const CLIP_KINDS: readonly ClipKind[] = ['orbit', 'timelapse', 'path'];

/** A clip lasts at least this long (s). */
export const MIN_CLIP_SECONDS = 6;
/** And never longer: memory and the share sheet's limits (s). */
export const MAX_CLIP_SECONDS = 15;
/** The orbit's length (s): one full turn. */
export const ORBIT_SECONDS = 10;
/** The time-lapse's length (s). */
export const TIMELAPSE_SECONDS = 12;
/** The walk's pace (m/s): a slow stroll, quickened when the route is long. */
export const PATH_SPEED = 0.9;

/** Steps per second on a desktop or a tablet. */
export const CLIP_FPS = 30;
/** On a phone: fewer, larger steps keep up with the GPU (render at fixed steps, accept a lower rate). */
export const CLIP_FPS_PHONE = 24;
/** The clip's longest edge (px). */
export const CLIP_MAX_EDGE = 1920;
export const CLIP_MAX_EDGE_PHONE = 1280;
/**
 * A clip whose steps fall this far behind the wall clock stops early and
 * keeps what it has: a slow device never records for minutes.
 */
export const CLIP_WALL_CLOCK_FACTOR = 2.5;

/** The time-lapse starts before sunrise (06:00) and ends after dark, the lamps lit. */
export const TIMELAPSE_FROM_HOUR = 5;
export const TIMELAPSE_TO_HOUR = 22;

/** How far ahead along the route the walk looks (m). */
export const PATH_LOOK_AHEAD = 1.6;

export function clipFps(phone: boolean): number {
  return phone ? CLIP_FPS_PHONE : CLIP_FPS;
}

/** A clip's length in seconds, within [MIN, MAX]. `pathLength`: the walk's route (m). */
export function clipSeconds(kind: ClipKind, pathLength = 0): number {
  const wanted = kind === 'orbit' ? ORBIT_SECONDS : kind === 'timelapse' ? TIMELAPSE_SECONDS : pathLength / PATH_SPEED;
  if (!Number.isFinite(wanted)) return MAX_CLIP_SECONDS;
  return Math.min(MAX_CLIP_SECONDS, Math.max(MIN_CLIP_SECONDS, wanted));
}

/** How many steps a clip of `seconds` at `fps` takes: both ends included. */
export function clipSteps(seconds: number, fps: number): number {
  return Math.max(2, Math.round(Math.min(seconds, MAX_CLIP_SECONDS) * fps) + 1);
}

/** Step `index` of `steps` as a fraction of the clip, 0..1. */
export function stepFraction(index: number, steps: number): number {
  if (steps <= 1) return 1;
  return Math.min(1, Math.max(0, index / (steps - 1)));
}

/**
 * The recording's drawing buffer for a `cssWidth` × `cssHeight` canvas:
 * the screen's resolution, its longer edge no more than `maxEdge`, both
 * sides even (video encoders refuse odd ones). Null for an empty canvas.
 */
export function recordingSize(
  cssWidth: number,
  cssHeight: number,
  screenRatio: number,
  maxEdge: number,
): { width: number; height: number } | null {
  if (!(cssWidth > 0) || !(cssHeight > 0)) return null;
  const longest = Math.max(cssWidth, cssHeight);
  const ratio = Math.min(Math.max(screenRatio, 0.5), maxEdge / longest);
  const even = (value: number) => Math.max(2, 2 * Math.floor((value * ratio) / 2));
  return { width: even(cssWidth), height: even(cssHeight) };
}

/** The containers a clip may be recorded in, best first: WebM where it records (Chrome, Firefox), else MP4 (Safari). */
export const CLIP_MIME_TYPES: readonly string[] = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4;codecs=avc1',
  'video/mp4',
];

/** The first type `supported` says yes to, or null when the browser records none. */
export function pickClipMimeType(supported: (type: string) => boolean): string | null {
  for (const type of CLIP_MIME_TYPES) {
    try {
      if (supported(type)) return type;
    } catch {
      // A browser that throws on the question can't record that type.
    }
  }
  return null;
}

/** `webm` or `mp4` for a recorder's type (its codecs dropped). */
export function clipExtension(mimeType: string): 'webm' | 'mp4' {
  return mimeType.toLowerCase().startsWith('video/mp4') ? 'mp4' : 'webm';
}

/** `<house>-clip.webm`, through the one naming rule for downloads. */
export function clipFileName(houseName: string, mimeType: string): string {
  return exportFileName(houseName, clipExtension(mimeType), 'clip');
}

/**
 * The orbit at `t` (0..1): one full turn round the target from `start`,
 * keeping its distance and tilt. Four quarter turns through
 * `interpolatePose` (each one short of half a turn, so each goes the
 * right way round), linear in `t`, so the turn is steady.
 */
export function orbitPoseAt(start: CameraPose, t: number): CameraPose {
  const clamped = Math.min(1, Math.max(0, t));
  const quarter = Math.min(3, Math.floor(clamped * 4));
  const from = turnedPose(start, (quarter * Math.PI) / 2);
  const to = turnedPose(start, ((quarter + 1) * Math.PI) / 2);
  return interpolatePose(from, to, clamped * 4 - quarter);
}

/** `pose` turned `angle` (rad) round its target's vertical axis, counter-clockwise from above. */
export function turnedPose(pose: CameraPose, angle: number): CameraPose {
  const [tx, , tz] = pose.target;
  const dx = pose.position[0] - tx;
  const dz = pose.position[2] - tz;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { position: [tx + dx * cos + dz * sin, pose.position[1], tz - dx * sin + dz * cos], target: pose.target };
}

/** The scene's hour at `t` (0..1) of the time-lapse. */
export function timeLapseHourAt(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return TIMELAPSE_FROM_HOUR + (TIMELAPSE_TO_HOUR - TIMELAPSE_FROM_HOUR) * clamped;
}

/** A route's length (m). */
export function routeLength(route: readonly Vec2[]): number {
  let length = 0;
  for (let i = 1; i < route.length; i++) length += Math.hypot(route[i]!.x - route[i - 1]!.x, route[i]!.z - route[i - 1]!.z);
  return length;
}

/** The point `distance` metres along `route`; past either end it carries on along the end segment's line. */
export function pointAlong(route: readonly Vec2[], distance: number): Vec2 {
  const first = route[0];
  if (!first) return { x: 0, z: 0 };
  if (route.length === 1) return first;
  let walked = 0;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!;
    const b = route[i]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const last = i === route.length - 1;
    if (length > 0 && (distance <= walked + length || last)) {
      const f = (distance - walked) / length;
      // Before the start, back along the first segment.
      const along = i === 1 ? f : Math.max(0, f);
      return { x: a.x + (b.x - a.x) * along, z: a.z + (b.z - a.z) * along };
    }
    walked += length;
  }
  return route[route.length - 1]!;
}

/**
 * The walk at `t` (0..1): the eye `eyeY` high, moving along `route` at a
 * steady pace and looking `PATH_LOOK_AHEAD` metres ahead along it, so it
 * turns into a doorway before it reaches it. Past the end the look carries
 * on straight, so the last step still faces somewhere.
 */
export function pathPoseAt(route: readonly Vec2[], eyeY: number, t: number): CameraPose {
  const length = routeLength(route);
  const at = pointAlong(route, length * Math.min(1, Math.max(0, t)));
  let ahead = pointAlong(route, length * Math.min(1, Math.max(0, t)) + PATH_LOOK_AHEAD);
  if (Math.hypot(ahead.x - at.x, ahead.z - at.z) < 1e-3) ahead = { x: at.x, z: at.z - 1 };
  const position: TweenVec3 = [at.x, eyeY, at.z];
  // A touch below the eye: the floor and the furniture, not the ceiling.
  const target: TweenVec3 = [ahead.x, eyeY - 0.15, ahead.z];
  return { position, target };
}
