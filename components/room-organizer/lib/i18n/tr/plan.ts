import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Bu odaya ad verin',
  densityLegend: '{unit} yoğunluğu',
  openBelow: 'altı açık',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Ölçekli değil — 1:{denominator} ölçekte {paper} boyutunu aşıyor, sığacak kadar küçültüldü',
  orientationPortrait: 'dikey',
  orientationLandscape: 'yatay',
  popupBlockedPlan: 'Açılır pencereler engelli — planı yazdırmak için bu siteye açılır pencere izni verin.',
  popupBlockedBlueprint: 'Açılır pencereler engelli — mavi baskıyı yazdırmak için bu siteye açılır pencere izni verin.',
  printFailedPlan: 'Plan yazdırılamadı. Birkaç sekmeyi kapatıp yeniden deneyin.',
  printFailedBlueprint: 'Mavi baskı yazdırılamadı. Birkaç sekmeyi kapatıp yeniden deneyin.',
  printLoadFailedPlan: 'Planı yazdırmak için gerekenler yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.',
  printLoadFailedBlueprint: 'Mavi baskıyı yazdırmak için gerekenler yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.',
};
