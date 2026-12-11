import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "Résumé de la maison",
  menuEntryHint: "Toute la maison en texte, pour les lecteurs d’écran : étages, pièces, portes, fenêtres et meubles",
  title: "Résumé de la maison",
  intro: "« {house} » en texte : chaque étage, ses pièces, leurs portes et fenêtres, et les meubles qu’elles contiennent.",
  untitled: "Maison sans nom",
  overview: "Vue d’ensemble",
  footprint: "Emprise",
  footprintL: "En L, {area} (dans {size})",
  storeys: "Étages",
  rooms: "Pièces",
  doors: "Portes",
  windows: "Fenêtres",
  furniture: "Meubles",
  size: "Taille",
  roomNumber: "Pièce {number}",
  sizeAndArea: "{size}, {area}",
  itemCount: "{item} × {count}",
  noFurniture: "Aucun meuble.",
  elsewhere: "Ailleurs à cet étage",
  outside: "Dehors",
  emptyStorey: "Rien à cet étage pour l’instant.",
  noRooms: "Aucune pièce trouvée à cet étage.",
};
