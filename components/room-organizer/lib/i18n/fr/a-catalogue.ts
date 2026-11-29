import { plural, type MessageParams, type Translation } from '../core';
import type { aCatalogue as en } from '../en/a-catalogue';

const count = (p: MessageParams): number => Number(p.count);

export const aCatalogue: Translation<typeof en> = {
  securityCameras: 'Caméras de surveillance',
  catalogue: 'Catalogue',
  catalogueSelection: 'Sélection du catalogue',
  all: 'Tout',
  previous: 'Précédent',
  next: 'Suivant',
  showCatalogue: 'Afficher le catalogue',
  hideCatalogue: 'Masquer le catalogue',
  overBudget: 'Budget dépassé',
  stripTileHint:
    '{item} — {price}. Cliquez pour le prendre puis cliquez à nouveau pour le poser, faites-le glisser dans la vue, ou appuyez sur Entrée pour le poser et le placer au clavier.',
  panelTileHint:
    '{item} — cliquez pour le prendre puis cliquez à nouveau pour le poser, faites-le glisser dans la vue, ou appuyez sur Entrée pour le poser et le placer au clavier',
  modelCount: (p) => plural(count(p), { one: '{count} modèle', other: '{count} modèles' }, 'fr'),
  cameraTypeHint: 'Caméra {type} — {blurb} ({models})',
  typeCamera: 'Caméra {type}',
  example: ' · p. ex. {model}',
  dropsOnWall: 'Se pose sur le mur le plus proche · choisissez le modèle exact dans son panneau',
  cctvDome: 'Dôme',
  cctvBullet: 'Tube',
  cctvPTZ: 'PTZ',
  cctvIndoor: 'Intérieur',
  cctvBattery: 'Batterie',
  itemCount: (p) => plural(count(p), { one: '{count} objet', other: '{count} objets' }, 'fr'),
  searchFurniture: 'Rechercher un meuble',
  searchPlaceholder: '🔍 Rechercher un meuble…',
  noMatch: 'Aucun objet ne correspond à ce filtre.',
  tryBroader: 'Essayez une catégorie plus large ou effacez la recherche.',
  panelHint: 'Cliquez pour prendre, puis cliquez pour poser · glissez dans la vue · Entrée pour poser au clavier',
  dragToLay: 'Faites glisser hors de la maison pour poser « {surface} »',
  dragToLayEsc: 'Faites glisser hors de la maison pour poser « {surface} » · Échap pour arrêter',
  stopLaying: 'Arrêter de poser des surfaces de jardin',
  done: 'Terminé',
  gardenSurfaces: '🌿 Surfaces de jardin',
  layGround: 'Poser une surface de jardin',
  dragRectangle: 'Tracez un rectangle sur le plan 2D, hors de la maison.',
  groundsFull: 'Un terrain accepte au plus {max} surfaces de jardin.',
  groundsIntro: 'Posez un patio, une allée de gravier, une terrasse en bois ou une pelouse sur le terrain autour de la maison.',
  groundsOnLot: 'Surfaces de jardin sur le terrain',
  groundKind: '{label} : type',
  groundNotShown: ' · non affiché : {reason}',
  removeGround: 'Retirer « {label} »',
};
