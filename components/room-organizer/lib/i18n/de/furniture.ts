/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "Meine Möbel",
  intro: "Füge ein Möbelstück, das du schon hast, in seiner echten Größe hinzu. Gespeicherte Stücke stellst du wie jedes Objekt auf.",
  empty: "Noch keine Stücke.",
  newPiece: "Neues Stück",
  closeForm: "Formular schließen",
  name: "Name",
  shape: "Form",
  shapeBox: "Quader",
  shapeLShape: "L-Form",
  shapeCylinder: "Zylinder",
  width: "Breite",
  depth: "Tiefe",
  height: "Höhe",
  colour: "Farbe",
  category: "Kategorie",
  price: "Preis",
  sizeHint: "Gib Meter oder Fuß und Zoll ein, etwa 2,1 m oder 6' 11\".",
  save: "In „Meine Möbel“ speichern",
  placeHint: "{name} — klicke, um es aufzunehmen, und klicke erneut, um es abzustellen, oder drücke Enter, um es mit der Tastatur zu platzieren und auszurichten",
  deleteNamed: "{name} löschen",
  deleteTitle: "„{name}“ löschen?",
  deleteBody: "Es verschwindet aus „Meine Möbel“. Bereits aufgestellte Stücke bleiben im Haus.",
  delete: "Löschen",
  saved: "„{name}“ in „Meine Möbel“ gespeichert.",
  noName: "Gib dem Stück einen Namen.",
  badWidth: "Gib eine Breite zwischen {min} und {max} ein.",
  badDepth: "Gib eine Tiefe zwischen {min} und {max} ein.",
  badHeight: "Gib eine Höhe zwischen {min} und {max} ein.",
  badPrice: "Gib einen Preis zwischen {min} und {max} ein.",
  full: "„Meine Möbel“ ist voll: Lösche zuerst ein Stück.",
  notSaved: "Im Speicher dieses Browsers ist kein Platz mehr für das Stück.",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { one: "{count} Stück aus „Meine Möbel“", other: "{count} Stücke aus „Meine Möbel“" }),
  skippedPieces: (p) => plural(n(p), { one: "{count} Stück aus „Meine Möbel“: die Liste ist voll", other: "{count} Stücke aus „Meine Möbel“: die Liste ist voll" }),
  failedPieces: "Meine Möbel",
  notInGame: 'Eigene Möbel kannst du im Spielmodus nicht aufstellen.',
};
