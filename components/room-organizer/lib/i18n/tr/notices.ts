import type { MessageParams, Translation } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  // hooks/use-import-export.ts
  screenshotFailed: 'Ekran görüntüsü dışa aktarılamadı — görüntü kodlanamadı.',
  glbFailed: 'GLB dışa aktarımı başarısız oldu.',
  shareFileButton: 'Dosyayı paylaş',
  downloadFileButton: 'Dosyayı indir',
  shareFileName: 'Evi dosya olarak paylaş',
  downloadFileName: 'Evi dosya olarak indir',
  houseFileSent: 'Ev dosyası gönderildi.',
  tooLargeShareFile: 'Bu düzen bir paylaşım bağlantısına sığmayacak kadar büyük. Bunun yerine dosya olarak paylaşın.',
  tooLargeDownloadFile: 'Bu düzen bir paylaşım bağlantısına sığmayacak kadar büyük. Bunun yerine dosya olarak indirip gönderin.',
  linkSent: 'Paylaşım bağlantısı gönderildi.',
  linkSentPlanLeftOut: 'Paylaşım bağlantısı gönderildi. Kısa kalması için kat planı görseli çıkarıldı; dosyada duruyor.',
  linkCopied: 'Paylaşım bağlantısı panoya kopyalandı.',
  linkCopiedPlanLeftOut: 'Paylaşım bağlantısı panoya kopyalandı. Kısa kalması için kat planı görseli çıkarıldı; dosyada duruyor.',
  copyLink: 'Bu paylaşım bağlantısını kopyalayın:',
  shareAction: 'Paylaş',
  shareActionName: 'Bu bağlantıyı paylaşın',
  importFailedBecause: 'İçe aktarma başarısız: {reason}',
  importFailed: 'Düzen içe aktarılamadı. Lütfen dosya biçimini kontrol edin.',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: 'Mevcut evinizi {incoming} ile değiştirmek istiyor musunuz?',
  templateLabel: '“{name}” şablonu',
  sellBackNote: ' Katı bütçe açıkken mobilyalar %{rate} değerle geri satılır.',
  sellBackNoteOff: ' Katı bütçe kapalıyken, kapatıldığında evde olan mobilyalar yine %{rate} değerle geri satılır; fark, yeniden açıldığında sayılmak üzere kaydedilir.',
  replaceTitleNamed: 'Mevcut evinizi “{name}” ile değiştirmek istiyor musunuz?',
  replaceTitleNamedFrom: 'Mevcut evinizi {time} tarihli “{name}” ile değiştirmek istiyor musunuz?',
  replaceTitleRestorePoint: 'Mevcut evinizi {time} tarihli geri yükleme noktasıyla değiştirmek istiyor musunuz?',
  replaceTitleRecovered: 'Mevcut evinizi kurtarılan kopyayla değiştirmek istiyor musunuz?',
  replaceTitleImported: 'Mevcut evinizi içe aktarılan “{name}” ile değiştirmek istiyor musunuz?',
  replaceTitleTemplate: 'Mevcut evinizi “{template}” şablonuyla değiştirmek istiyor musunuz?',
  replaceTitleChallenge: 'Mevcut evinizi “{challenge}” göreviyle değiştirmek istiyor musunuz?',
  replaceBody: 'Geri alarak onu geri getirebilirsiniz; ayrıca Yönet → Kayıtlı düzenler → Geçmiş altında tutulur.{note}',
  replaceBodyOpening: 'Kayıtlı eviniz hâlâ açılıyor. Yönet → Kayıtlı düzenler → Geçmiş altında tutulur.{note}',
  replaceConfirm: 'Değiştir',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'Yerine geçtiği mobilyalar %{rate} değerle geri satıldı: {amount} zarar yazıldı.',
  templateBookedLater: 'Yerine geçtiği mobilyalar %{rate} değerle geri satıldı: {amount}, katı bütçe yeniden açıldığında sayılmak üzere kaydedildi.',
  challengeFundsNote: ' Görev, katı bütçe açık olarak kendi bütçesini ({funds}) getirir; bu evin bütçesi de evle birlikte geri gelir.',

  // hooks/use-house-loading.ts
  sharedHouseName: 'paylaşılan ev',
  keptTourCopy: '“{name}” için bir kopya tutuldu: artık buraya kaydediliyor.',
  keptTourCopyAside:
    '“{name}” için bir kopya tutuldu: artık buraya kaydediliyor. Önceki eviniz Yönet → Kayıtlı düzenler → Geçmiş altında kurtarılan kopya olarak duruyor.',

  // hooks/use-layout-persistence.ts
  openingHouseKept: 'Kayıtlı eviniz hâlâ açılıyordu, bu yüzden bir kopyası Yönet → Kayıtlı düzenler → Geçmiş altında tutuluyor.',
  editsWhileOpening: 'Kayıtlı eviniz açılmayı bitirdi, bu yüzden yüklenirken yapılan değişiklikler tutulmadı.',
  noRoomToKeepYours:
    'Önce kendi evinizin bir kopyasını tutacak yer yok, bu yüzden hiçbir şey değişmedi. Yönet → Depolama altında yer açın (“Kendi evinizi kurun” sizi kendi evinize götürür), sonra bağlantıyı yeniden açın.',
  copyNotSavedQuota: 'Depolama dolu: kopya kaydedilemedi, bu yüzden hiçbir şey değişmedi. Yönet → Depolama altında yer açın, sonra bağlantıyı yeniden açın.',
  copyNotSavedBlocked: 'Bu tarayıcı site depolamasını engelliyor, bu yüzden burada kopya tutulamaz. Hiçbir şey değişmedi.',
  copyNotSavedUnknown: 'Kopya kaydedilemedi, bu yüzden hiçbir şey değişmedi. Birazdan tekrar deneyin.',
  copyNotSavedNewer:
    'Düzenleyicinin daha yeni bir sürümü evinizi kaydetti, bu yüzden bu sürüm onun yerine yazmadı. Sorulduğunda (ya da kayıt durumunun altında) Yine de buraya kaydet’i seçin, sonra kopyayı yeniden tutun.',
  savedHouseUnreadable: 'Kayıtlı eviniz açılamadı, bu yüzden bir kopyası Yönet → Kayıtlı düzenler → Geçmiş altında tutuldu.',
  openedWithoutPlan: 'Ev, kat planı olmadan açıldı. {reason}',
  sharedHouseCrashed: 'Paylaşılan ev bir hatayla karşılaştı ve gösterilemedi, bu yüzden kendi eviniz açık.',
  sharedLinkTooLarge: 'Bu paylaşım bağlantısı herhangi bir evden çok daha büyük, bu yüzden açılmadı. Kendi eviniz değişmedi.',
  shareFailedOwnUnchanged: '{reason} Kendi eviniz değişmedi.',

  // hooks/use-update-prompt.ts
  updateNewer: 'Yeni bir sürüm hazır',
  updateStale: 'Bu sekme eski bir sürümde',
  updateReload: 'Yenile',
  updateActionName: 'Yeni sürümü açmak için yenileyin',
  updateNotSaved: 'Son değişikliğiniz henüz kaydedilmedi, bu yüzden sayfa yenilenmedi. Kayıt durumunu kontrol edin, sonra tekrar deneyin.',
  updateNewerSaved:
    'Başka bir sekme evinizin daha yeni bir sürümünü kaydetti, bu yüzden sayfa yenilenmedi. Yine de buraya kaydet’i seçin ya da önce o sekmeyi yenileyin.',
  updateStuck: 'Yeni sürüm başlamadı, bu yüzden hiçbir şey değişmedi. Birazdan Yenile’yi tekrar deneyin.',
  updateNotNow: 'Önce yaptığınız işi bitirin, sonra güncellemek için yenileyin.',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'AR modeli oluşturucu yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.',
  arModelFailed: 'Bu evin AR modeli oluşturulamadı.',

  // hooks/use-photo-mode.ts
  photoFailed: 'Fotoğraf kaydedilemedi — görüntü kodlanamadı.',
  albumFullTitle: 'Albüm her ev için {cap} fotoğraf tutar',
  albumFullBody: (p: MessageParams): string =>
    p.count === 1 ? 'Bunu tutarsanız en eski fotoğraf silinir.' : `Bunu tutarsanız en eski ${p.count} fotoğraf silinir.`,
  albumFullConfirm: 'Tut ve sil',
  albumFullKeepsFirst: 'Evin ilk fotoğrafı “Önce / sonra” için her zaman kalır.',

  // hooks/use-selection-actions.ts
  setStorageFull: 'Set kaydedilemedi — tarayıcı depolaması dolu.',
  setSaved: '“{name}” Mobilya setlerine kaydedildi.',

  // hooks/use-room-transfer.ts
  roomCopied: '“{name}” kopyalandı: “Odayı yapıştır” onu istediğiniz kata koyar.',

  // hooks/use-backup-reminder.ts
  backupFailed: 'Yedek dosyası yazılamadı. Hiçbir şey yedeklendi olarak kaydedilmedi.',
  backupLeftOut: (p: MessageParams): string =>
    `${p.count} kayıtlı düzen okunamadı ve yedekte yok. ${p.count === 1 ? 'Bu tarayıcıda kalıyor.' : 'Bu tarayıcıda kalıyorlar.'}`,
  backUp: 'Yedekle',
  backUpName: 'Tüm evleri bir dosyaya yedekle',

  // hooks/use-file-drop.ts
  fileStillOpening: 'Bir dosya hâlâ açılıyor.',
  fileUnreadable: 'O dosya okunamadı.',

  // hooks/use-three-scene.ts
  engineFailed: '3D motoru yüklenemedi.',
  noWebgl: 'Ortamınızda WebGL desteklenmiyor. Lütfen donanım hızlandırmayı açın ya da başka bir tarayıcı kullanın.',
  rendererFailed: 'WebGL oluşturucu başlatılamadı.',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: 'Bu {price} tutarındaki alışveriş sizi {budget} bütçesinin üstüne çıkarıyor. Yine de yerleştirilsin mi?',
  overBudgetRun: 'Bu {count} parça {price} tutuyor ve sizi {budget} bütçesinin üstüne çıkarıyor. Yine de yerleştirilsin mi?',
  placeAnyway: 'Yine de yerleştir',
  layAnyway: 'Yine de yerleştir',
  surpriseReplaceTitle: 'Bu kattaki eşyalar sürpriz bir düzenle değiştirilsin mi?',
  surpriseReplaceBody: 'Duvarlar, merdivenler ve bahçe yerinde kalır. Geri alarak eşyaları geri getirebilirsiniz.',
  surpriseMe: 'Sürpriz yap',
  overBudgetSurprise: 'Bu {price} tutarındaki sürpriz sizi {budget} bütçesinin üstüne çıkarıyor. Yine de yerleştirilsin mi?',
  surpriseHouseChanged: 'Siz yanıt verirken ev değişti, bu yüzden hiçbir şey değiştirilmedi. Sürpriz yap’ı tekrar deneyin.',

  // lib/saved-by.ts
  newerSaveTitle: 'Bu ev en son {stamp} sürümüyle kaydedildi; bu sürümden ({current}) daha yeni.',
  newerSaveBody: 'Buraya kaydetmek, yalnızca yeni sürümün bildiği ayrıntıları kaybettirebilir.',
  newerSaveBodyReload:
    'Buraya kaydetmek, yalnızca yeni sürümün bildiği ayrıntıları kaybettirebilir. Daha yeni bir sürüm hazır: sayfayı yeniden yüklemek onu açar.',
  saveHereAnyway: 'Yine de buraya kaydet',
  notNow: 'Şimdi değil',
  newerLibraryNote:
    'Bu sürümden ({current}) daha yeni bir sürümle ({savedBy}) kaydedildi, bu yüzden yalnızca o sürümün bildiği ayrıntılar eksik olabilir.',
};
