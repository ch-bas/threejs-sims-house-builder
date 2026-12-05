import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: 'Novidades',
  version: 'Versão {version}',
  dismiss: 'Dispensar novidades',
  bringBack: 'Opções de visualização → Ajuda traz isto de volta.',
  showMe: 'Mostrar',
};
