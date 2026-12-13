import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: 'Kişi',
  bodyGroup: 'Bu kişi kim',
  female: 'Kadın, pembe bluz',
  male: 'Erkek, çizgili polo',
  female2: 'Kadın, kahverengi bluz',
  male2: 'Erkek, gri kapüşonlu',
  female3: 'Kadın, siyah takım',
  male3: 'Erkek, tüvit ceket',
  female4: 'Kadın, bordo ceket',
  male4: 'Erkek, siyah tişört',
  pose: 'Duruş',
  poseGroup: 'Bu kişinin duruşu',
  poseStanding: 'Ayakta',
  poseLooking: 'Etrafa bakıyor',
  poseTalking: 'Konuşuyor',
  poseListening: 'Dinliyor',
  posePhone: 'Telefonda',
  poseWaving: 'El sallıyor',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'Bu kişinin oturuşu',
  poseSitting: 'Oturuyor',
  poseTexting: 'Mesaj yazıyor',
};
