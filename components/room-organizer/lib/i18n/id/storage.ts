import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

// Bahasa Indonesia tidak mengenal bentuk jamak: hanya `other`.
const savedLayouts = (count: number): string => plural(count, { other: '{count} tata letak tersimpan' });
const restorePoints = (count: number): string => plural(count, { other: '{count} titik pemulihan' });
const keptVersions = (count: number): string => plural(count, { other: '{count} versi yang dipertahankan' });
const recoveryCopies = (count: number): string => plural(count, { other: '{count} salinan yang dipulihkan' });
const receivedHouses = (count: number): string => plural(count, { other: '{count} rumah yang diterima' });
const customSets = (count: number): string => plural(count, { other: '{count} set kustom' });
const parts = (count: number): string => plural(count, { other: '{count} bagian' });

export const storage: Translation<typeof en> = {
  countSavedLayouts: (p: MessageParams) => savedLayouts(n(p)),
  countRestorePoints: (p: MessageParams) => restorePoints(n(p)),
  countKeptVersions: (p: MessageParams) => keptVersions(n(p)),
  countRecoveryCopies: (p: MessageParams) => recoveryCopies(n(p)),
  countReceivedHouses: (p: MessageParams) => receivedHouses(n(p)),
  countCustomSets: (p: MessageParams) => customSets(n(p)),
  countSettings: (p: MessageParams) => plural(n(p), { other: '{count} pengaturan' }),
  contentsHouse: 'sebuah rumah',
  contentsOnlySettings: 'hanya pengaturan',
  contentsUnreadable: (p: MessageParams) => `${String(p.held)}; ${parts(n(p))} tidak dapat dibaca`,
  restoreTitle: 'Pulihkan dari “{file}”?',
  restoreBody:
    'File ini berisi {contents}. Pemulihan menambahkan apa yang belum ada di browser ini dan tidak pernah mengganti atau menghapus rumah, set, atau pengaturan Anda; rumah yang terbuka tetap seperti apa adanya. Titik pemulihan yang lebih lama mungkin dihapus untuk memberi ruang.',
  restoreConfirm: 'Pulihkan',

  planImagesNotInBackup:
    'Cadangan sudah diunduh, tetapi gambar denah tidak dapat dibaca dari penyimpanan browser ini, sehingga file hanya menyebut gambar itu tanpa memuatnya. Muat ulang dan buat cadangan lagi; sampai saat itu, cadangan ini tidak dihitung.',
  backupNotJson: 'File ini bukan cadangan — isinya bukan JSON.',
  backupNotOurs: 'File ini bukan cadangan yang dibuat oleh editor ini. Untuk membuka satu rumah, gunakan Impor di Tindakan tata letak.',
  backupNewerVersion: 'Cadangan ini dibuat oleh versi editor yang lebih baru. Muat ulang untuk memperbarui, lalu coba lagi.',
  failedReceivedHouses: 'rumah yang diterima',
  failedCustomSets: 'set kustom',
  failedSavedLayout: 'tata letak tersimpan “{name}”',
  failedRecoveryCopy: 'sebuah salinan yang dipulihkan',
  failedSetting: 'sebuah pengaturan',
  quotedName: '“{name}”',
  skippedReceived: (p: MessageParams) => `${receivedHouses(n(p))} (${String(p.names)}): papan sudah penuh`,
  skippedCustomSets: (p: MessageParams) => `${customSets(n(p))}: tempat set sudah penuh`,
  skippedCareer: 'karier arsitek Anda: Ganti mempertahankan karier di browser ini',
  skippedModeHouse: 'rumah mode lainnya: Ganti mempertahankan rumah di browser ini',
  skippedRestorePoints: (p: MessageParams) => `${restorePoints(n(p))}: tidak ada ruang di samping milik Anda`,
  skippedKeptVersions: (p: MessageParams) => `${keptVersions(n(p))}: tidak ada ruang di samping milik Anda`,
  skippedRecoveryCopies: (p: MessageParams) => `${recoveryCopies(n(p))}: tidak ada ruang di samping milik Anda`,
  restoreAdded: 'Ditambahkan: {list}.',
  restoreNothingNew: 'Tidak ada yang baru untuk ditambahkan — browser ini sudah memuat semua isi cadangan.',
  restoreNothingAdded: 'Tidak ada yang ditambahkan.',
  restoreNotAdded: 'Tidak ditambahkan: {list}.',
  restoreDidntFit: 'Tidak muat di penyimpanan browser: {list}.',
  restoreInvalid: (p: MessageParams) => `${parts(n(p))} dari file tidak dapat dibaca dan tidak disertakan.`,
  restoreDropped: (p: MessageParams) =>
    `Untuk memberi ruang, ${plural(n(p), { other: '{count} titik pemulihan yang lebih lama' })} dihapus; tidak ada hal lain di sini yang diganti atau dihapus.`,
  restoreNothingReplaced: 'Tidak ada apa pun di sini yang diganti atau dihapus.',
  // lib/backup-file.ts: a Replace restore and its put-back (#707)
  planLibraryAdded: (p: MessageParams) => `${savedLayouts(n(p))} ditambahkan`,
  planLibraryReplaced: (p: MessageParams) => `${savedLayouts(n(p))} ditimpa`,
  planLibraryDeleted: (p: MessageParams) => `${savedLayouts(n(p))} dihapus`,
  planLibraryUnlisted: (p: MessageParams) => plural(n(p), { other: '{count} tata letak tersimpan yang tidak dapat dicantumkan dihapus' }),
  planReceived: 'rumah yang diterima: {before} → {after}',
  planCustomSets: 'set kustom: {before} → {after}',
  planSettings: (p: MessageParams) => plural(n(p), { other: '{count} pengaturan diubah' }),
  planOnlyIndex: 'daftar tata letak tersimpan ditulis ulang',
  replaceTitle: 'Ganti dengan “{file}”?',
  replaceBody:
    'Tata letak tersimpan, rumah yang diterima, set kustom, dan pengaturan di browser ini akan disamakan dengan cadangan: {changes}. Rumah yang terbuka tetap seperti apa adanya, dan titik pemulihan, versi yang dipertahankan, serta salinan yang dipulihkan tetap disimpan. Salinan pengaman dari semua yang diganti atau dihapus dibuat terlebih dahulu; Urungkan penggantian di Penyimpanan & cadangan akan mengembalikannya.',
  replaceConfirm: 'Ganti',
  replaceNothing: 'Browser ini sudah sama dengan “{file}”: tidak ada yang perlu diganti.',
  replaceDone: 'Diganti: {changes}. Urungkan penggantian di Penyimpanan & cadangan akan mengembalikan isi sebelumnya.',
  replaceDoneNoUndo: 'Diganti: {changes}.',
  replaceChanged: 'Tidak ada yang diganti: penyimpanan browser ini berubah setelah pertanyaan diajukan. Coba lagi.',
  replaceNoVault:
    'Tidak ada yang diganti: browser ini tidak dapat membuat salinan pengaman terlebih dahulu. Gunakan Pulihkan untuk menambahkan yang belum ada.',
  replaceQuota:
    'Tidak ada yang diganti: cadangan tidak muat di penyimpanan browser, dan Ganti tidak pernah menghapus titik pemulihan untuk memberi ruang. Hapus beberapa di Penyimpanan & cadangan, atau gunakan Pulihkan untuk menambahkan yang belum ada.',
  replaceAutosaveRoom:
    'Tidak ada yang diganti: penggantian ini tidak akan menyisakan ruang untuk simpan otomatis, sehingga rumah yang sedang Anda edit akan berhenti tersimpan.',
  replaceBlocked: 'Tidak ada yang diganti: browser ini memblokir penyimpanan situs.',
  replaceUnknown: 'Tidak ada yang diganti: penyimpanan browser menolak penulisan.',
  replaceNotRestored:
    'Penyimpanan browser menolak penulisan di tengah jalan, dan tidak semuanya dapat dikembalikan sekaligus. Urungkan penggantian di Penyimpanan & cadangan akan mengembalikan isi sebelumnya.',
  putBackTitle: 'Urungkan penggantian yang dibuat {age}?',
  putBackAgainTitle: 'Urungkan pengembalian yang dibuat {age}?',
  putBackBody: 'Browser ini kembali ke isi sebelumnya: {changes}. Salinan pengaman dari isi saat ini dibuat terlebih dahulu.',
  putBackConfirm: 'Kembalikan',
  putBackNothing: 'Browser ini sudah memuat isi salinan pengaman: tidak ada yang perlu dikembalikan.',
  putBackDone: 'Dikembalikan: {changes}.',
  putBackUnreadable: 'Salinan pengaman tidak dapat dibaca, sehingga tidak ada yang dikembalikan.',

  reminderNever: 'Rumah Anda hanya ada di browser ini. File cadangan menyimpan salinan jika browser menghapus datanya.',
  reminderLast: 'Cadangan terakhir Anda dibuat {age}. Buat cadangan untuk menyimpan perubahan terbaru Anda.',
  reminderHomeScreen: 'Tambahkan ke Layar Utama agar rumah Anda tidak terhapus.',

  libraryRemedy: (p: MessageParams) => {
    const ways = [
      p.kept ? 'lepaskan sematan versi yang dipertahankan di Riwayat' : null,
      p.layouts ? 'hapus beberapa tata letak tersimpan' : null,
      p.image ? 'hapus gambar denah' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} atau ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toUpperCase()}${listed.slice(1)}, lalu coba lagi.`
      : 'Kosongkan sebagian ruang di Penyimpanan & cadangan, lalu coba lagi.';
  },
  librarySaveAutosaveRoom:
    'Salinan ini tidak disimpan: salinan ini tidak akan menyisakan ruang untuk simpan otomatis, sehingga rumah yang sedang Anda edit akan berhenti tersimpan. {remedy}',
  librarySaveQuota: 'Tata letak tidak dapat disimpan — penyimpanan browser penuh. {remedy}',
  librarySaveBlocked: 'Tata letak tidak dapat disimpan — browser ini memblokir penyimpanan situs.',
  librarySaveUnknown: 'Tata letak tidak dapat disimpan — penyimpanan browser menolaknya.',

  trimmedOverCap: (p: MessageParams) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const capped = [
      items > 0 ? plural(items, { other: '{count} barang' }) : null,
      walls > 0 ? plural(walls, { other: '{count} dinding' }) : null,
      zones > 0 ? plural(zones, { other: '{count} zona' }) : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} dan ${capped[capped.length - 1]}` : capped[0];
    return `Rumah ini memuat lebih banyak daripada yang disimpan editor dalam satu lantai, sehingga ${what} tidak disertakan.`;
  },
  trimmedPorchDoors: (p: MessageParams) =>
    n(p) === 1 ? 'Pintu teras kedua tidak disertakan.' : `${n(p)} pintu teras tambahan tidak disertakan.`,
  trimmedWalls: (p: MessageParams) =>
    n(p) === 1
      ? 'Sebuah dinding tanpa panjang, atau dinding belakang teras kedua, tidak disertakan.'
      : `${n(p)} dinding tanpa panjang, atau yang mengulang dinding belakang teras, tidak disertakan.`,
  trimmedOriginalKept: 'Versi aslinya disimpan di Kelola → Tata letak tersimpan → Riwayat.',
  keptVersionEvicted: 'Sebuah versi yang dipertahankan, “{label}”, dihapus agar rumah Anda dapat disimpan.',
  keptVersionsUnreadableEvicted: 'Versi yang dipertahankan dan tidak dapat dibaca dihapus agar rumah Anda dapat disimpan.',
  downloadWithoutPlanImage:
    'File hanya menyebut gambar denahnya tanpa memuatnya: gambar itu tidak dapat dibaca dari penyimpanan browser ini. Rumahnya sendiri lengkap.',

  keepMissing: 'Titik pemulihan itu sudah tidak ada: titik itu dihapus untuk memberi ruang.',
  keepUnreadable: 'Titik pemulihan itu tidak dapat dibaca, sehingga tidak dapat dipertahankan.',
  keepFull: 'Sudah ada {limit} versi yang dipertahankan. Lepaskan sematan salah satunya terlebih dahulu.',
  keepTooBig: 'Tidak ada ruang untuk mempertahankan versi ini di samping versi lainnya. Lepaskan sematan salah satunya terlebih dahulu.',
  keepAutosaveRoom: 'Mempertahankan versi ini tidak akan menyisakan ruang untuk menyimpan rumah Anda. Kosongkan sebagian ruang di Penyimpanan & cadangan terlebih dahulu.',
  keepStorage: 'Versi ini tidak dapat dipertahankan: penyimpanan browser penuh atau diblokir.',
  keepAlready: 'Versi ini sudah dipertahankan.',

  tenantMain: 'Rumah yang terbuka',
  tenantLibrary: 'Tata letak tersimpan',
  tenantRestorePoints: 'Titik pemulihan',
  tenantKeptVersions: 'Versi yang dipertahankan',
  tenantRecovery: 'Salinan yang dipulihkan',
  tenantPasteboard: 'Rumah yang diterima',
  tenantCustomSets: 'Set kustom',
  tenantSettings: 'Pengaturan',
  tenantOther: 'Situs lain di alamat ini',
  tenantAlbum: 'Album foto',
  albumPhotos: (p) => plural(n(p), { other: '{count} foto' }, 'id'),
  albumApart: 'Disimpan di basis data browser ini, di luar ruang di atas. Cadangan tidak menyertakan foto.',
  sweptBlobs: (p) => plural(n(p), { other: 'Dihapus dari basis data: {count} gambar dan model yang tidak dipakai' }, 'id'),

  planImageGone:
    'Gambar denah sudah tidak ada di penyimpanan browser ini (browser mungkin telah menghapusnya). Pulihkan cadangan yang memuatnya, atau unggah lagi.',
  planImageUnreadable:
    'Gambar denah tidak dapat dibaca dari penyimpanan browser ini saat ini. Gambar tetap tersimpan bersama rumah: muat ulang untuk mencoba lagi.',

  shareTooLarge: 'Tautan ini jauh lebih besar daripada rumah mana pun, sehingga tidak dibuka.',
  shareNewerVersion: 'Tautan ini dibuat oleh versi aplikasi yang lebih baru, sehingga tidak dapat dibuka di sini. Muat ulang halaman untuk mendapatkan versi terbaru.',
  shareUnreadable: 'Tautan ini rusak atau tidak lengkap — mungkin terpotong saat disalin.',

  exportWithoutPlanImage:
    'File disimpan tanpa gambar denahnya, karena gambar itu tidak dapat dibaca dari penyimpanan browser ini. Muat ulang dan ekspor lagi.',

  blueprintFailed: 'Cetak biru tidak dapat digambar. Tutup beberapa tab, lalu coba lagi.',

  customSetDescription: (p: MessageParams) => `${n(p)} barang · set tersimpan`,

  soundEnable: 'Aktifkan suara',
  soundAddAmbience: 'Tambahkan suasana: hujan, langkah kaki, burung, dan pintu di JELAJAHI',
  soundMute: 'Bisukan suara dan suasana',
  fileTooLarge: 'File ini berukuran {size} MB, jauh lebih besar daripada tata letak rumah mana pun (batasnya {limit} MB), sehingga tidak dibuka.',
  fileNotLayout: 'File tata letak tidak valid: strukturnya tidak sesuai dengan skema yang diharapkan.',
};
