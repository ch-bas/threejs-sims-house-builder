import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'Kenyamanan',
  help: 'Suasana tiap ruangan: lampu bercahaya hangat, tanaman, perabot empuk, cahaya siang, dan warna yang serasi menambah; kesemrawutan dan warna yang bertabrakan mengurangi.',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel} ({hearts})',
  heartsOf: '{count} dari {total} hati',
  feelBare: 'Kosong',
  feelHomely: 'Seperti rumah',
  feelCosy: 'Nyaman',
  line: '{badge}: {reasons}',
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { other: '{count} lampu bercahaya hangat' }, 'id'),
  fire: 'api atau lilin',
  plants: (p: MessageParams) => plural(Number(p.count), { other: '{count} tanaman' }, 'id'),
  soft: 'tempat empuk untuk duduk atau tidur',
  rug: 'karpet',
  curtains: 'gorden',
  window: 'cahaya siang dari jendela',
  harmony: 'warna yang serasi',
  clash: 'warna yang bertabrakan',
  clutter: (p: MessageParams) => plural(Number(p.count), { other: 'terlalu penuh: {count} barang' }, 'id'),
  nothingYet: 'belum ada yang menambah',
};
