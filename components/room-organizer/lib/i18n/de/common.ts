import type { Translation } from '../core';
import type { common as en } from '../en/common';

export const common: Translation<typeof en> = {
  language: 'Sprache',
  close: 'Schließen',
  cancel: 'Abbrechen',
  ok: 'OK',
  labelled: '{label}:',
  labelledValue: '{label}: {value}',
  documentTitle: 'Three.js Hausplaner',
};
