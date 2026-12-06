/**
 * The video clip's recorder (#1118): the scene canvas as a stream, into the
 * browser's own MediaRecorder (WebM where it records, MP4 on Safari). The
 * editor draws on demand, so the clip draws its own frames: a fixed number
 * of steps, each posed and drawn by the caller in one task (`frame`) and
 * handed to the stream with `requestFrame`, paced at the clip's rate. A
 * device too slow for the rate gets every step later rather than fewer
 * steps; one that falls far behind stops early and keeps what it has.
 *
 * It never hangs: the stop is awaited only once recording started, and
 * for a few seconds at most; the stream's tracks always stop.
 *
 * Loaded on demand, with the shutter's button. No React and no three.js
 * import: the caller's `frame` does the drawing.
 */

import { CLIP_WALL_CLOCK_FACTOR } from '../lib/clip-plan';

export interface ClipRecorderInput {
  canvas: HTMLCanvasElement;
  steps: number;
  fps: number;
  mimeType: string;
  videoBitsPerSecond: number;
  /** Pose the scene for step `index` and draw it, in this task. False stops the clip (nothing kept). */
  frame(index: number): boolean;
  /** True once the clip should stop (Cancel, photo mode ended): nothing is kept. */
  stopped(): boolean;
  /** 0..1 as steps are drawn. */
  onProgress(fraction: number): void;
}

export interface ClipResult {
  blob: Blob;
  mimeType: string;
  /** Steps drawn: fewer than asked when the device fell behind and the clip stopped early. */
  steps: number;
}

type CaptureTrack = MediaStreamTrack & { requestFrame?: () => void };

/** The longest wait for the recorder to hand over its last data (ms). */
const STOP_TIMEOUT_MS = 3000;

/** A macrotask after `ms`. */
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

/** The clip, or null when it was stopped or the browser made nothing. Throws when the browser can't record. */
export async function recordClip(input: ClipRecorderInput): Promise<ClipResult | null> {
  const { canvas, steps, fps, frame, stopped, onProgress } = input;
  // One frame per request where the browser can; else frames at the rate.
  let stream = canvas.captureStream(0);
  let track = stream.getVideoTracks()[0] as CaptureTrack | undefined;
  if (!track || typeof track.requestFrame !== 'function') {
    for (const old of stream.getTracks()) old.stop();
    stream = canvas.captureStream(fps);
    track = stream.getVideoTracks()[0] as CaptureTrack | undefined;
  }
  const requestFrame = track && typeof track.requestFrame === 'function' ? () => track.requestFrame?.() : () => undefined;
  const stopTracks = () => {
    for (const old of stream.getTracks()) old.stop();
  };
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: input.mimeType, videoBitsPerSecond: input.videoBitsPerSecond });
  } catch (error) {
    stopTracks();
    throw error;
  }
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const ended = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => resolve();
  });

  let started = false;
  let drawn = 0;
  let kept = true;
  try {
    recorder.start(1000);
    started = true;
    const stepMs = 1000 / fps;
    const limitMs = steps * stepMs * CLIP_WALL_CLOCK_FACTOR;
    await wait(0);
    const start = performance.now();
    for (let index = 0; index < steps; index++) {
      // A hidden tab's timers crawl and nothing paints: the clip stops.
      if (stopped() || document.hidden || !frame(index)) {
        kept = false;
        break;
      }
      requestFrame();
      drawn++;
      onProgress(drawn / steps);
      if (index === steps - 1) break;
      const now = performance.now();
      if (now - start > limitMs) break;
      await wait(start + (index + 1) * stepMs - now);
    }
    // The last frame stays its full step before the clip ends.
    if (kept) await wait(stepMs);
  } finally {
    if (started && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Already stopping.
      }
      await Promise.race([ended, wait(STOP_TIMEOUT_MS)]);
    }
    stopTracks();
  }
  if (!kept || stopped() || drawn < 2 || chunks.length === 0) return null;
  const mimeType = recorder.mimeType || input.mimeType;
  return { blob: new Blob(chunks, { type: mimeType.split(';')[0] ?? mimeType }), mimeType, steps: drawn };
}
