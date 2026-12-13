import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: 'Orang',
  bodyGroup: 'Siapa orang ini',
  female: 'Perempuan, blus merah muda',
  male: 'Laki-laki, polo bergaris',
  female2: 'Perempuan, atasan cokelat',
  male2: 'Laki-laki, hoodie abu-abu',
  female3: 'Perempuan, setelan hitam',
  male3: 'Laki-laki, jas tweed',
  female4: 'Perempuan, jaket merah marun',
  male4: 'Laki-laki, kaus hitam',
  pose: 'Pose',
  poseGroup: 'Cara orang ini berdiri',
  poseStanding: 'Berdiri',
  poseLooking: 'Melihat sekeliling',
  poseTalking: 'Berbicara',
  poseListening: 'Mendengarkan',
  posePhone: 'Main ponsel',
  poseWaving: 'Melambai',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'Cara orang ini duduk',
  poseSitting: 'Duduk',
  poseTexting: 'Mengetik pesan',
};
