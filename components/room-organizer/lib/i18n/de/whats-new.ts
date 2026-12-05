import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: 'Was ist neu',
  version: 'Version {version}',
  dismiss: '„Was ist neu“ schließen',
  bringBack: 'Ansichtsoptionen → Hilfe holt das wieder.',
  showMe: 'Zeig es mir',
};
