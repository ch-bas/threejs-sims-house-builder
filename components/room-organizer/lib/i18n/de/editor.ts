import { plural, type MessageParams, type Translation } from '../core';
import type { editor as en } from '../en/editor';

/** „Sofa“ or „3 Objekte“ (accusative = nominative here). */
const what = (p: MessageParams): string =>
  p.item !== undefined ? `„${p.item}“` : plural(Number(p.count), { one: '{count} Objekt', other: '{count} Objekte' }, 'de');
/** Dative: „Sofa“ or „3 Objekten“. */
const whatDat = (p: MessageParams): string =>
  p.item !== undefined ? `„${p.item}“` : plural(Number(p.count), { one: '{count} Objekt', other: '{count} Objekten' }, 'de');
const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');
const SIDES: Readonly<Record<string, string>> = { north: 'Nordwand', east: 'Ostwand', south: 'Südwand', west: 'Westwand' };
const side = (p: MessageParams): string => SIDES[String(p.side)] ?? String(p.side);
/** "der (inneren) Ostwand" (dative), "die (innere) Ostwand" (accusative). */
const wallDat = (p: MessageParams): string => `der ${p.inner ? 'inneren ' : ''}${side(p)}`;
const wallAcc = (p: MessageParams): string => `die ${p.inner ? 'innere ' : ''}${side(p)}`;

