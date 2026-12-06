import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Musim semi",
  summer: "Musim panas",
  autumn: "Musim gugur",
  winter: "Musim dingin",
  fromSite: "Musim: {season} (tanggal rumah)",
  fromToday: "Musim: {season} (tanggal hari ini)",
  choreWater: "Menyiram kebun",
  choreHarvest: "Memetik sayuran",
  choreCook: "Memasak hasil panen",
  choreSnowman: "Membuat manusia salju",
};
