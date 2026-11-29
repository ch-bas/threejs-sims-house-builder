import { type MessageParams, type Translation, fill } from '../core';
import type { tail as en } from '../en/tail';

/** French counts 0 and 1 as singular. */
const counted = (p: MessageParams, one: string, other: string): string =>
  fill(new Intl.PluralRules('fr').select(Number(p.count)) === 'one' ? one : other, p);

export const tail: Translation<typeof en> = {
  wallsTitle: '🎨 Murs et sol',
  floorPatternLabel: 'Motif du sol',
  floorPatternAria: 'Motif du sol',
  wallPatternLabel: 'Motif des murs',
  wallPatternAria: 'Motif des murs',
  wallNorth: 'Mur nord',
  wallSouth: 'Mur sud',
  wallEast: 'Mur est',
  wallWest: 'Mur ouest',
  floorSolid: 'Uni',
  floorWood: 'Parquet',
  floorTile: 'Carrelage',
  floorCarpet: 'Moquette',
  floorConcrete: 'Béton',
  wallSolid: 'Uni',
  wallBrick: 'Brique',
  wallWallpaper: 'Papier peint',
  wallPanel: 'Lambris',
  wallPlaster: 'Enduit',
  wallSiding: 'Bardage',
  wallTile: 'Carrelage',

  welcomeTitle: 'Bienvenue dans le jeu',
  welcomeTagline: 'Un constructeur de maisons 3D pour le web moderne',
  welcomeIntro:
    'Construisez murs et portes en CONCEVOIR, remplissez les pièces en MEUBLER, puis promenez-vous en EXPLORER. Comment voulez-vous commencer ?',
  startEmpty: 'Partir de zéro',
  surpriseTemplate: 'Surprenez-moi avec un modèle',
  pickTemplate: 'Ou choisissez un modèle',

  zoneDrawTouch: 'Faites glisser pour ajouter, touchez pour ajuster',
  zoneDrawHint: 'Faites glisser pour ajouter une zone · cliquez sur une zone pour l’ajuster · Échap pour arrêter',
  stopDrawingZones: 'Arrêter de dessiner des zones',
  done: 'Terminé',
  nameThisZone: 'Nommez cette zone',
  zoneName: 'Nom de la zone',
  save: 'Enregistrer',

  zonesTitle: '🏷️ Zones',
  drawingZones: '✏️ Dessin de zones — cliquez pour arrêter',
  drawZone: '✏️ Dessiner une zone',
  drawingHint: 'Tracez un rectangle sur le plan 2D, puis nommez-le.',
  nameRoomsHint: 'Nommez les pièces de cet étage pour voir le coût et la surface de chacune.',
  tooManyWalls: 'Les pièces ne sont pas détectées sur un étage de plus de {count} murs.',
  roomsWithoutName: 'Pièces sans nom',
  closedRoom: 'Pièce fermée · {area}',
  nameThisRoom: 'Nommer cette pièce',
  zonesOnFloor: 'Zones de cet étage',
  zoneColour: 'Couleur de « {zone} »',
  renameZone: 'Renommer « {zone} »',
  rename: 'Renommer',
  deleteZone: 'Supprimer « {zone} »',
  zoneStats: (p) => counted(p, '{count} objet · {cost} · {area}', '{count} objets · {cost} · {area}'),
  zoneStatsFollows: (p) =>
    counted(p, '{count} objet · {cost} · {area} · suit ses murs', '{count} objets · {cost} · {area} · suit ses murs'),
  zoneFloorPattern: 'Motif du sol de « {zone} »',
  zoneFloorColour: 'Couleur du sol de « {zone} »',
  storeyFloor: 'Sol de l’étage',
  reset: 'Réinitialiser',
  zoneDefaultName: 'Zone {number}',
};
