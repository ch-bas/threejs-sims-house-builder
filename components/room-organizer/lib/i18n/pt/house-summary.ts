import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "Resumo da casa",
  menuEntryHint: "A casa inteira como texto, para leitores de tela: andares, cômodos, portas, janelas e móveis",
  title: "Resumo da casa",
  intro: "“{house}” como texto: cada andar, seus cômodos, as portas e janelas deles e os móveis que há neles.",
  untitled: "Casa sem nome",
  overview: "Visão geral",
  footprint: "Área construída",
  footprintL: "Em L, {area} (dentro de {size})",
  storeys: "Andares",
  rooms: "Cômodos",
  doors: "Portas",
  windows: "Janelas",
  furniture: "Móveis",
  size: "Tamanho",
  roomNumber: "Cômodo {number}",
  sizeAndArea: "{size}, {area}",
  itemCount: "{item} × {count}",
  noFurniture: "Nenhum móvel.",
  elsewhere: "Em outro lugar deste andar",
  outside: "Do lado de fora",
  emptyStorey: "Ainda não há nada neste andar.",
  noRooms: "Nenhum cômodo encontrado neste andar.",
};
