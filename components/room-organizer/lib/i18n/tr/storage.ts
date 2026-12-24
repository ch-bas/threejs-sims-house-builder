import { type MessageParams, type Translation } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

// Turkish nouns stay singular after a number: "3 kayıtlı düzen".
export const storage: Translation<typeof en> = {
  // lib/backup-file.ts
  countSavedLayouts: (p) => `${n(p)} kayıtlı düzen`,
  countRestorePoints: (p) => `${n(p)} geri yükleme noktası`,
  countKeptVersions: (p) => `${n(p)} saklanan sürüm`,
  countRecoveryCopies: (p) => `${n(p)} kurtarılan kopya`,
  countReceivedHouses: (p) => `${n(p)} gelen ev`,
  countCustomSets: (p) => `${n(p)} özel set`,
  countSettings: (p) => `${n(p)} ayar`,
  contentsHouse: 'bir ev',
  contentsOnlySettings: 'yalnızca ayarlar',
  contentsUnreadable: (p) => `${String(p.held)}; ${n(p)} bölüm okunamıyor`,
  restoreTitle: '“{file}” dosyasından geri yüklensin mi?',
  restoreBody:
    'İçinde {contents} var. Geri yükleme yalnızca bu tarayıcıda eksik olanları ekler; evlerinizi, setlerinizi veya ayarlarınızı asla değiştirmez ya da silmez; açık ev olduğu gibi kalır. Yer açmak için eski geri yükleme noktaları silinebilir.',
  restoreConfirm: 'Geri yükle',

  // lib/backup.ts
  planImagesNotInBackup:
    'Yedek indirildi, ancak bir kat planı görseli bu tarayıcının depolamasından okunamadı; dosya görselin adını taşıyor ama görselin kendisini içermiyor. Sayfayı yenileyip yeniden yedekleyin; o zamana kadar bu yedek sayılmaz.',
  backupNotJson: 'Bu dosya bir yedek değil: JSON biçiminde değil.',
  backupNotOurs: 'Bu dosya bu düzenleyiciyle alınmış bir yedek değil. Tek bir evi açmak için Düzen işlemleri içindeki İçe aktar’ı kullanın.',
  backupNewerVersion: 'Bu yedek düzenleyicinin daha yeni bir sürümüyle alınmış. Güncellemek için sayfayı yenileyin, sonra tekrar deneyin.',
  failedReceivedHouses: 'gelen evler',
  failedCustomSets: 'özel setler',
  failedSavedLayout: '“{name}” adlı kayıtlı düzen',
  failedRecoveryCopy: 'kurtarılan bir kopya',
  failedSetting: 'bir ayar',
  quotedName: '“{name}”',
  skippedReceived: (p) => `${n(p)} gelen ev (${String(p.names)}): liste dolu`,
  skippedCustomSets: (p) => `${n(p)} özel set: set alanı dolu`,
  skippedCareer: 'mimarlık kariyeriniz: Değiştir bu tarayıcıdakini korur',
  skippedModeHouse: 'diğer modun evi: Değiştir bu tarayıcıdakini korur',
  skippedRestorePoints: (p) => `${n(p)} geri yükleme noktası: sizinkilerin yanında yer yok`,
  skippedKeptVersions: (p) => `${n(p)} saklanan sürüm: sizinkilerin yanında yer yok`,
  skippedRecoveryCopies: (p) => `${n(p)} kurtarılan kopya: sizinkilerin yanında yer yok`,
  restoreAdded: 'Eklenenler: {list}.',
  restoreNothingNew: 'Eklenecek yeni bir şey yok — bu tarayıcı yedekteki her şeyi zaten içeriyor.',
  restoreNothingAdded: 'Hiçbir şey eklenmedi.',
  restoreNotAdded: 'Eklenmeyenler: {list}.',
  restoreDidntFit: 'Tarayıcı depolamasına sığmayanlar: {list}.',
  restoreInvalid: (p) => `Dosyanın ${n(p)} bölümü okunamadı ve dışarıda bırakıldı.`,
  restoreDropped: (p) => `Yer açmak için ${n(p)} eski geri yükleme noktası silindi; burada başka hiçbir şey değiştirilmedi ya da silinmedi.`,
  restoreNothingReplaced: 'Burada hiçbir şey değiştirilmedi ya da silinmedi.',
  // lib/backup-file.ts: Değiştirme ve geri alma (#707)
  planLibraryAdded: (p) => `${n(p)} kayıtlı düzen eklendi`,
  planLibraryReplaced: (p) => `${n(p)} kayıtlı düzenin üzerine yazıldı`,
  planLibraryDeleted: (p) => `${n(p)} kayıtlı düzen silindi`,
  planLibraryUnlisted: (p) => `listelenemeyen ${n(p)} kayıtlı düzen silindi`,
  planReceived: 'alınan evler: {before} → {after}',
  planCustomSets: 'özel setler: {before} → {after}',
  planSettings: (p) => `${n(p)} ayar değişti`,
  planOnlyIndex: 'kayıtlı düzenler listesi yeniden yazıldı',
  replaceTitle: '“{file}” ile değiştirilsin mi?',
  replaceBody:
    'Bu tarayıcıdaki kayıtlı düzenler, alınan evler, özel setler ve ayarlar yedekle aynı olacak: {changes}. Açık ev olduğu gibi kalır; geri yükleme noktaları, saklanan sürümler ve kurtarılan kopyalar korunur. Önce değiştirilen veya silinen her şeyin bir güvenlik kopyası alınır; Depolama ve yedek bölümündeki Değiştirmeyi geri al bunu geri getirir.',
  replaceConfirm: 'Değiştir',
  replaceNothing: 'Bu tarayıcı zaten “{file}” ile aynı: değiştirilecek bir şey yok.',
  replaceDone: 'Değiştirildi: {changes}. Depolama ve yedek bölümündeki Değiştirmeyi geri al, önceki hâli geri getirir.',
  replaceDoneNoUndo: 'Değiştirildi: {changes}.',
  replaceChanged: 'Hiçbir şey değiştirilmedi: soru sorulduktan sonra bu tarayıcının depolaması değişti. Yeniden deneyin.',
  replaceNoVault: 'Hiçbir şey değiştirilmedi: bu tarayıcı önce bir güvenlik kopyası saklayamadı. Bunun yerine eksikleri eklemek için Geri yükle’yi kullanın.',
  replaceQuota:
    'Hiçbir şey değiştirilmedi: yedek tarayıcı depolamasına sığmıyor ve Değiştir, yer açmak için asla geri yükleme noktalarını silmez. Depolama ve yedek bölümünden bazılarını silin ya da eksikleri eklemek için Geri yükle’yi kullanın.',
  replaceAutosaveRoom: 'Hiçbir şey değiştirilmedi: otomatik kayda yer kalmazdı ve düzenlediğiniz ev artık kaydedilmezdi.',
  replaceBlocked: 'Hiçbir şey değiştirilmedi: bu tarayıcı site depolamasını engelliyor.',
  replaceUnknown: 'Hiçbir şey değiştirilmedi: tarayıcı depolaması bir yazmayı reddetti.',
  replaceNotRestored:
    'Tarayıcı depolaması işlemin ortasında bir yazmayı reddetti ve her şey hemen geri konamadı. Depolama ve yedek bölümündeki Değiştirmeyi geri al, önceki hâli geri getirir.',
  putBackTitle: '{age} yapılan değiştirme geri alınsın mı?',
  putBackAgainTitle: '{age} yapılan geri alma geri alınsın mı?',
  putBackBody: 'Bu tarayıcı önceki hâline döner: {changes}. Önce şu anki hâlin bir güvenlik kopyası alınır.',
  putBackConfirm: 'Geri koy',
  putBackNothing: 'Bu tarayıcı güvenlik kopyasındakilerin aynısını zaten içeriyor: geri konacak bir şey yok.',
  putBackDone: 'Geri konuldu: {changes}.',
  putBackUnreadable: 'Güvenlik kopyası okunamıyor, bu yüzden hiçbir şey geri konmadı.',

  // lib/backup-reminder.ts
  reminderNever: 'Evleriniz yalnızca bu tarayıcıda. Tarayıcı verilerini silerse bir yedek dosyası kopyasını saklar.',
  reminderLast: 'Son yedeğiniz: {age}. Son değişikliklerinizi korumak için yedek alın.',
  reminderHomeScreen: '“Ana Ekrana Ekle” evlerinizin silinmesini önler.',

  // lib/library.ts
  libraryRemedy: (p) => {
    const ways = [
      p.kept ? 'Geçmiş bölümünde bir sürümü saklamayı bırakın' : null,
      p.layouts ? 'birkaç kayıtlı düzeni silin' : null,
      p.image ? 'kat planı görselini kaldırın' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} ya da ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toLocaleUpperCase('tr')}${listed.slice(1)}, sonra tekrar deneyin.`
      : 'Depolama ve yedek bölümünde biraz yer açın, sonra tekrar deneyin.';
  },
  librarySaveAutosaveRoom:
    'Bu kopya kaydedilmedi: otomatik kayda yer bırakmayacaktı ve düzenlediğiniz ev kaydedilmeyi bırakacaktı. {remedy}',
  librarySaveQuota: 'Düzen kaydedilemedi — tarayıcı depolaması dolu. {remedy}',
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
    n(p) === 1 ? 'Sundurmadaki ikinci kapı dışarıda bırakıldı.' : `Sundurmadaki ${n(p)} fazla kapı dışarıda bırakıldı.`,
  trimmedWalls: (p) =>
    n(p) === 1
      ? 'Uzunluğu olmayan bir duvar ya da ikinci bir sundurma arka duvarı dışarıda bırakıldı.'
      : `Uzunluğu olmayan ya da sundurma arka duvarını tekrarlayan ${n(p)} duvar dışarıda bırakıldı.`,
  trimmedOriginalKept: 'Orijinali Yönet → Kayıtlı düzenler → Geçmiş altında tutuluyor.',
  keptVersionEvicted: 'Evinizin kaydedilebilmesi için saklanan bir sürüm (“{label}”) kaldırıldı.',
  keptVersionsUnreadableEvicted: 'Evinizin kaydedilebilmesi için okunamayan saklanan sürümler kaldırıldı.',
  downloadWithoutPlanImage:
    'Dosya kat planı görselinin adını taşıyor ama görseli içermiyor: görsel bu tarayıcının depolamasından okunamadı. Evin kendisi eksiksiz.',

  // lib/version-history.ts
  keepMissing: 'O geri yükleme noktası yok: yer açmak için temizlendi.',
  keepUnreadable: 'O geri yükleme noktası okunamıyor, bu yüzden saklanamaz.',
  keepFull: 'Zaten {limit} sürüm saklanıyor. Önce birini saklamayı bırakın.',
  keepTooBig: 'Bu sürümü diğerlerinin yanında saklayacak yer yok. Önce birini saklamayı bırakın.',
  keepAutosaveRoom: 'Bu sürümü saklarsanız evinizi kaydedecek yer kalmaz. Önce Depolama ve yedek bölümünde biraz yer açın.',
  keepStorage: 'Bu sürüm saklanamadı: tarayıcı depolaması dolu veya engellenmiş.',
  keepAlready: 'Bu sürüm zaten saklanıyor.',

  // lib/storage-meter.ts
  tenantMain: 'Açık ev',
  tenantLibrary: 'Kayıtlı düzenler',
  tenantRestorePoints: 'Geri yükleme noktaları',
  tenantKeptVersions: 'Saklanan sürümler',
  tenantRecovery: 'Kurtarılan kopyalar',
  tenantPasteboard: 'Gelen evler',
  tenantCustomSets: 'Özel setler',
  tenantSettings: 'Ayarlar',
  tenantOther: 'Bu adresteki diğer siteler',
  tenantAlbum: 'Fotoğraf albümü',
  albumPhotos: (p) => `${n(p)} fotoğraf`,
  albumApart: 'Bu tarayıcının veritabanında, yukarıdaki alanın dışında saklanır. Yedekler fotoğrafları içermez.',
  sweptBlobs: (p) => `Veritabanından silindi: ${n(p)} kullanılmayan görsel ve model`,

  // lib/plan-image-ref.ts
  planImageGone:
    'Kat planı görseli artık bu tarayıcının depolamasında değil (tarayıcı silmiş olabilir). Görseli içeren bir yedeği geri yükleyin ya da görseli yeniden yükleyin.',
  planImageUnreadable:
    'Kat planı görseli şu anda bu tarayıcının depolamasından okunamadı. Evle birlikte kayıtlı kalıyor: tekrar denemek için sayfayı yenileyin.',

  // lib/share.ts
  shareTooLarge: 'Bu bağlantı herhangi bir evden çok daha büyük, bu yüzden açılmadı.',
  shareNewerVersion: 'Bu bağlantı uygulamanın daha yeni bir sürümüyle oluşturulmuş, bu yüzden burada açılamaz. En yeni sürümü almak için sayfayı yenileyin.',
  shareUnreadable: 'Bu bağlantı bozuk ya da eksik: kopyalanırken kesilmiş olabilir.',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'Dosya kat planı görseli olmadan kaydedildi, çünkü görsel bu tarayıcının depolamasından okunamadı. Sayfayı yenileyip yeniden dışa aktarın.',

  // lib/blueprint.ts
  blueprintFailed: 'Proje çizimi oluşturulamadı. Birkaç sekmeyi kapatıp yeniden deneyin.',

  // lib/custom-sets.ts
  customSetDescription: (p) => `${n(p)} eşya · kayıtlı set`,

  // lib/view-options.ts
  soundEnable: 'Sesleri aç',
  soundAddAmbience: 'Ortam sesi ekle: KEŞFET modunda yağmur, ayak sesleri, kuşlar ve kapılar',
  soundMute: 'Sesleri ve ortam sesini kapat',
  fileTooLarge: 'Bu dosya {size} MB; hiçbir ev düzeni bu kadar büyük olmaz (sınır {limit} MB), bu yüzden açılmadı.',
  fileNotLayout: 'Geçersiz düzen dosyası: yapı beklenen şemaya uymuyor.',
};
