'use client';

import { useEyedropperLayer, type UseEyedropperLayerOptions } from './hooks/use-eyedropper-layer';

export type EyedropperLayerProps = UseEyedropperLayerOptions;

/**
 * Renders nothing: while a colour picker's pipette is armed, it takes the
 * next press on the 3D scene or the 2D plan and hands back that surface's
 * colour (#1116). Mounted once by the editor, beside the scene effects;
 * until it is, the pipette isn't offered.
 */
export function EyedropperLayer(props: EyedropperLayerProps): null {
  useEyedropperLayer(props);
  return null;
}
