import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: 'Pessoa',
  bodyGroup: 'Quem é esta pessoa',
  female: 'Mulher, blusa rosa',
  male: 'Homem, polo listrada',
  female2: 'Mulher, blusa marrom',
  male2: 'Homem, moletom cinza',
  female3: 'Mulher, terninho preto',
  male3: 'Homem, paletó de tweed',
  female4: 'Mulher, casaco vinho',
  male4: 'Homem, camiseta preta',
  pose: 'Pose',
  poseGroup: 'Como esta pessoa está',
  poseStanding: 'Em pé',
  poseLooking: 'Olhando em volta',
  poseTalking: 'Falando',
  poseListening: 'Ouvindo',
  posePhone: 'No celular',
  poseWaving: 'Acenando',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'Como esta pessoa está sentada',
  poseSitting: 'Sentado',
  poseTexting: 'Digitando',
};
