import type { Translation } from '../core';
import type { common as en } from '../en/common';

export const common: Translation<typeof en> = {
  language: 'Idioma',
  close: 'Cerrar',
  cancel: 'Cancelar',
  ok: 'Aceptar',
  labelled: '{label}:',
  labelledValue: '{label}: {value}',
  documentTitle: 'Constructor de casas Three.js',
};
