import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: 'QR kodu',
  buttonHint: 'Bu evin bağlantısını bir telefonda açmak için QR kodu olarak gösterin',
  arButton: 'Telefonda AR',
  arButtonHint: 'Bu bilgisayar AR gösteremez: Evi telefonunuzda AR’ye hazır açmak için bir kod tarayın',
  shareTitle: 'QR koduyla paylaşın',
  arTitle: 'Telefonunuzda AR ile görüntüleyin',
  shareHint: 'Bu evi açmak için kodu bir telefon kamerasıyla tarayın.',
  arHint: 'Kodu telefonunuzun kamerasıyla tarayın. Ev orada açılır ve “AR ile görüntüle” başlamaya hazırdır.',
  preparing: 'Kod oluşturuluyor…',
  codeLabel: 'Bu evin bağlantısının QR kodu',
  linkLabel: 'Bu evin bağlantısı',
  copyLink: 'Bağlantıyı kopyala',
  linkCopied: 'Bağlantı kopyalandı',
  planLeftOut: 'Kat planı görseli bağlantıda yok.',
  tooLong: 'Bu evin bağlantısı {length} karakter uzunluğunda; bir QR kodu için çok uzun (en fazla {max}). Bunun yerine bağlantıyı veya ev dosyasını paylaşın.',
  tooLargeForLink: 'Bu ev bir bağlantı için çok büyük, bu yüzden QR kodu da olamaz. Bunun yerine ev dosyasını paylaşın.',
  failed: 'Kod oluşturulamadı.',
  notLoaded: 'QR kodu oluşturucu yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.',
  noArHere: 'Bu tarayıcı AR başlatamaz. Bağlantıyı bir iPhone’da, iPad’de veya AR destekli bir Android telefonda açın.',
};
