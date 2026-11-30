import type { Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

export const careerMode: Translation<typeof en> = {
  modeQuestion: 'Nasıl başlamak istersiniz?',
  playGame: 'Oyunu oynayın',
  playGameBlurb: 'Müşteriler, taşınma günü, kazançlar ve kilit açmalar',
  buildHome: 'Sadece bir ev yapın',
  buildHomeBlurb: 'Serbest yapım: tüm araçlar ve eşyalar açık',
  back: 'Geri',
  menuButton: 'Ev menüsü: dil ve mod',
  menuTitle: 'Ev menüsü',
  modeHeading: 'Mod',
  modeGame: 'Oyun',
  modeGameHint: 'Müşteriler ve taşınma günü; planlama araçları geri çekilir',
  modeHome: 'Ev yapımı',
  modeHomeHint: 'Tüm araçlarla serbest yapım',
  modeTourNote: 'Modu kendi evinizde değiştirebilirsiniz.',
  allTools: 'Tüm araçları gösterin',
  allToolsHint: 'Plan dışa aktarımları, ölçüler, kameralar, Wi-Fi ve kat planı izleme oyunda da',
  switchedToGame: 'Oyun modu. Eviniz, geri döndüğünüzde sizi bekliyor.',
  switchedToHome: 'Ev yapımı. Oyununuz, geri döndüğünüzde sizi bekliyor.',
  switchNoRoom: 'Bu tarayıcıda bu evi bir kenara koyacak yer yok, bu yüzden mod değişmedi. Yönet → Depolama altında biraz yer açın.',
  switchWhileOpening: 'Eviniz hâlâ açılıyor. Birazdan yeniden deneyin.',
  otherHouseKeptAside: 'Diğer modun evi okunamadı, bu yüzden kurtarılmış kopya olarak saklandı.',
};
