import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "春季",
  summer: "夏季",
  autumn: "秋季",
  winter: "冬季",
  fromSite: "季节：{season}（房屋的日期）",
  fromToday: "季节：{season}（今天的日期）",
  choreWater: "浇花园中",
  choreHarvest: "采摘蔬菜中",
  choreCook: "烹饪收获中",
  choreSnowman: "堆雪人中",
};
