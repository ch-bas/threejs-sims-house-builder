import type { MessageParams, Translation } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  // hooks/use-import-export.ts
  screenshotFailed: 'Ekran görüntüsü dışa aktarılamadı — görüntü kodlanamadı.',
  glbFailed: 'GLB dışa aktarma başarısız oldu.',
  shareFileButton: 'Dosyayı paylaş',
  downloadFileButton: 'Dosyayı indir',
  shareFileName: 'Evi dosya olarak paylaş',
  downloadFileName: 'Evi dosya olarak indir',
  houseFileSent: 'Ev dosyası gönderildi.',
  tooLargeShareFile: 'Bu plan bir paylaşım bağlantısına sığmayacak kadar büyük. Bunun yerine dosya olarak paylaş.',
  tooLargeDownloadFile: 'Bu plan bir paylaşım bağlantısına sığmayacak kadar büyük. Bunun yerine dosya olarak indirip dosyayı gönder.',
  linkSent: 'Paylaşım bağlantısı gönderildi.',
  linkSentPlanLeftOut: 'Paylaşım bağlantısı gönderildi. Kısa kalması için kat planı görseli çıkarıldı; dosyada duruyor.',
  linkCopied: 'Paylaşım bağlantısı panoya kopyalandı.',
  linkCopiedPlanLeftOut: 'Paylaşım bağlantısı panoya kopyalandı. Kısa kalması için kat planı görseli çıkarıldı; dosyada duruyor.',
  copyLink: 'Bu paylaşım bağlantısını kopyala:',
  shareAction: 'Paylaş',
  shareActionName: 'Bu bağlantıyı paylaş',
  importFailedBecause: 'İçe aktarma başarısız: {reason}',
  importFailed: 'Plan içe aktarılamadı. Lütfen dosya biçimini kontrol et.',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: 'Şu anki evinin yerine şu gelsin mi: {incoming}?',
  templateLabel: '“{name}” şablonu',
  sellBackNote: ' Kesin bütçe açıkken mobilyalar %{rate} fiyatla geri satılır.',
  replaceTitleNamed: 'Şu anki evinin yerine “{name}” adlı ev gelsin mi?',
  replaceTitleNamedFrom: 'Şu anki evinin yerine {time} tarihli “{name}” adlı ev gelsin mi?',
  replaceTitleRestorePoint: 'Şu anki evinin yerine {time} tarihli geri yükleme noktası gelsin mi?',
  replaceTitleRecovered: 'Şu anki evinin yerine kurtarılan kopya gelsin mi?',
  replaceTitleImported: 'Şu anki evinin yerine içe aktarılan “{name}” adlı ev gelsin mi?',
  replaceTitleTemplate: 'Şu anki evinin yerine “{template}” şablonu gelsin mi?',
  replaceTitleChallenge: 'Şu anki evinin yerine “{challenge}” görevi gelsin mi?',
  replaceBody: 'Geri al onu geri getirir; ayrıca Yönet → Kayıtlı Planlar → Geçmiş altında saklanır.{note}',
  replaceBodyOpening: 'Kayıtlı evin hâlâ açılıyor. Yönet → Kayıtlı Planlar → Geçmiş altında saklanır.{note}',
  replaceConfirm: 'Değiştir',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'Yerine gelinen mobilyalar %{rate} değerle geri satıldı: {amount} zarar yazıldı.',
  challengeFundsNote: ' Görev kendi bütçesini getirir: {funds}, katı bütçe açık; bu evin bütçesi evle birlikte geri gelir.',

  // hooks/use-house-loading.ts
  sharedHouseName: 'paylaşılan ev',
  keptTourCopy: '“{name}” adlı evin bir kopyası tutuldu: artık burada kaydediliyor.',
  keptTourCopyAside:
    '“{name}” adlı evin bir kopyası tutuldu: artık burada kaydediliyor. Önceki evin, kurtarılan kopya olarak Yönet → Kayıtlı Planlar → Geçmiş altında saklanıyor.',

  // hooks/use-layout-persistence.ts
  openingHouseKept: 'Kayıtlı evin hâlâ açılıyordu, bu yüzden bir kopyası Yönet → Kayıtlı Planlar → Geçmiş altında saklanıyor.',
  editsWhileOpening: 'Kayıtlı evin açılmayı bitirdi, bu yüzden yüklenirken yapılan değişiklikler tutulmadı.',
  noRoomToKeepYours:
    'Önce kendi evinin bir kopyasını tutacak yer yok, bu yüzden hiçbir şey değişmedi. Yönet → Depolama altında yer aç (Kendin yap evini açar), sonra bağlantıyı yeniden aç.',
  copyNotSavedQuota: 'Depolama dolu: kopya kaydedilemedi, bu yüzden hiçbir şey değişmedi. Yönet → Depolama altında yer aç, sonra bağlantıyı yeniden aç.',
  copyNotSavedBlocked: 'Bu tarayıcı site depolamasını engelliyor, bu yüzden burada kopya tutulamaz. Hiçbir şey değişmedi.',
  copyNotSavedUnknown: 'Kopya kaydedilemedi, bu yüzden hiçbir şey değişmedi. Birazdan yeniden dene.',
  copyNotSavedNewer:
    'Düzenleyicinin daha yeni bir sürümü evini kaydetti, bu yüzden bu sürüm onun yerine yazmadı. Sorulduğunda (ya da kayıt durumunun altında) Yine de buraya kaydet’i seç, sonra kopyayı yeniden tut.',
  savedHouseUnreadable: 'Kayıtlı evin açılamadı, bu yüzden bir kopyası Yönet → Kayıtlı Planlar → Geçmiş altında saklandı.',
  openedWithoutPlan: 'Ev, kat planı olmadan açıldı. {reason}',
  sharedHouseCrashed: 'Paylaşılan evde bir hata oluştu ve gösterilemedi, bu yüzden kendi evin açık.',
  sharedLinkTooLarge: 'Bu paylaşılan bağlantı herhangi bir evden çok daha büyük, bu yüzden açılmadı. Kendi evin değişmedi.',
  shareFailedOwnUnchanged: '{reason} Kendi evin değişmedi.',

  // hooks/use-update-prompt.ts
  updateNewer: 'Yeni bir sürüm hazır',
  updateStale: 'Bu sekme eski bir sürümde',
  updateReload: 'Yeniden yükle',
  updateActionName: 'Yeni sürümü açmak için yeniden yükle',
  updateNotSaved: 'Son değişikliğin henüz kaydedilmedi, bu yüzden sayfa yeniden yüklenmedi. Kayıt durumunu kontrol et, sonra yeniden dene.',
  updateNewerSaved:
    'Başka bir sekme evinin daha yeni bir sürümünü kaydetti, bu yüzden sayfa yeniden yüklenmedi. Yine de buraya kaydet’i seç ya da önce o sekmeyi yeniden yükle.',
  updateStuck: 'Yeni sürüm başlamadı, bu yüzden hiçbir şey değişmedi. Birazdan Yeniden yükle’yi tekrar dene.',
  updateNotNow: 'Önce yaptığın işi bitir, sonra güncellemek için yeniden yükle.',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'AR modeli oluşturucu yüklenemedi. Bağlantını kontrol edip yeniden dene.',
  arModelFailed: 'Bu evin AR modeli oluşturulamadı.',

  // hooks/use-photo-mode.ts
  photoFailed: 'Fotoğraf kaydedilemedi — görüntü kodlanamadı.',
  albumFullTitle: 'Albüm her ev için {cap} fotoğraf tutar',
  albumFullBody: (p: MessageParams): string =>
    p.count === 1 ? 'Bunu tutarsan en eski fotoğraf silinir.' : `Bunu tutarsan en eski ${p.count} fotoğraf silinir.`,
  albumFullConfirm: 'Tut ve sil',

  // hooks/use-selection-actions.ts
  setStorageFull: 'Set kaydedilemedi — tarayıcı depolaması dolu.',
  setSaved: '“{name}”, Mobilya Setleri’ne kaydedildi.',

  // hooks/use-room-transfer.ts
  roomCopied: 'Kopyalandı: “{name}”. Oda yapıştır onu istediğin kata koyar.',

  // hooks/use-backup-reminder.ts
  backupFailed: 'Yedek dosyası yazılamadı. Yedeklendi olarak hiçbir şey kaydedilmedi.',
  backupLeftOut: (p: MessageParams): string =>
    `${p.count} kayıtlı plan okunamadı ve yedekte yok. ${p.count === 1 ? 'Bu tarayıcıda kalıyor.' : 'Bu tarayıcıda kalıyorlar.'}`,
  backUp: 'Yedekle',
  backUpName: 'Tüm evleri bir dosyaya yedekle',

  // hooks/use-file-drop.ts
  fileStillOpening: 'Bir dosya hâlâ açılıyor.',
  fileUnreadable: 'Bu dosya okunamadı.',

  // hooks/use-three-scene.ts
  engineFailed: '3D motoru yüklenemedi.',
  noWebgl: 'Ortamında WebGL desteklenmiyor. Lütfen donanım hızlandırmayı aç ya da başka bir tarayıcı kullan.',
  rendererFailed: 'WebGL oluşturucu başlatılamadı.',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: 'Bu {price} tutarındaki alışveriş seni {budget} bütçesinin üstüne çıkarıyor. Yine de yerleştirilsin mi?',
  overBudgetRun: 'Bu {count} parça {price} tutuyor ve seni {budget} bütçesinin üstüne çıkarıyor. Yine de döşensin mi?',
  placeAnyway: 'Yine de yerleştir',
  layAnyway: 'Yine de döşe',
  surpriseReplaceTitle: 'Bu kattaki mobilyalar sürpriz bir yerleşimle değiştirilsin mi?',
  surpriseReplaceBody: 'Duvarlar, merdivenler ve bahçe kalır. Geri al mobilyaları geri getirir.',
  surpriseMe: 'Beni şaşırt',
  overBudgetSurprise: 'Bu {price} tutarındaki sürpriz seni {budget} bütçesinin üstüne çıkarıyor. Yine de yerleştirilsin mi?',
  surpriseHouseChanged: 'Sana sorulurken ev değişti, bu yüzden hiçbir şey değiştirilmedi. Beni şaşırt’ı yeniden dene.',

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
