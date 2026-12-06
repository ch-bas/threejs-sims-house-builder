import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "Dein Foto",
  choose: "Mein Foto verwenden…",
  change: "Foto ändern…",
  remove: "Foto entfernen",
  floorImage: "Bodenbild",
  wallImage: "Wandbild",
  chooseImage: "Mein Bild verwenden…",
  changeImage: "Bild ändern…",
  removeImage: "Bild entfernen",
  tileWidth: "Fliesenbreite",
  tileHeight: "Fliesenhöhe",
  tileHint: "Die echte Größe einer Fliese, zum Beispiel {example}.",
  tileRange: "Eine Fliese ist pro Seite zwischen {min} und {max} groß.",
  working: "Bild wird gelesen…",
  notImage: "Diese Datei ist kein Bild.",
  unreadable: "Dieses Bild konnte nicht gelesen werden.",
  sessionOnly: "Dieser Browser konnte das Bild nicht behalten, es ist nur sichtbar, bis die Seite geschlossen wird.",
  shareNote: "Geteilte Links enthalten deine Bilder nicht: Dort sind ihre Farben zu sehen.",
};
