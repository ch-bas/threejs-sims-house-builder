import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "Resumen de la casa",
  menuEntryHint: "Toda la casa como texto, para lectores de pantalla: plantas, habitaciones, puertas, ventanas y muebles",
  title: "Resumen de la casa",
  intro: "«{house}» como texto: cada planta, sus habitaciones, sus puertas y ventanas, y los muebles que hay en ellas.",
  untitled: "Casa sin nombre",
  overview: "Vista general",
  footprint: "Superficie",
  footprintL: "En forma de L, {area} (dentro de {size})",
  storeys: "Plantas",
  rooms: "Habitaciones",
  doors: "Puertas",
  windows: "Ventanas",
  furniture: "Muebles",
  size: "Tamaño",
  roomNumber: "Habitación {number}",
  sizeAndArea: "{size}, {area}",
  itemCount: "{item} × {count}",
  noFurniture: "Sin muebles.",
  elsewhere: "En otra parte de esta planta",
  outside: "Fuera",
  emptyStorey: "Todavía no hay nada en esta planta.",
  noRooms: "No se encontraron habitaciones en esta planta.",
};
