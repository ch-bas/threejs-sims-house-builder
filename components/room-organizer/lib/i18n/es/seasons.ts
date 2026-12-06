import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "Primavera",
  summer: "Verano",
  autumn: "Otoño",
  winter: "Invierno",
  fromSite: "Estación: {season} (fecha del terreno)",
  fromToday: "Estación: {season} (fecha de hoy en este dispositivo; fijar un lugar la cambia)",
  none: "Sin estaciones: siempre verano. Fija un lugar o deja que las estaciones sigan la fecha de hoy.",
  followToday: "Las estaciones siguen la fecha de hoy",
  tenantGarden: "Jardín",
  choreWater: "Regando el jardín",
  choreHarvest: "Recogiendo verduras",
  choreCook: "Cocinando la cosecha",
  choreSnowman: "Haciendo un muñeco de nieve",
};
