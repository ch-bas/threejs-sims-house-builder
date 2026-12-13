import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: 'Persona',
  bodyGroup: 'Quién es esta persona',
  female: 'Mujer, blusa rosa',
  male: 'Hombre, polo de rayas',
  female2: 'Mujer, top marrón',
  male2: 'Hombre, sudadera gris',
  female3: 'Mujer, traje negro',
  male3: 'Hombre, chaqueta de tweed',
  female4: 'Mujer, chaqueta granate',
  male4: 'Hombre, camiseta negra',
  pose: 'Postura',
  poseGroup: 'Cómo está esta persona',
  poseStanding: 'De pie',
  poseLooking: 'Mirando alrededor',
  poseTalking: 'Hablando',
  poseListening: 'Escuchando',
  posePhone: 'Con el móvil',
  poseWaving: 'Saludando',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'Cómo está sentada esta persona',
  poseSitting: 'Sentado',
  poseTexting: 'Escribiendo',
};
