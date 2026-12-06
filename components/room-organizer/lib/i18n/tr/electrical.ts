import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: 'Elektrik planı',
  viewHint: 'Plan üzerinde prizler, anahtarlar ve aydınlatma noktaları, açıklamalı',
  legendTitle: 'Elektrik',
  legendSocket: 'Priz',
  legendDoubleSocket: 'İkili priz',
  legendSwitch: 'Işık anahtarı',
  legendLight: 'Aydınlatma noktası',
  legendLink: 'Anahtardan lambaya',
  linksTitle: 'Bu lambaları kontrol eder',
  linksNone: 'Bu katta henüz lamba yok.',
  linksHint: 'Keşfet modunda bu anahtar işaretli lambaları açar ve kapatır.',
  lampNumbered: '{name} {number}',
  switchOffLights: 'Işıkları kapatın',
  switchOnLights: 'Işıkları açın',
};
