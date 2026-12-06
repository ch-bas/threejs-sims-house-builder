import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "春季",
  summer: "夏季",
  autumn: "秋季",
  winter: "冬季",
  fromSite: "季节：{season}（场地的日期）",
  fromToday: "季节：{season}（本设备的今天日期；设置场地会改变它）",
  none: "没有季节：一直是夏季。请设置场地，或让季节跟随今天的日期。",
  followToday: "季节跟随今天的日期",
  tenantGarden: "花园",
  choreWater: "浇花园中",
  choreHarvest: "采摘蔬菜中",
  choreCook: "烹饪收获中",
  choreSnowman: "堆雪人中",
};
