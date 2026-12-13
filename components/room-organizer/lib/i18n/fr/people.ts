import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: 'Personne',
  bodyGroup: 'Qui est cette personne',
  female: 'Femme, chemisier rose',
  male: 'Homme, polo rayé',
  female2: 'Femme, haut marron',
  male2: 'Homme, sweat gris à capuche',
  female3: 'Femme, tailleur noir',
  male3: 'Homme, veste en tweed',
  female4: 'Femme, veste bordeaux',
  male4: 'Homme, t-shirt noir',
  pose: 'Pose',
  poseGroup: 'La pose de cette personne',
  poseStanding: 'Debout',
  poseLooking: 'Regarde autour',
  poseTalking: 'Parle',
  poseListening: 'Écoute',
  posePhone: 'Au téléphone',
  poseWaving: 'Fait signe',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'Comment cette personne est assise',
  poseSitting: 'Assis',
  poseTexting: 'Écrit un message',
};
