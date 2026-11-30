import type { Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

export const careerMode: Translation<typeof en> = {
  modeQuestion: 'Comment voulez-vous commencer ?',
  playGame: 'Jouer au jeu',
  playGameBlurb: 'Clients, jour d’emménagement, gains et déblocages',
  buildHome: 'Construire une maison, simplement',
  buildHomeBlurb: 'Le mode libre, avec tous les outils et objets ouverts',
  back: 'Retour',
  menuButton: 'Menu de la maison : langue et mode',
  menuTitle: 'Menu de la maison',
  modeHeading: 'Mode',
  modeGame: 'Jeu',
  modeGameHint: 'Clients et jour d’emménagement ; les outils de plan s’effacent',
  modeHome: 'Construction libre',
  modeHomeHint: 'Le mode libre avec tous les outils',
  modeTourNote: 'Le mode se change dans votre propre maison.',
  allTools: 'Afficher tous les outils',
  allToolsHint: 'Exports de plan, cotes, caméras, Wi-Fi et calque de plan aussi dans le jeu',
  switchedToGame: 'Mode jeu. Votre maison vous attend pour votre retour.',
  switchedToHome: 'Construction libre. Votre partie vous attend pour votre retour.',
  switchNoRoom: 'Ce navigateur n’a pas la place de mettre cette maison de côté, le mode reste donc inchangé. Libérez de l’espace dans Gérer → Stockage.',
  switchWhileOpening: 'Votre maison s’ouvre encore. Réessayez dans un instant.',
  otherHouseKeptAside: 'La maison de l’autre mode était illisible ; elle a été gardée comme copie récupérée.',
};
