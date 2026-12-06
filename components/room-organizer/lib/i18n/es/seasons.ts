import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Primavera",
  summer: "Verano",
  autumn: "Otoño",
  winter: "Invierno",
  fromSite: "Estación: {season} (fecha de la casa)",
  fromToday: "Estación: {season} (fecha de hoy)",
  choreWater: "Regando el jardín",
  choreHarvest: "Recogiendo verduras",
  choreCook: "Cocinando la cosecha",
  choreSnowman: "Haciendo un muñeco de nieve",
};
