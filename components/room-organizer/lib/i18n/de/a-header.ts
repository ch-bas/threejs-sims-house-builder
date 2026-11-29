import type { MessageParams, Translation } from '../core';
import type { aHeader as en } from '../en/a-header';

const count = (p: MessageParams): number => Number(p.count);
const items = (n: number): string => (n === 1 ? '1 Objekt' : `${n} Objekte`);

export const aHeader: Translation<typeof en> = {
  floor: 'Etage',
  floors: 'Etagen',
  itemCount: (p) => items(count(p)),
  floorHint: (p) => `${p.name} · ${items(count(p))}`,
  addAFloor: 'Eine Etage hinzufügen',
  maxFloors: 'Höchstens {max} Etagen',
  addFloor: 'Etage hinzufügen',
  all: 'Alle',
  showAllPill: 'Alle Etagen gleichzeitig zeigen (untere Etagen erscheinen durchscheinend)',
  showAllPill2D: 'Alle Etagen gleichzeitig zeigen (untere Etagen erscheinen durchscheinend) — wechsle zurück zur 3D-Ansicht',
  allFloors: 'Alle Etagen',
  showAllSwitcher: 'Alle Etagen gleichzeitig zeigen (andere Etagen erscheinen durchscheinend, mit allen Wänden oben massiv)',
  showAllSwitcher2D:
    'Alle Etagen gleichzeitig zeigen (andere Etagen erscheinen durchscheinend, mit allen Wänden oben massiv) — wechsle zurück zur 3D-Ansicht',
  duplicateFloor: 'Aktive Etage duplizieren',
  clone: 'Klonen',
  addEmptyFloor: 'Neue leere Etage hinzufügen',
  floorName: 'Etagenname',
  renameFloor: '„{name}“ umbenennen',
  rename: 'Umbenennen',
  removeFloorQuestion: (p) => `„${p.name}“ mit ${count(p) === 1 ? '1 Objekt' : `${count(p)} Objekten`} entfernen?`,
  undoBringsFloorBack: 'Mit Rückgängig holst du die Etage zurück.{note}',
  removeFloor: 'Etage entfernen',
  removeNamed: '„{name}“ entfernen',
  moveNamedUp: '„{name}“ nach oben verschieben',
  moveUp: 'Nach oben',
  moveNamedDown: '„{name}“ nach unten verschieben',
  moveDown: 'Nach unten',
  floorsFooterTouch:
    'Tippe auf ✎, um eine Etage umzubenennen. Jede Etage setzt ihre Geschosshöhe auf die darunter — {height} bis zur Traufe.',
  floorsFooter:
    'Doppelklicke auf einen Namen, um ihn umzubenennen. Jede Etage setzt ihre Geschosshöhe auf die darunter — {height} bis zur Traufe.',
  items: 'Objekte',
  room: 'Raum',
  cost: 'Kosten',
  shareLink: 'Link zu diesem Haus teilen',
  shareLinkHint: 'Link zu diesem Haus teilen: Er öffnet sich als Rundgang',
  changedElsewhere: 'In einem anderen Tab geändert',
  loadOtherHint: 'Version aus dem anderen Tab laden (Strg+Z macht es rückgängig)',
  load: 'Laden',
  keepThisHint: 'Version dieses Tabs behalten',
  dismiss: 'Schließen',
  quotaLabel: 'Speicher voll — Änderungen nicht gespeichert',
  quotaDetail:
    'Der Browserspeicher ist voll. Entferne das Grundrissbild, lösche gespeicherte Layouts oder wiederhergestellte Kopien unter Verwalten → Gespeicherte Layouts → Verlauf — oder sichere deine Arbeit mit Verwalten → Export / Teilen → JSON.',
  blockedLabel: 'Speichern ist in diesem Browser blockiert — exportiere ein JSON, um deine Arbeit zu behalten',
  blockedDetail:
    'Dieser Browser blockiert den Website-Speicher (privater Modus, blockierte Cookies oder eine Datenschutzeinstellung), deshalb kann hier nichts gespeichert werden. Verwalten → Export / Teilen → JSON lädt dein Haus herunter.',
  unknownLabel: 'Speichern fehlgeschlagen — exportiere ein JSON, um deine Arbeit zu behalten',
  unknownDetail: 'Der Browser hat das Speichern des Hauses abgelehnt. Verwalten → Export / Teilen → JSON sichert deine Arbeit.',
  newerLabel: 'Nicht gespeichert — eine neuere Version hat dieses Haus gespeichert',
  newerDetail:
    'Eine neuere Version des Editors hat dieses Haus zuletzt gespeichert. Wenn du hier speicherst, können Details verloren gehen, die nur diese Version kennt, deshalb wartet diese hier auf dich: „Trotzdem hier speichern“ speichert weiter in dieser Version, und Verwalten → Export / Teilen → JSON sichert so oder so, was du siehst.',
  autoSaveOn: 'Autospeichern an',
  saving: 'Speichert…',
  savedAgo: '{age} gespeichert',
  hide: 'Ausblenden',
  whatToDo: 'Was tun?',
  saveHereAnyway: 'Trotzdem hier speichern',
  floorGround: 'Erdgeschoss',
  floorUpper: '{level}. Obergeschoss',
  houseDefault: 'Mein Zuhause',
  houseUntitled: 'Unbenannt',
};
