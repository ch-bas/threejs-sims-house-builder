import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "Dieses Objekt in AR (1:1)",
  viewItemHint: "Das ausgewählte Objekt in echter Größe, um zu sehen, ob es in deinen Raum passt",
  searching: "Bewege dein Telefon langsam, um einen Tisch oder den Boden zu finden.",
  tapToPlace: "Tippe, um es auf den Ring zu stellen.",
  placed: "Tippe auf eine andere Stelle, um es zu verschieben.",
  startFailed: "AR konnte nicht starten. Versuch es erneut und erlaube die Kamera, wenn du gefragt wirst.",
  itemFailed: "Das AR-Modell dieses Objekts konnte nicht erstellt werden.",
};
