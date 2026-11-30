import { type MessageParams, type Translation, plural } from '../core';
import type { editor as en } from '../en/editor';

/** « Canapé » or « 3 objets »: the target of an undo label. */
const what = (p: MessageParams): string =>
  p.item !== undefined ? `« ${p.item} »` : plural(Number(p.count), { one: '{count} objet', other: '{count} objets' });
/** The storey, when the house has several. */
const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');
const SIDES: Readonly<Record<string, string>> = { north: 'nord', east: 'est', south: 'sud', west: 'ouest' };
/** "mur est", "mur est de l’angle découpé" (a wall of the cut corner). */
const wallName = (p: MessageParams): string =>
  `mur ${SIDES[String(p.side)] ?? String(p.side)}${p.inner ? ' de l’angle découpé' : ''}`;

export const editor: Translation<typeof en> = {
  // lib/editor-notices.ts
  lockedNoteTouch: 'Verrouillé en place. Touchez Déverrouiller pour le déplacer ou le tourner.',
  lockedNotePointer: 'Verrouillé en place. Appuyez sur U ou sur Déverrouiller pour le déplacer ou le tourner.',
  lockedOneTouch: 'L’objet « {item} » est verrouillé. Touchez Déverrouiller pour le déplacer ou le tourner.',
  lockedOnePointer: 'L’objet « {item} » est verrouillé. Appuyez sur U ou sur Déverrouiller pour le déplacer ou le tourner.',
  lockedManyTouch: 'Ces {count} objets sont verrouillés. Touchez Déverrouiller pour les déplacer ou les tourner.',
  lockedManyPointer: 'Ces {count} objets sont verrouillés. Appuyez sur U ou sur Déverrouiller pour les déplacer ou les tourner.',
  removedOne: 'Objet retiré : « {item} »',
  removedMany: '{count} objets retirés',
  removedOneFrom: 'Objet retiré de « {floor} » : « {item} »',
  removedManyFrom: '{count} objets retirés de « {floor} »',
  removedUnnamed: 'objet',
  wallGoneWithOne: 'Mur démoli avec « {item} »',
  wallGoneWithMany: 'Mur démoli avec les {count} objets qu’il portait',
  wallsGoneWithOne: 'Cloisons supprimées avec « {item} »',
  wallsGoneWithMany: 'Cloisons supprimées avec les {count} objets qu’elles portaient',
  undoStale: 'La maison a changé depuis. Utilisez Annuler dans la barre d’outils (Ctrl+Z) pour revenir en arrière.',
  undoButton: 'Annuler',

  // lib/history-label.ts: the phrase after "Annuler : "
  stepMove: (p) => `déplacer ${what(p)}${on(p)}`,
  stepTurn: (p) => `tourner ${what(p)}${on(p)}`,
  stepResize: (p) => `redimensionner ${what(p)}${on(p)}`,
  stepRecolour: (p) => `changer la couleur de ${what(p)}${on(p)}`,
  stepLock: (p) => `verrouiller ${what(p)}${on(p)}`,
  stepUnlock: (p) => `déverrouiller ${what(p)}${on(p)}`,
  stepGroup: (p) => `grouper ${what(p)}${on(p)}`,
  stepUngroup: (p) => `dégrouper ${what(p)}${on(p)}`,
  stepEdit: (p) => `modifier ${what(p)}${on(p)}`,
  stepAdd: (p) => `ajouter ${what(p)}${on(p)}`,
  stepRemove: (p) => `retirer ${what(p)}${on(p)}`,
  stepWalls: (p) => `modifier les murs${on(p)}`,
  stepWallShown: (p) => `afficher ou masquer un mur${on(p)}`,
  stepZones: (p) => `modifier les zones${on(p)}`,
  stepDimension: (p) => `épingler ou détacher une cote${on(p)}`,
  stepStoreyHeight: (p) => `modifier la hauteur d’étage${on(p)}`,
  stepFinish: (p) => `modifier le revêtement${on(p)}`,
  stepFloorEdit: (p) => `modifier l’étage${on(p)}`,
  stepReorderFloors: 'réordonner les étages',
  stepAddFloor: 'ajouter l’étage « {name} »',
  stepRemoveFloor: 'supprimer l’étage « {name} »',
  stepChangeFloors: 'modifier les étages',
  stepRenameFloor: 'renommer l’étage « {name} »',
  stepLoad: 'charger « {name} »',
  stepHouseShape: 'modifier la forme de la maison',
  stepSeveralFloors: 'modifier plusieurs étages',
  stepRenameHouse: 'renommer la maison',
  stepResizeHouse: 'redimensionner la maison',
  stepRoof: 'modifier le toit',
  stepGrounds: 'modifier les surfaces de jardin',
  stepHouse: 'modifier la maison',

  // lib/announce.ts
  placeInPorch: 'dans le porche',
  placeInWall: (p) => `dans le ${wallName(p)}`,
  placeThroughWall: (p) => `à travers le ${wallName(p)}`,
  placeFromWall: (p) => `à ${p.distance} du ${wallName(p)}`,
  placeGarden: 'dans le jardin',
  placeOutside: 'à l’extérieur',
  placeGardenFromWall: (p) => `dans le jardin, à ${p.distance} du ${wallName(p)}`,
  placeOutsideFromWall: (p) => `à l’extérieur, à ${p.distance} du ${wallName(p)}`,
  placeTurned: 'tourné de {degrees}°',
  groupTurned: (p) => {
    const turned = plural(Number(p.count), { one: '{count} objet tourné', other: '{count} objets tournés' });
    const locked = Number(p.locked);
    const stayed =
      locked > 0
        ? ` ; ${plural(locked, { one: '{count} objet verrouillé est resté en place', other: '{count} objets verrouillés sont restés en place' })}`
        : '';
    return `${turned} de ${p.degrees}°${stayed}.`;
  },
  lockedOne: 'Objet « {item} » verrouillé.',
  unlockedOne: 'Objet « {item} » déverrouillé.',
  lockedMany: '{count} objets verrouillés.',
  unlockedMany: '{count} objets déverrouillés.',
  undone: 'Annulé.',
  redone: 'Rétabli.',
  undoneStep: 'Annulé : {label}.',
  redoneStep: 'Rétabli : {label}.',
  // lib/item-cycle.ts
  selectedOf: 'Objet « {item} » sélectionné, {index} sur {count}.',
  selectedOfLocked: 'Objet « {item} » sélectionné, {index} sur {count}. Verrouillé.',

  // three/roof.ts and lib/dormers.ts
  roofNone: 'Aucun toit',
  roofFlat: 'Plat',
  roofGable: 'Deux pans',
  roofHipped: 'Quatre pans',
  dormerRibbon: 'Fenêtre en bandeau',
  dormerCasements: 'Paire de fenêtres à battants',
  dormerFrench: 'Portes-fenêtres + jours latéraux',
  dormerJuliet: 'Portes-fenêtres + balcon à la française',
  // lib/modes.ts
  toolStructure: 'Ouvertures',
  toolWalls: 'Murs',
  toolSeating: 'Assises',
  toolTables: 'Tables',
  toolBedroom: 'Chambre',
  toolStorage: 'Rangement',
  toolKitchen: 'Cuisine',
  toolBathroom: 'Salle de bain',
  toolDecor: 'Déco',
  toolElectronics: 'Électronique',
  toolSecurity: 'Sécurité',
  toolOutdoor: 'Extérieur',
  toolPeople: 'Personnes',
  toolsFurniture: 'Meubles',
  toolsBuild: 'Outils de construction',

  // lib/cctv-models.ts
  cctvDome: 'Dôme grand angle',
  cctvBullet: 'Caméra tube longue portée',
  cctvPtz: 'Dôme orientable et zoomable',
  cctvIndoor: 'Caméra intérieure compacte',
  cctvBattery: 'Caméra sans fil à projecteur',
  cctvExample: 'p. ex. {brand} {model}',

  // lib/message-lists.ts and lib/announce.ts: joints and ends
  listSeparator: ', ',
  listSemicolon: ' ; ',
  clauseSeparator: ', ',
  sentenceSeparator: ' ',
  sentenceEnd: '{text}.',
  placeWithCollision: '{where} {collision}',
};
