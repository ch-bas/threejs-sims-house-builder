import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Frühling",
  summer: "Sommer",
  autumn: "Herbst",
  winter: "Winter",
  fromSite: "Jahreszeit: {season} (Datum des Hauses)",
  fromToday: "Jahreszeit: {season} (heutiges Datum)",
  choreWater: "Gießt den Garten",
  choreHarvest: "Erntet Gemüse",
  choreCook: "Kocht die Ernte",
  choreSnowman: "Baut einen Schneemann",
};
