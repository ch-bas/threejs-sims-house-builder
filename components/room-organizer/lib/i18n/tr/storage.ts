import { type MessageParams, type Translation } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

// Turkish nouns stay singular after a number: "3 kayıtlı düzen".
export const storage: Translation<typeof en> = {
  // lib/backup-file.ts
  countSavedLayouts: (p) => `${n(p)} kayıtlı düzen`,
  countRestorePoints: (p) => `${n(p)} geri yükleme noktası`,
  countKeptVersions: (p) => `${n(p)} saklanan sürüm`,
  countRecoveryCopies: (p) => `${n(p)} kurtarma kopyası`,
  countReceivedHouses: (p) => `${n(p)} gelen ev`,
  countCustomSets: (p) => `${n(p)} özel set`,
  countSettings: (p) => `${n(p)} ayar`,
  contentsHouse: 'bir ev',
  contentsOnlySettings: 'yalnızca ayarlar',
  contentsUnreadable: (p) => `${String(p.held)}; ${n(p)} bölüm okunamıyor`,
  restoreTitle: '“{file}” dosyasından geri yüklensin mi?',
  restoreBody:
    'İçindekiler: {contents}. Geri yükleme yalnızca bu tarayıcıda olmayanları ekler; evlerini, setlerini ve ayarlarını asla değiştirmez ya da silmez, açık ev olduğu gibi kalır. Yer açmak için eski geri yükleme noktaları silinebilir.',
  restoreConfirm: 'Geri yükle',

  // lib/backup.ts
  planImagesNotInBackup:
    'Yedek indirildi, ancak bir kat planı görseli bu tarayıcının depolamasından okunamadı; dosya görselin adını taşıyor ama görselin kendisini içermiyor. Sayfayı yenileyip yeniden yedekle; o zamana kadar bu yedek sayılmaz.',
  backupNotJson: 'Bu dosya bir yedek değil: JSON biçiminde değil.',
  backupNotOurs: 'Bu dosya bu düzenleyiciyle alınmış bir yedek değil. Tek bir evi açmak için Düzen işlemleri içindeki İçe aktar’ı kullan.',
  backupNewerVersion: 'Bu yedek düzenleyicinin daha yeni bir sürümüyle alınmış. Güncellemek için sayfayı yenile, sonra tekrar dene.',
  failedReceivedHouses: 'gelen evler',
  failedCustomSets: 'özel setler',
  failedSavedLayout: '“{name}” adlı kayıtlı düzen',
  failedRecoveryCopy: 'bir kurtarma kopyası',
  failedSetting: 'bir ayar',
  quotedName: '“{name}”',
  skippedReceived: (p) => `${n(p)} gelen ev (${String(p.names)}): pano dolu`,
  skippedCustomSets: (p) => `${n(p)} özel set: set alanı dolu`,
  skippedRestorePoints: (p) => `${n(p)} geri yükleme noktası: seninkilerin yanında yer yok`,
  skippedKeptVersions: (p) => `${n(p)} saklanan sürüm: seninkilerin yanında yer yok`,
  skippedRecoveryCopies: (p) => `${n(p)} kurtarma kopyası: seninkilerin yanında yer yok`,
  restoreAdded: 'Eklenenler: {list}.',
  restoreNothingNew: 'Eklenecek yeni bir şey yok: bu tarayıcıda yedekteki her şey zaten var.',
  restoreNothingAdded: 'Hiçbir şey eklenmedi.',
  restoreNotAdded: 'Eklenmeyenler: {list}.',
  restoreDidntFit: 'Tarayıcı depolamasına sığmayanlar: {list}.',
  restoreInvalid: (p) => `Dosyanın ${n(p)} bölümü okunamadı ve dışarıda bırakıldı.`,
  restoreDropped: (p) => `Yer açmak için ${n(p)} eski geri yükleme noktası silindi; burada başka hiçbir şey değiştirilmedi ya da silinmedi.`,
  restoreNothingReplaced: 'Burada hiçbir şey değiştirilmedi ya da silinmedi.',

  // lib/backup-reminder.ts
  reminderNever: 'Evlerin yalnızca bu tarayıcıda. Tarayıcı verilerini silerse bir yedek dosyası kopyasını saklar.',
  reminderLast: 'Son yedeğin: {age}. Son değişikliklerini korumak için yedek al.',
  reminderHomeScreen: '“Ana Ekrana Ekle” evlerinin silinmesini önler.',

  // lib/library.ts
  libraryRemedy: (p) => {
    const ways = [
      p.kept ? 'Geçmiş bölümünde saklanan bir sürümü bırak' : null,
      p.layouts ? 'birkaç kayıtlı düzeni sil' : null,
      p.image ? 'kat planı görselini kaldır' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} ya da ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toLocaleUpperCase('tr')}${listed.slice(1)}, sonra tekrar dene.`
      : 'Depolama ve yedek bölümünde biraz yer aç, sonra tekrar dene.';
  },
  librarySaveAutosaveRoom:
    'Bu kopya kaydedilmedi: otomatik kayıt için yer bırakmazdı ve düzenlediğin ev artık kaydedilemezdi. {remedy}',
  librarySaveQuota: 'Düzen kaydedilemedi: tarayıcı depolaması dolu. {remedy}',
  librarySaveBlocked: 'Düzen kaydedilemedi: bu tarayıcı site depolamasını engelliyor.',
  librarySaveUnknown: 'Düzen kaydedilemedi: tarayıcı depolaması reddetti.',

  // lib/persistence.ts
  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const capped = [
      items > 0 ? `${items} eşya` : null,
      walls > 0 ? `${walls} duvar` : null,
      zones > 0 ? `${zones} bölge` : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} ve ${capped[capped.length - 1]}` : capped[0];
    return `Bu evde düzenleyicinin bir katta tuttuğundan fazlası vardı, bu yüzden şunlar dışarıda bırakıldı: ${what}.`;
  },
  trimmedPorchDoors: (p) =>
    n(p) === 1 ? 'Giriş sahanlığındaki ikinci kapı dışarıda bırakıldı.' : `Giriş sahanlığındaki ${n(p)} fazla kapı dışarıda bırakıldı.`,
  trimmedWalls: (p) =>
    n(p) === 1
      ? 'Uzunluğu olmayan bir duvar ya da girişin ikinci arka duvarı dışarıda bırakıldı.'
      : `Uzunluğu olmayan ya da girişin arka duvarını tekrarlayan ${n(p)} duvar dışarıda bırakıldı.`,
  trimmedOriginalKept: 'Asıl hali Yönet → Kayıtlı Düzenler → Geçmiş bölümünde saklanıyor.',
  keptVersionEvicted: 'Evin kaydedilebilsin diye “{label}” adlı saklanan sürüm kaldırıldı.',
  keptVersionsUnreadableEvicted: 'Evin kaydedilebilsin diye okunamayan saklanan sürümler kaldırıldı.',
  downloadWithoutPlanImage:
    'Dosya kat planı görselinin adını taşıyor ama görseli içermiyor: görsel bu tarayıcının depolamasından okunamadı. Evin kendisi eksiksiz.',

  // lib/version-history.ts
  keepMissing: 'O geri yükleme noktası artık yok: yer açmak için silindi.',
  keepUnreadable: 'O geri yükleme noktası okunamıyor, bu yüzden saklanamaz.',
  keepFull: 'Zaten {limit} sürüm saklanıyor. Önce birini saklamayı bırak.',
  keepTooBig: 'Bu sürümü diğerlerinin yanında saklayacak yer yok. Önce birini saklamayı bırak.',
  keepAutosaveRoom: 'Bu sürümü saklarsan evini kaydedecek yer kalmaz. Önce Depolama ve yedek bölümünde biraz yer aç.',
  keepStorage: 'Bu sürüm saklanamadı: tarayıcının depolaması dolu ya da engelli.',
  keepAlready: 'Bu sürüm zaten saklanıyor.',

  // lib/storage-meter.ts
  tenantMain: 'Açık ev',
  tenantLibrary: 'Kayıtlı düzenler',
  tenantRestorePoints: 'Geri yükleme noktaları',
  tenantKeptVersions: 'Saklanan sürümler',
  tenantRecovery: 'Kurtarma kopyaları',
  tenantPasteboard: 'Gelen evler',
  tenantCustomSets: 'Özel setler',
  tenantSettings: 'Ayarlar',
  tenantOther: 'Bu adresteki diğer siteler',

  // lib/plan-image-ref.ts
  planImageGone:
    'Kat planı görseli artık bu tarayıcının depolamasında değil (tarayıcı silmiş olabilir). Görseli içeren bir yedeği geri yükle ya da görseli yeniden yükle.',
  planImageUnreadable:
    'Kat planı görseli şu anda bu tarayıcının depolamasından okunamadı. Evle birlikte kayıtlı kalıyor: tekrar denemek için sayfayı yenile.',

  // lib/share.ts
  shareTooLarge: 'Bu bağlantı herhangi bir evden çok daha büyük, bu yüzden açılmadı.',
  shareNewerVersion: 'Bu bağlantı uygulamanın daha yeni bir sürümüyle oluşturulmuş, bu yüzden burada açılamaz. En yeni sürümü almak için sayfayı yenile.',
  shareUnreadable: 'Bu bağlantı bozuk ya da eksik: kopyalanırken kesilmiş olabilir.',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'Dosya kat planı görseli olmadan kaydedildi, çünkü görsel bu tarayıcının depolamasından okunamadı. Sayfayı yenileyip yeniden dışa aktar.',

  // lib/blueprint.ts
  blueprintFailed: 'Mavi kopya çizilemedi. Birkaç sekmeyi kapatıp tekrar dene.',

  // lib/custom-sets.ts
  customSetDescription: (p) => `${n(p)} eşya · kayıtlı set`,

  // lib/view-options.ts
  soundEnable: 'Sesleri aç',
  soundAddAmbience: 'Ortam sesi ekle: KEŞFET modunda yağmur, ayak sesleri, kuşlar ve kapılar',
  soundMute: 'Sesleri ve ortam sesini kapat',
};
