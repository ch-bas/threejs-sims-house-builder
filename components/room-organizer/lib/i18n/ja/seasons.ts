import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "春",
  summer: "夏",
  autumn: "秋",
  winter: "冬",
  fromSite: "季節：{season}（家の日付）",
  fromToday: "季節：{season}（今日の日付）",
  choreWater: "庭に水やり中",
  choreHarvest: "野菜を収穫中",
  choreCook: "収穫を料理中",
  choreSnowman: "雪だるまを作っています",
};
