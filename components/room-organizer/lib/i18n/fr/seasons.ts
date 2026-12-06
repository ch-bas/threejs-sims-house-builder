import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Printemps",
  summer: "Été",
  autumn: "Automne",
  winter: "Hiver",
  fromSite: "Saison : {season} (date de la maison)",
  fromToday: "Saison : {season} (date du jour)",
  choreWater: "Arrose le jardin",
  choreHarvest: "Cueille des légumes",
  choreCook: "Cuisine la récolte",
  choreSnowman: "Fait un bonhomme de neige",
};
