/** Importierte 3D-Modelle als Möbel (#1179). */
import { type MessageParams, type Translation, plural } from '../core';
import type { modelImport as en } from '../en/model-import';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const modelImport: Translation<typeof en> = {
  importButton: "3D-Modell importieren",
  reading: "Modell wird gelesen …",
  hint: "Eine GLB-Datei bis {size} MB. Sie kommt zu „Meine Möbel“ und wird wie jedes Stück aufgestellt.",
  formTitle: "Neues Stück aus einem 3D-Modell",
  keepProportions: "Proportionen beibehalten",
  ownSize: "Eigene Größe des Modells: {size} × {height}.",
  pieceShape: "3D-Modell",
  notGlb: "Diese Datei ist kein GLB-Modell. Exportiere es als binäres glTF (.glb) und versuche es erneut.",
  tooLarge: "Dieses Modell ist größer als {size} MB.",
  externalFiles: "Dieses Modell braucht Dateien daneben. Exportiere es als eine GLB-Datei, die alles enthält.",
  unsupported: "Dieses Modell nutzt etwas, das diese App nicht lesen kann, etwa Komprimierung, ein Rig oder WebP-Texturen.",
  tooManyTriangles: "Dieses Modell hat mehr als {limit} Dreiecke. Vereinfache es und versuche es erneut.",
  textureTooLarge: "Eine Textur des Modells ist an einer Seite größer als {size} Pixel.",
  tooManyTextures: "Dieses Modell enthält mehr als {limit} Texturen.",
  tooComplex: "Dieses Modell ist zu komplex: Es hat zu viele Teile oder Punkte. Vereinfache es und versuche es erneut.",
  texturesTooLarge: "Die Texturen dieses Modells sind zusammen zu groß. Verwende weniger oder kleinere Texturen und versuche es erneut.",
  noGeometry: "Dieses Modell enthält nichts zum Zeichnen.",
  unreadable: "Dieses Modell konnte nicht gelesen werden.",
  notKept: "Dieser Browser konnte das Modell nicht speichern.",
  sessionOnly: "„{name}“ gespeichert, aber dieser Browser konnte das Modell nicht behalten: Nach dem Neuladen erscheint es als Quader.",
  missing: (p) =>
    plural(n(p), {
      one: "Dieses Haus enthält {count} importiertes 3D-Modell, das auf diesem Gerät fehlt: Es erscheint als Quader.",
      other: "Dieses Haus enthält {count} importierte 3D-Modelle, die auf diesem Gerät fehlen: Sie erscheinen als Quader.",
    }),
};