export const editor: Translation<typeof en> = {
  lockedNoteTouch: 'Fixiert. Tippe auf Entsperren, um es zu verschieben oder zu drehen.',
  lockedNotePointer: 'Fixiert. Drücke U oder Entsperren, um es zu verschieben oder zu drehen.',
  lockedOneTouch: '„{item}“ ist gesperrt. Tippe auf Entsperren, um es zu verschieben oder zu drehen.',
  lockedOnePointer: '„{item}“ ist gesperrt. Drücke U oder Entsperren, um es zu verschieben oder zu drehen.',
  lockedManyTouch: 'Diese {count} Objekte sind gesperrt. Tippe auf Entsperren, um sie zu verschieben oder zu drehen.',
  lockedManyPointer: 'Diese {count} Objekte sind gesperrt. Drücke U oder Entsperren, um sie zu verschieben oder zu drehen.',
  removedOne: '„{item}“ entfernt',
  removedMany: '{count} Objekte entfernt',
  removedOneFrom: '„{item}“ entfernt ({floor})',
  removedManyFrom: '{count} Objekte entfernt ({floor})',
  removedUnnamed: 'Objekt',
  wallGoneWithOne: 'Wand mit „{item}“ abgerissen',
  wallGoneWithMany: 'Wand mit {count} Objekten darauf abgerissen',
  wallsGoneWithOne: 'Innenwände mit „{item}“ entfernt',
  wallsGoneWithMany: 'Innenwände mit {count} Objekten darauf entfernt',
  undoStale: 'Das Haus hat sich seitdem geändert. Nutze Rückgängig in der Werkzeugleiste (Strg+Z), um zurückzugehen.',
  undoButton: 'Rückgängig',

  stepMove: (p) => `${what(p)} verschieben${on(p)}`,
  stepTurn: (p) => `${what(p)} drehen${on(p)}`,
  stepResize: (p) => `Größe von ${whatDat(p)} ändern${on(p)}`,
  stepRecolour: (p) => `${what(p)} umfärben${on(p)}`,
  stepLock: (p) => `${what(p)} sperren${on(p)}`,
  stepUnlock: (p) => `${what(p)} entsperren${on(p)}`,
  stepGroup: (p) => `${what(p)} gruppieren${on(p)}`,
  stepUngroup: (p) => `Gruppe von ${whatDat(p)} auflösen${on(p)}`,
  stepEdit: (p) => `${what(p)} bearbeiten${on(p)}`,
  stepAdd: (p) => `${what(p)} hinzufügen${on(p)}`,
  stepRemove: (p) => `${what(p)} entfernen${on(p)}`,
  stepWalls: (p) => `Wände ändern${on(p)}`,
  stepWallShown: (p) => `Wand ein- oder ausblenden${on(p)}`,
  stepZones: (p) => `Zonen ändern${on(p)}`,
  stepDimension: (p) => `Maß anheften oder lösen${on(p)}`,
  stepStoreyHeight: (p) => `Geschosshöhe ändern${on(p)}`,
  stepFinish: (p) => `Oberfläche ändern${on(p)}`,
  stepFloorEdit: (p) => `Etage bearbeiten${on(p)}`,
  stepReorderFloors: 'Etagen umsortieren',
  stepAddFloor: 'Etage „{name}“ hinzufügen',
  stepRemoveFloor: 'Etage „{name}“ entfernen',
  stepChangeFloors: 'Etagen ändern',
  stepRenameFloor: 'Etage in „{name}“ umbenennen',
  stepLoad: '„{name}“ laden',
  stepHouseShape: 'Hausform ändern',
  stepSeveralFloors: 'mehrere Etagen ändern',
  stepRenameHouse: 'Haus umbenennen',
  stepResizeHouse: 'Hausgröße ändern',
  stepRoof: 'Dach ändern',
  stepGrounds: 'Gartenflächen ändern',
  stepHouse: 'Haus ändern',

  placeInPorch: 'im Eingangsbereich',
  placeInWall: (p) => `in ${wallDat(p)}`,
  placeThroughWall: (p) => `durch ${wallAcc(p)}`,
  placeFromWall: (p) => `${p.distance} von ${wallDat(p)}`,
  placeGarden: 'im Garten',
  placeOutside: 'draußen',
  placeGardenFromWall: (p) => `im Garten, ${p.distance} von ${wallDat(p)}`,
  placeOutsideFromWall: (p) => `draußen, ${p.distance} von ${wallDat(p)}`,
  placeTurned: 'um {degrees}° gedreht',
  groupTurned: (p) =>
    `${plural(Number(p.count), { one: '1 Objekt', other: '{count} Objekte' }, 'de')} um ${p.degrees}° gedreht${
      Number(p.locked) > 0 ? `; ${plural(Number(p.locked), { one: '1 gesperrtes blieb stehen', other: '{count} gesperrte blieben stehen' }, 'de')}` : ''
    }.`,
  lockedOne: '„{item}“ gesperrt.',
  unlockedOne: '„{item}“ entsperrt.',
  lockedMany: '{count} Objekte gesperrt.',
  unlockedMany: '{count} Objekte entsperrt.',
  undone: 'Rückgängig gemacht.',
  redone: 'Wiederholt.',
  undoneStep: 'Rückgängig gemacht: {label}.',
  redoneStep: 'Wiederholt: {label}.',
  selectedOf: '„{item}“ ausgewählt, {index} von {count}.',
  selectedOfLocked: '„{item}“ ausgewählt, {index} von {count}. Gesperrt.',

  roofNone: 'Kein Dach',
  roofFlat: 'Flachdach',
  roofGable: 'Satteldach',
  roofHipped: 'Walmdach',
  dormerRibbon: 'Fensterband',
  dormerCasements: 'Flügelfensterpaar',
  dormerFrench: 'Fenstertür + Seitenlichter',
  dormerJuliet: 'Fenstertür + französischer Balkon',
  toolStructure: 'Öffnungen',
  toolWalls: 'Wände',
  toolSeating: 'Sitzmöbel',
  toolTables: 'Tische',
  toolBedroom: 'Schlafzimmer',
  toolStorage: 'Stauraum',
  toolKitchen: 'Küche',
  toolBathroom: 'Bad',
  toolDecor: 'Deko',
  toolElectronics: 'Technik',
  toolSecurity: 'Sicherheit',
  toolOutdoor: 'Draußen',
  toolPeople: 'Personen',
  toolsFurniture: 'Möbel',
  toolsBuild: 'Bauwerkzeuge',

  cctvDome: 'Weitwinkel-Kuppelkamera',
  cctvBullet: 'Rohrkamera mit großer Reichweite',
  cctvPtz: 'Schwenk-Neige-Zoom-Kuppel',
  cctvIndoor: 'Kompakte Innenkamera',
  cctvBattery: 'Kabellose Kamera mit Strahler',
  cctvExample: 'z. B. {brand} {model}',

  listSeparator: ', ',
  listSemicolon: '; ',
  clauseSeparator: ', ',
  sentenceSeparator: ' ',
  sentenceEnd: '{text}.',
  placeWithCollision: '{where} {collision}',
};
