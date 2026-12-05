import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: 'Novedades',
  version: 'Versión {version}',
  dismiss: 'Cerrar las novedades',
  bringBack: 'Opciones de vista → Ayuda vuelve a mostrar esto.',
  showMe: 'Muéstrame',
};
