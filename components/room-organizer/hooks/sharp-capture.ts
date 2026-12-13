/**
 * Captures and the sharp people (#1208 review): a photo waits briefly for
 * the sharp bodies of the people in its frame, a 360° panorama sharpens
 * people in every direction around its eye, and a recorded clip keeps the
 * set it started with (no frame catches a swap). The capture code holds a
 * capture here; hooks/use-sharp-people reads it on each check and answers
 * `sharpPeopleReady`. Module state: one editor, one capture at a time.
 */

export type SharpCapture =
  | { kind: 'still' }
  | { kind: 'panorama'; eye: { x: number; y: number; z: number } }
  | { kind: 'clip' };

/** The longest a photo waits for sharp bodies still loading. */
export const SHARP_WAIT_MS = 1500;
const POLL_MS = 50;

let held: SharpCapture | null = null;
/** Runs a check now; true while a body the people in view should wear is still loading. */
let probe: (() => boolean) | null = null;

export function sharpCapture(): SharpCapture | null {
  return held;
}

/** Hold a capture until the returned function is called. */
export function holdSharpCapture(capture: SharpCapture): () => void {
  held = capture;
  return () => {
    if (held === capture) held = null;
  };
}

/** The sharp people's check, while they are on; returns the unregister. */
export function setSharpProbe(next: () => boolean): () => void {
  probe = next;
  return () => {
    if (probe === next) probe = null;
  };
}

/**
 * Resolves once nothing the people in view should wear is still loading,
 * or after `limit` ms, or at once while sharp people are off.
 */
export async function sharpPeopleReady(limit = SHARP_WAIT_MS): Promise<void> {
  const started = performance.now();
  while (probe?.() === true && performance.now() - started < limit) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
