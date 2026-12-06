import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Frühling",
  summer: "Sommer",
  autumn: "Herbst",
  winter: "Winter",
  fromSite: "Jahreszeit: {season} (Datum des Grundstücks)",
  fromToday: "Jahreszeit: {season} (heutiges Datum auf diesem Gerät; ein Standort ändert sie)",
  none: "Keine Jahreszeiten: immer Sommer. Lege einen Standort fest oder lass die Jahreszeiten dem heutigen Datum folgen.",
  followToday: "Jahreszeiten folgen dem heutigen Datum",
  tenantGarden: "Garten",
  choreWater: "Gießt den Garten",
  choreHarvest: "Erntet Gemüse",
  choreCook: "Kocht die Ernte",
  choreSnowman: "Baut einen Schneemann",
};
