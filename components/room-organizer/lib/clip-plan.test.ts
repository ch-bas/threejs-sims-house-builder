import { describe, expect, it } from 'vitest';
import {
  CLIP_MIME_TYPES,
  MAX_CLIP_SECONDS,
  MIN_CLIP_SECONDS,
  TIMELAPSE_FROM_HOUR,
  TIMELAPSE_TO_HOUR,
  clipExtension,
  clipFileName,
  clipFps,
  clipSeconds,
  clipSteps,
  orbitPoseAt,
  pathPoseAt,
  pickClipMimeType,
  pointAlong,
  recordingSize,
  routeLength,
  stepFraction,
  timeLapseHourAt,
  turnedPose,
} from './clip-plan';
import type { CameraPose } from './camera-tween';

const START: CameraPose = { position: [0, 6, 10], target: [0, 1, 0] };

function offset(pose: CameraPose): { radius: number; height: number; angle: number } {
  const dx = pose.position[0] - pose.target[0];
  const dz = pose.position[2] - pose.target[2];
  return { radius: Math.hypot(dx, dz), height: pose.position[1] - pose.target[1], angle: Math.atan2(dx, dz) };
}

describe('clip lengths and steps', () => {
  it('keeps every clip within 6–15 s', () => {
    expect(clipSeconds('orbit')).toBeGreaterThanOrEqual(MIN_CLIP_SECONDS);
    expect(clipSeconds('timelapse')).toBeLessThanOrEqual(MAX_CLIP_SECONDS);
    expect(clipSeconds('path', 1)).toBe(MIN_CLIP_SECONDS);
    expect(clipSeconds('path', 500)).toBe(MAX_CLIP_SECONDS);
    expect(clipSeconds('path', 9)).toBeCloseTo(10, 5);
    expect(clipSeconds('path', Number.NaN)).toBe(MAX_CLIP_SECONDS);
  });

  it('draws fewer steps a second on a phone', () => {
    expect(clipFps(true)).toBeLessThan(clipFps(false));
    expect(clipSteps(10, 30)).toBe(301);
    // The cap holds whatever is asked.
    expect(clipSteps(60, 30)).toBe(MAX_CLIP_SECONDS * 30 + 1);
    expect(stepFraction(0, 301)).toBe(0);
    expect(stepFraction(300, 301)).toBe(1);
    expect(stepFraction(150, 301)).toBe(0.5);
  });
});

describe('recordingSize', () => {
  it('keeps the screen resolution under the cap, both sides even', () => {
    expect(recordingSize(1000, 600, 1, 1920)).toEqual({ width: 1000, height: 600 });
    expect(recordingSize(1441, 901, 2, 1920)).toEqual({ width: 1920, height: 1200 });
    const odd = recordingSize(375, 667, 3, 1280)!;
    expect(odd.width % 2).toBe(0);
    expect(odd.height % 2).toBe(0);
    expect(Math.max(odd.width, odd.height)).toBeLessThanOrEqual(1280);
    expect(recordingSize(0, 600, 1, 1920)).toBeNull();
  });
});

describe('pickClipMimeType', () => {
  it('takes WebM where it records and MP4 on Safari', () => {
    expect(pickClipMimeType(() => true)).toBe(CLIP_MIME_TYPES[0]);
    expect(pickClipMimeType((type) => type.startsWith('video/mp4'))).toBe('video/mp4;codecs=avc1');
    expect(pickClipMimeType(() => false)).toBeNull();
    expect(
      pickClipMimeType(() => {
        throw new Error('no');
      })
    ).toBeNull();
  });

  it('names the file by its container', () => {
    expect(clipExtension('video/mp4;codecs=avc1')).toBe('mp4');
    expect(clipExtension('video/webm;codecs=vp9')).toBe('webm');
    expect(clipFileName('Maison d’été', 'video/webm')).toBe('maison-d-ete-clip.webm');
  });
});

describe('orbitPoseAt', () => {
  it('turns once round the target at a steady pace, keeping distance and tilt', () => {
    const steps = 48;
    let previous = offset(orbitPoseAt(START, 0)).angle;
    for (let i = 1; i <= steps; i++) {
      const pose = orbitPoseAt(START, i / steps);
      const { radius, height, angle } = offset(pose);
      expect(radius).toBeCloseTo(10, 6);
      expect(height).toBeCloseTo(5, 6);
      expect(pose.target).toEqual(START.target);
      let turn = angle - previous;
      if (turn > Math.PI) turn -= 2 * Math.PI;
      if (turn < -Math.PI) turn += 2 * Math.PI;
      expect(turn).toBeCloseTo((2 * Math.PI) / steps, 6);
      previous = angle;
    }
    const end = orbitPoseAt(START, 1);
    expect(end.position[0]).toBeCloseTo(START.position[0], 6);
    expect(end.position[2]).toBeCloseTo(START.position[2], 6);
  });

  it('turns a pose about its target', () => {
    const quarter = turnedPose(START, Math.PI / 2);
    expect(quarter.position[0]).toBeCloseTo(10, 6);
    expect(quarter.position[2]).toBeCloseTo(0, 6);
  });
});

describe('the time-lapse', () => {
  it('runs from before sunrise to after dark', () => {
    expect(timeLapseHourAt(0)).toBe(TIMELAPSE_FROM_HOUR);
    expect(timeLapseHourAt(1)).toBe(TIMELAPSE_TO_HOUR);
    expect(timeLapseHourAt(2)).toBe(TIMELAPSE_TO_HOUR);
    expect(TIMELAPSE_FROM_HOUR).toBeLessThan(6);
    expect(TIMELAPSE_TO_HOUR).toBeGreaterThan(18);
  });
});

describe('the walk', () => {
  const route = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 3 },
  ];

  it('measures and walks a route', () => {
    expect(routeLength(route)).toBe(7);
    expect(pointAlong(route, 2)).toEqual({ x: 2, z: 0 });
    expect(pointAlong(route, 5)).toEqual({ x: 4, z: 1 });
    // Past the end, on along the last segment's line.
    expect(pointAlong(route, 8)).toEqual({ x: 4, z: 4 });
    expect(pointAlong([], 1)).toEqual({ x: 0, z: 0 });
  });

  it('stands at eye height and looks ahead along the route', () => {
    const first = pathPoseAt(route, 1.6, 0);
    expect(first.position).toEqual([0, 1.6, 0]);
    expect(first.target[0]).toBeGreaterThan(1);
    expect(first.target[1]).toBeLessThan(1.6);
    // Before the corner, the look already turns into it.
    const near = pathPoseAt(route, 1.6, 3.5 / 7);
    expect(near.target[2]).toBeGreaterThan(0);
    const last = pathPoseAt(route, 1.6, 1);
    expect(last.position[0]).toBeCloseTo(4, 6);
    expect(last.position[2]).toBeCloseTo(3, 6);
    expect(last.target[2]).toBeGreaterThan(3);
  });
});
