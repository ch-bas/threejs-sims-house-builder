import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "İlkbahar",
  summer: "Yaz",
  autumn: "Sonbahar",
  winter: "Kış",
  fromSite: "Mevsim: {season} (arsanın tarihi)",
  fromToday: "Mevsim: {season} (bu cihazdaki bugünün tarihi; bir konum belirlemek bunu değiştirir)",
  none: "Mevsim yok: hep yaz. Bir konum belirleyin ya da mevsimler bugünün tarihini izlesin.",
  followToday: "Mevsimler bugünün tarihini izler",
  tenantGarden: "Bahçe",
  choreWater: "Bahçeyi suluyor",
  choreHarvest: "Sebze topluyor",
  choreCook: "Hasadı pişiriyor",
  choreSnowman: "Kardan adam yapıyor",
};
