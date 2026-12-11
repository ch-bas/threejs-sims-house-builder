import { arHandoffUrl } from './ar-handoff';
import { encodeQr, qrSvgPath } from './qr-code';
import { encodeShareUrl, isShareUrlReasonablySized } from './share';
import type { RoomLayout } from './types';

/** What the code opens: the house, or the house with AR ready to start on a phone (#1177). */
export type ShareQrMode = 'share' | 'ar';

/** The quiet zone the standard asks for, in modules. */
export const QR_QUIET_ZONE = 4;

export type ShareQrView =
  | { kind: 'working' }
  /** `modules`: the side with the quiet zone, the SVG's viewBox. */
  | { kind: 'code'; url: string; path: string; modules: number; strippedFloorPlan: boolean }
  /** The link is longer than any QR code holds. */
  | { kind: 'too-long'; length: number; max: number }
  /** Too large for a link at all. */
  | { kind: 'too-large' }
  | { kind: 'failed' };

/** The house's link, then its code; or why there is no code. */
export async function shareQrView(layout: RoomLayout, origin: string, mode: ShareQrMode): Promise<ShareQrView> {
  const { url: shareUrl, strippedFloorPlan } = await encodeShareUrl(layout, origin);
  if (!isShareUrlReasonablySized(shareUrl)) return { kind: 'too-large' };
  const url = mode === 'ar' ? arHandoffUrl(shareUrl) : shareUrl;
  const result = encodeQr(url);
  // A link is ASCII: its bytes are its characters.
  if (!result.ok) return { kind: 'too-long', length: result.bytes, max: result.maxBytes };
  return { kind: 'code', url, path: qrSvgPath(result.code, QR_QUIET_ZONE), modules: result.code.size + QR_QUIET_ZONE * 2, strippedFloorPlan };
}
