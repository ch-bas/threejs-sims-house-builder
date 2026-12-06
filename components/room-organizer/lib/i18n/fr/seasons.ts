import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Printemps",
  summer: "Été",
  autumn: "Automne",
  winter: "Hiver",
  fromSite: "Saison : {season} (date du terrain)",
  fromToday: "Saison : {season} (date du jour sur cet appareil ; définir un lieu la change)",
  none: "Pas de saisons : toujours l'été. Définissez un lieu, ou laissez les saisons suivre la date du jour.",
  followToday: "Les saisons suivent la date du jour",
  tenantGarden: "Jardin",
  choreWater: "Arrose le jardin",
  choreHarvest: "Cueille des légumes",
  choreCook: "Cuisine la récolte",
  choreSnowman: "Fait un bonhomme de neige",
};
