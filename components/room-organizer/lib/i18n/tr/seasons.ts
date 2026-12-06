import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "İlkbahar",
  summer: "Yaz",
  autumn: "Sonbahar",
  winter: "Kış",
  fromSite: "Mevsim: {season} (evin tarihi)",
  fromToday: "Mevsim: {season} (bugünün tarihi)",
  choreWater: "Bahçeyi suluyor",
  choreHarvest: "Sebze topluyor",
  choreCook: "Hasadı pişiriyor",
  choreSnowman: "Kardan adam yapıyor",
};
