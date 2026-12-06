import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Primavera",
  summer: "Verão",
  autumn: "Outono",
  winter: "Inverno",
  fromSite: "Estação: {season} (data do terreno)",
  fromToday: "Estação: {season} (data de hoje neste dispositivo; definir um local muda-a)",
  none: "Sem estações: sempre verão. Defina um local ou deixe as estações seguirem a data de hoje.",
  followToday: "As estações seguem a data de hoje",
  tenantGarden: "Jardim",
  choreWater: "Regando o jardim",
  choreHarvest: "Colhendo legumes",
  choreCook: "Cozinhando a colheita",
  choreSnowman: "Fazendo um boneco de neve",
};
