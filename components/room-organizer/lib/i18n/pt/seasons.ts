import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Primavera",
  summer: "Verão",
  autumn: "Outono",
  winter: "Inverno",
  fromSite: "Estação: {season} (data da casa)",
  fromToday: "Estação: {season} (data de hoje)",
  choreWater: "Regando o jardim",
  choreHarvest: "Colhendo legumes",
  choreCook: "Cozinhando a colheita",
  choreSnowman: "Fazendo um boneco de neve",
};
