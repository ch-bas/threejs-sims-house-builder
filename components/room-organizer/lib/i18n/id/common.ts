import type { Translation } from '../core';
import type { common as en } from '../en/common';

export const common: Translation<typeof en> = {
  language: 'Bahasa',
  close: 'Tutup',
  cancel: 'Batal',
  ok: 'OK',
  labelled: '{label}:',
  labelledValue: '{label}: {value}',
  documentTitle: 'Pembuat Rumah Three.js',
};
