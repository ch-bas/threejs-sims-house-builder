import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: 'Yang baru',
  version: 'Versi {version}',
  dismiss: 'Tutup info yang baru',
  bringBack: 'Opsi tampilan → Bantuan menampilkannya kembali.',
  showMe: 'Tunjukkan',
};
