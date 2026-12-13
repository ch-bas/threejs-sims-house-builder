import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: 'Person',
  bodyGroup: 'Wer diese Person ist',
  female: 'Frau, rosa Bluse',
  male: 'Mann, gestreiftes Polohemd',
  female2: 'Frau, braunes Oberteil',
  male2: 'Mann, graue Kapuzenjacke',
  female3: 'Frau, schwarzer Anzug',
  male3: 'Mann, Tweedjackett',
  female4: 'Frau, weinrote Jacke',
  male4: 'Mann, schwarzes T-Shirt',
  pose: 'Haltung',
  poseGroup: 'Wie diese Person dasteht',
  poseStanding: 'Stehend',
  poseLooking: 'Schaut sich um',
  poseTalking: 'Spricht',
  poseListening: 'Hört zu',
  posePhone: 'Am Handy',
  poseWaving: 'Winkt',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'Wie diese Person sitzt',
  poseSitting: 'Sitzend',
  poseTexting: 'Tippt am Handy',
};
