import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: 'Teslimatı kontrol edin',
  checkHint: 'Ön kapıdan içeri giden yolu izler ve geçemeyebileceği kapı, geçit ya da merdiveni bulur',
  fits: 'Muhtemelen sığar: Ön kapıdan giden yol açık görünüyor.',
  fitsTight: ({ count }: MessageParams) =>
    plural(
      Number(count),
      {
        one: 'Muhtemelen sığar, ancak yolda bir nokta dar: Teslimat gününden önce ölçün.',
        other: 'Muhtemelen sığar, ancak yolda {count} nokta dar: Teslimat gününden önce ölçün.',
      },
      'tr'
    ),
  doorWidth: 'Bu kapıyı kontrol edin: Yaklaşık {have} açıklık var, “{item}” için en az {need} gerekiyor.',
  doorHeight: 'Bu kapıyı kontrol edin: Yaklaşık {have} yükseklik var, “{item}” için en az {need} gerekiyor.',
  doorTurn: 'Bu kapıyı kontrol edin: Önünde döndürmek için yalnızca yaklaşık {have} yer var (“{item}”).',
  passage: 'Bu geçidi kontrol edin: Yaklaşık {have} genişlikte, “{item}” için en az {need} gerekiyor.',
  stairWidth: 'Merdiveni kontrol edin: Korkuluğun içinde yaklaşık {have} genişlikte, “{item}” için en az {need} gerekiyor.',
  stairHeadroom: 'Merdivenin üstündeki boşluğu kontrol edin: Yaklaşık {have}, “{item}” için en az {need} gerekiyor.',
  stairTurn: 'Merdivenin dönüşünü kontrol edin: “{item}” için muhtemelen çok dar.',
  noStairs: '“{floor}” katına ulaşan merdiven yok, bu yüzden “{item}” oraya taşınamaz.',
  noWay: 'Ön kapıdan “{item}” konumuna giden yol yok: Bir duvar yolu kapatıyor.',
  noDoor: 'Bu evin dış kapısı yok: “{item}” içeri alınamaz.',
  markedOn: 'Dar nokta, “{floor}” katının planında kırmızıyla işaretlendi.',
  caveat: 'Yalnızca bir rehberdir: Satın almadan önce eşyayı ve yoldaki her kapıyı ölçün.',
  showOn: '“{floor}” katında göster',
  loadFailed: 'Teslimat kontrolü yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.',
};
