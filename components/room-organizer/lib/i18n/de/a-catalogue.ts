import type { MessageParams, Translation } from '../core';
import type { aCatalogue as en } from '../en/a-catalogue';

const count = (p: MessageParams): number => Number(p.count);

export const aCatalogue: Translation<typeof en> = {
  securityCameras: 'Überwachungskameras',
  catalogue: 'Katalog',
  catalogueSelection: 'Katalogauswahl',
  all: 'Alle',
  previous: 'Zurück',
  next: 'Weiter',
  showCatalogue: 'Katalog einblenden',
  hideCatalogue: 'Katalog ausblenden',
  overBudget: 'Über dem Budget',
  stripTileHint:
    '{item} — {price}. Klick zum Aufnehmen und noch einmal zum Platzieren, zieh es in die Ansicht oder drück Enter, um es mit der Tastatur zu platzieren und auszurichten.',
  panelTileHint:
    '{item} — klick zum Aufnehmen und noch einmal zum Platzieren, zieh es in die Ansicht oder drück Enter, um es mit der Tastatur zu platzieren und auszurichten',
  modelCount: (p: MessageParams): string => (count(p) === 1 ? '1 Modell' : `${count(p)} Modelle`),
  cameraTypeHint: '{type}-Kamera — {blurb} ({models})',
  typeCamera: '{type}-Kamera',
  example: ' · z. B. {model}',
  dropsOnWall: 'Landet an der nächsten Wand · das genaue Modell wählst du in ihrem Panel',
  cctvDome: 'Dome',
  cctvBullet: 'Bullet',
  cctvPTZ: 'PTZ',
  cctvIndoor: 'Innen',
  cctvBattery: 'Akku',
  itemCount: (p: MessageParams): string => (count(p) === 1 ? '1 Objekt' : `${count(p)} Objekte`),
  searchFurniture: 'Möbel suchen',
  searchPlaceholder: '🔍 Möbel suchen…',
  noMatch: 'Keine Objekte passen zu diesem Filter.',
  tryBroader: 'Versuch eine breitere Kategorie oder leere die Suche.',
  panelHint: 'Klick zum Aufnehmen, dann klick zum Platzieren · in die Ansicht ziehen · Enter platziert per Tastatur',
  dragToLay: 'Zieh außerhalb des Hauses, um „{surface}“ zu verlegen',
  dragToLayEsc: 'Zieh außerhalb des Hauses, um „{surface}“ zu verlegen · Esc zum Beenden',
  stopLaying: 'Verlegen von Gartenflächen beenden',
  done: 'Fertig',
  gardenSurfaces: '🌿 Gartenflächen',
  layGround: 'Gartenfläche verlegen',
  dragRectangle: 'Zieh auf dem 2D-Grundriss ein Rechteck außerhalb des Hauses auf.',
  groundsFull: 'Ein Grundstück fasst höchstens {max} Gartenflächen.',
  groundsIntro: 'Leg eine Terrasse, eine Kieseinfahrt, ein Holzdeck oder einen Rasen auf dem Grundstück ums Haus an.',
  groundsOnLot: 'Gartenflächen auf dem Grundstück',
  groundKind: '{label}: Art',
  groundNotShown: ' · nicht angezeigt: {reason}',
  removeGround: '„{label}“ entfernen',
};
