import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "春",
  summer: "夏",
  autumn: "秋",
  winter: "冬",
  fromSite: "季節：{season}（敷地の日付）",
  fromToday: "季節：{season}（この端末の今日の日付。敷地を設定すると変わります）",
  none: "季節なし：いつも夏です。敷地を設定するか、季節を今日の日付に合わせてください。",
  followToday: "季節を今日の日付に合わせる",
  tenantGarden: "庭",
  choreWater: "庭に水やり中",
  choreHarvest: "野菜を収穫中",
  choreCook: "収穫を料理中",
  choreSnowman: "雪だるまを作っています",
};
