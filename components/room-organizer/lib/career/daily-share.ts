/**
 * Sending a daily-brief result (#1027): the house as a share link that also
 * carries the result, through the share sheet with a line of text, else the
 * clipboard, else a link to copy by hand — the same delivery as Share link
 * (`lib/share-delivery.ts`), so Safari's in-tap rules hold here too.
 */
import { notify } from '../editor-notices';
import { formatDate, formatMoney } from '../format';
import { t } from '../i18n';
import { encodeShareUrl } from '../share';
import { browserShareChannels, deliverShareLink, type ShareChannels, type ShareOutcome } from '../share-delivery';
import type { RoomLayout } from '../types';
import type { DailyResult } from './daily-result';

/** A date key as the shown language writes a date ("29/11/2026", "29.11.2026"). */
export function formatDayKey(date: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return formatDate(new Date(year, month - 1, day));
}

/** The line that goes with the link on the share sheet. */
export function dailyShareText(result: DailyResult): string {
  return t('careerDaily.shareText', {
    date: formatDayKey(result.date),
    stars: result.stars,
    score: result.score,
    leftover: formatMoney(result.leftover),
  });
}

/** `channels` whose share sheet also gets `text` beside the link. */
export function withShareText(channels: ShareChannels, text: string, shareData: (data: ShareData) => Promise<void>): ShareChannels {
  if (!channels.share) return channels;
  return { ...channels, share: (url: string) => shareData({ url, text }) };
}

/** The page's own address, which a share link opens. */
function pageOrigin(): string {
  return window.location.origin + window.location.pathname;
}

/**
 * Send the result. Call it straight from the click: the encoding starts
 * before the first `await`, inside the tap. Says how it went in a notice.
 */
export async function shareDailyResult(
  layout: RoomLayout,
  result: DailyResult,
  channels: ShareChannels = withShareText(browserShareChannels(), dailyShareText(result), (data) => navigator.share(data)),
  origin: string = pageOrigin()
): Promise<ShareOutcome> {
  const outcome = await deliverShareLink(encodeShareUrl(layout, origin, { daily: result }), channels);
  switch (outcome.kind) {
    case 'cancelled':
      break;
    case 'too-large':
      notify(t('careerDaily.tooLarge'), 'error');
      break;
    case 'shared':
      notify(t('careerDaily.sent'), 'success');
      break;
    case 'copied':
      notify(t('careerDaily.copied'), 'success');
      break;
    case 'manual':
      notify(t('notices.copyLink'), 'info', { copyText: outcome.url });
      break;
  }
  return outcome;
}
