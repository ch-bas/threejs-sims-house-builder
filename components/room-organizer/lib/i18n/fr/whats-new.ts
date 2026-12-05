import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: 'Nouveautés',
  version: 'Version {version}',
  dismiss: 'Fermer les nouveautés',
  bringBack: 'Options d’affichage → Aide → Nouv. les affiche à nouveau.',
  showMe: 'Me montrer',
};
