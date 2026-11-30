import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Beri nama ruangan ini',
  densityLegend: 'Kepadatan {unit}',
  openBelow: 'terbuka ke bawah',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Tidak sesuai skala — melebihi {paper} pada 1:{denominator}, diperkecil agar muat',
  orientationPortrait: 'potret',
  orientationLandscape: 'lanskap',
  popupBlockedPlan: 'Pop-up diblokir — izinkan pop-up untuk situs ini agar dapat mencetak denah.',
  popupBlockedBlueprint: 'Pop-up diblokir — izinkan pop-up untuk situs ini agar dapat mencetak cetak biru.',
  printFailedPlan: 'Tidak dapat mencetak denah. Tutup beberapa tab, lalu coba lagi.',
  printFailedBlueprint: 'Tidak dapat mencetak cetak biru. Tutup beberapa tab, lalu coba lagi.',
  printLoadFailedPlan: 'Tidak dapat memuat yang diperlukan untuk mencetak denah. Periksa koneksi Anda, lalu coba lagi.',
  printLoadFailedBlueprint:
    'Tidak dapat memuat yang diperlukan untuk mencetak cetak biru. Periksa koneksi Anda, lalu coba lagi.',
};
