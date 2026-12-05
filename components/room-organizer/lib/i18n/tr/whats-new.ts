import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: 'Yenilikler',
  version: 'Sürüm {version}',
  dismiss: 'Yenilikleri kapat',
  bringBack: 'Görünüm seçenekleri → Yardım bunu yeniden açar.',
  showMe: 'Bana göster',
};
