import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "Hausübersicht",
  menuEntryHint: "Das ganze Haus als Text, für Screenreader: Etagen, Räume, Türen, Fenster und Möbel",
  title: "Hausübersicht",
  intro: "„{house}“ als Text: jede Etage, ihre Räume, deren Türen und Fenster und die Möbel darin.",
  untitled: "Unbenanntes Haus",
  overview: "Überblick",
  footprint: "Grundfläche",
  footprintL: "L-förmig, {area} (in {size})",
  storeys: "Etagen",
  rooms: "Räume",
  doors: "Türen",
  windows: "Fenster",
  furniture: "Möbel",
  size: "Größe",
  roomNumber: "Raum {number}",
  sizeAndArea: "{size}, {area}",
  itemCount: "{item} × {count}",
  noFurniture: "Keine Möbel.",
  elsewhere: "Sonst auf dieser Etage",
  outside: "Draußen",
  emptyStorey: "Auf dieser Etage ist noch nichts.",
  noRooms: "Auf dieser Etage wurden keine Räume gefunden.",
};
