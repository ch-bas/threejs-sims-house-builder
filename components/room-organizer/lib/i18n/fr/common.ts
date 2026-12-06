import type { Translation } from '../core';
import type { common as en } from '../en/common';

export const common: Translation<typeof en> = {
  language: 'Langue',
  close: 'Fermer',
  cancel: 'Annuler',
  ok: 'OK',
  labelled: '{label} :',
  labelledValue: '{label} : {value}',
  documentTitle: 'Constructeur de maison Three.js',
};
