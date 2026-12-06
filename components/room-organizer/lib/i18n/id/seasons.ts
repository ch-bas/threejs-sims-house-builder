import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Musim semi",
  summer: "Musim panas",
  autumn: "Musim gugur",
  winter: "Musim dingin",
  fromSite: "Musim: {season} (tanggal lokasi)",
  fromToday: "Musim: {season} (tanggal hari ini di perangkat ini; mengatur lokasi akan mengubahnya)",
  none: "Tanpa musim: selalu musim panas. Atur lokasi, atau biarkan musim mengikuti tanggal hari ini.",
  followToday: "Musim mengikuti tanggal hari ini",
  tenantGarden: "Taman",
  choreWater: "Menyiram kebun",
  choreHarvest: "Memetik sayuran",
  choreCook: "Memasak hasil panen",
  choreSnowman: "Membuat manusia salju",
};
