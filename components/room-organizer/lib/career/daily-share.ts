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
import {
  browserFileChannels,
  browserShareChannels,
  deliverHouseFile,
  deliverShareLink,
  houseFile,
  type FileChannels,
  type ShareChannels,
  type ShareOutcome,
} from '../share-delivery';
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
 * The notice action that hands over the house as a file, when the link left
 * the floor-plan image out (#934): as the main Share link offers it.
 */
function fileAction(layout: RoomLayout, files: FileChannels) {
  return {
    action: {
      label: t(files.shareFile ? 'notices.shareFileButton' : 'notices.downloadFileButton'),
      name: files.shareFile ? t('notices.shareFileName') : t('notices.downloadFileName'),
      run: () => {
        // Called in the click: the sheet opens inside the tap.
        void deliverHouseFile(houseFile(layout), files).then((sent) => {
          if (sent === 'shared') notify(t('notices.houseFileSent'), 'success');
        });
      },
    },
  };
}

export interface DailyShareOptions {
  readonly channels?: ShareChannels;
  readonly origin?: string;
  /** Where the house file goes when the link leaves the floor-plan image out; the browser's by default. */
  readonly files?: FileChannels;
}

/**
 * Send the result. Call it straight from the click: the encoding starts
 * before the first `await`, inside the tap. Says how it went in a notice,
 * as the main Share link does: the left-out floor plan with the file
 * offered, and a fresh tap on the sheet when only copying by hand is left.
 */
export async function shareDailyResult(layout: RoomLayout, result: DailyResult, options: DailyShareOptions = {}): Promise<ShareOutcome> {
  const channels = options.channels ?? withShareText(browserShareChannels(), dailyShareText(result), (data) => navigator.share(data));
  const outcome = await deliverShareLink(encodeShareUrl(layout, options.origin ?? pageOrigin(), { daily: result }), channels);
  const files = (): FileChannels => options.files ?? browserFileChannels();
  switch (outcome.kind) {
    case 'cancelled':
      break;
    case 'too-large':
      notify(t('careerDaily.tooLarge'), 'error');
      break;
    case 'shared':
      if (outcome.strippedFloorPlan) notify(t('notices.linkSentPlanLeftOut'), 'success', fileAction(layout, files()));
      else notify(t('careerDaily.sent'), 'success');
      break;
    case 'copied':
      if (outcome.strippedFloorPlan) notify(t('notices.linkCopiedPlanLeftOut'), 'success', fileAction(layout, files()));
      else notify(t('careerDaily.copied'), 'success');
      break;
    case 'manual': {
      // The notice and its link stay until the sheet has really taken it.
      const { url, share } = outcome;
      notify(t('notices.copyLink'), 'info', {
        copyText: url,
        ...(share
          ? {
              action: {
                label: t('notices.shareAction'),
                name: t('notices.shareActionName'),
                keepOpen: true as const,
                run: () =>
                  share().then(
                    () => {
                      notify(t('careerDaily.sent'), 'success');
                      return true;
                    },
                    () => false
                  ),
              },
            }
          : {}),
      });
      break;
    }
  }
  return outcome;
}
