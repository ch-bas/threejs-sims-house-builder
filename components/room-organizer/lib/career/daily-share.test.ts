import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeLayout } from '../__testfixtures__/fixtures';
import { subscribeNotices, type Notice } from '../editor-notices';
import { readShareHash } from '../share';
import { dailyShareText, formatDayKey, shareDailyResult, withShareText } from './daily-share';
import type { DailyResult } from './daily-result';

const RESULT: DailyResult = { date: '2026-11-29', stars: 3, score: 88, leftover: 4200 };
const ORIGIN = 'https://example.com/app';

let stop: () => void = () => {};
afterEach(() => stop());

function noticesSeen(): Notice[] {
  const seen: Notice[] = [];
  stop = subscribeNotices((notice) => seen.push(notice));
  return seen;
}

describe('daily share (#1027)', () => {
  it('writes the line for the share sheet', () => {
    expect(dailyShareText(RESULT)).toBe(`Daily brief ${formatDayKey('2026-11-29')}: 3 of 3 stars, score 88, $4,200 left. Can you beat it?`);
  });

  it('gives the sheet the text beside the link, and leaves channels without a sheet alone', async () => {
    const shareData = vi.fn(() => Promise.resolve());
    const channels = withShareText({ share: () => Promise.resolve() }, 'hello', shareData);
    await channels.share!('https://x');
    expect(shareData).toHaveBeenCalledWith({ url: 'https://x', text: 'hello' });
    const copyOnly = { writeText: () => Promise.resolve() };
    expect(withShareText(copyOnly, 'hello', shareData)).toBe(copyOnly);
  });

  it('sends a link that opens the house with the result', async () => {
    const seen = noticesSeen();
    let sent = '';
    const outcome = await shareDailyResult(makeLayout({ id: 'h1' }), RESULT, { share: (url) => ((sent = url), Promise.resolve()) }, ORIGIN);
    expect(outcome.kind).toBe('shared');
    const opened = await readShareHash(sent.slice(sent.indexOf('#layout=')));
    expect(opened.ok && opened.daily).toEqual(RESULT);
    expect(seen.map((notice) => notice.message)).toEqual(['Result sent.']);
  });

  it('copies when there is no sheet, and hands the link over when nothing takes it', async () => {
    const seen = noticesSeen();
    expect((await shareDailyResult(makeLayout(), RESULT, { writeText: () => Promise.resolve() }, ORIGIN)).kind).toBe('copied');
    const manual = await shareDailyResult(makeLayout(), RESULT, {}, ORIGIN);
    expect(manual.kind).toBe('manual');
    expect(seen.map((notice) => notice.message)).toEqual(['Link to your result copied.', 'Copy this share link:']);
    expect(seen[1]!.copyText).toContain('#layout=2.');
  });

  it('says nothing when the sheet is dismissed', async () => {
    const seen = noticesSeen();
    const dismissed = () => Promise.reject(new DOMException('closed', 'AbortError'));
    expect((await shareDailyResult(makeLayout(), RESULT, { share: dismissed }, ORIGIN)).kind).toBe('cancelled');
    expect(seen).toEqual([]);
  });
});
