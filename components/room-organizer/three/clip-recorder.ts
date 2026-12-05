/**
 * The video clip's recorder (#1118): the scene canvas as a stream, into the
 * browser's own MediaRecorder (WebM where it records, MP4 on Safari). The
 * editor draws on demand, so the clip draws its own frames: a fixed number
 * of steps, each posed by the caller, drawn with `renderer.render` here and
 * handed to the stream with `requestFrame`, paced at the clip's rate. A
 * device too slow for the rate gets every step later rather than fewer
 * steps; one that falls far behind stops early and keeps what it has.
 *
 * Loaded on demand, with the shutter's button. No React and no three.js
 * import: the caller's `draw` does the drawing.
 */

import { CLIP_WALL_CLOCK_FACTOR } from '../lib/clip-plan';

export interface ClipRecorderInput {
  canvas: HTMLCanvasElement;
  steps: number;
  fps: number;
  mimeType: string;
  videoBitsPerSecond: number;
  /** Put the scene where step `index` shows it (camera, hour). */
  pose(index: number): void;
  /** Draw the frame. */
  draw(): void;
  /** 0..1 as steps are drawn. */
  onProgress(fraction: number): void;
}

export interface ClipResult {
  blob: Blob;
  mimeType: string;
  /** Steps drawn: fewer than asked when the clip stopped early. */
  steps: number;
}

export interface ClipRecording {
  /** The clip, or null when it was cancelled or the browser made nothing. */
  done: Promise<ClipResult | null>;
  cancel(): void;
}

type CaptureTrack = MediaStreamTrack & { requestFrame?: () => void };

/** A macrotask after `ms`: React applies a step's hour and the page paints in between. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

/** Whether this browser can record a canvas at all. */
export function canRecordCanvas(canvas: HTMLCanvasElement | null): boolean {
  return typeof MediaRecorder !== 'undefined' && canvas !== null && typeof canvas.captureStream === 'function';
}

export function recordClip(input: ClipRecorderInput): ClipRecording {
  const { canvas, steps, fps, pose, draw, onProgress } = input;
  let cancelled = false;
  // One frame per request where the browser can; else frames at the rate.
  let stream = canvas.captureStream(0);
  let track = stream.getVideoTracks()[0] as CaptureTrack | undefined;
  if (!track || typeof track.requestFrame !== 'function') {
    for (const old of stream.getTracks()) old.stop();
    stream = canvas.captureStream(fps);
    track = stream.getVideoTracks()[0] as CaptureTrack | undefined;
  }
  const requestFrame = track && typeof track.requestFrame === 'function' ? () => track.requestFrame?.() : () => undefined;
  const recorder = new MediaRecorder(stream, { mimeType: input.mimeType, videoBitsPerSecond: input.videoBitsPerSecond });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => resolve();
  });

  const run = async (): Promise<ClipResult | null> => {
    let drawn = 0;
    try {
      recorder.start(1000);
      const stepMs = 1000 / fps;
      const limitMs = steps * stepMs * CLIP_WALL_CLOCK_FACTOR;
      pose(0);
      await wait(0);
      const start = performance.now();
      for (let index = 0; index < steps; index++) {
        if (cancelled || document.hidden) break;
        draw();
        requestFrame();
        drawn++;
        onProgress(drawn / steps);
        if (index === steps - 1) break;
        pose(index + 1);
        const now = performance.now();
        if (now - start > limitMs) break;
        await wait(start + (index + 1) * stepMs - now);
      }
      // The last frame stays its full step before the clip ends.
      if (!cancelled) await wait(1000 / fps);
    } finally {
      if (recorder.state !== 'inactive') recorder.stop();
      await stopped;
      for (const old of stream.getTracks()) old.stop();
    }
    // A hidden tab stops the clip: its timers crawl and nothing paints.
    if (cancelled || document.hidden || drawn < 2 || chunks.length === 0) return null;
    const mimeType = recorder.mimeType || input.mimeType;
    return { blob: new Blob(chunks, { type: mimeType.split(';')[0] ?? mimeType }), mimeType, steps: drawn };
  };

  return {
    done: run(),
    cancel() {
      cancelled = true;
    },
  };
}
