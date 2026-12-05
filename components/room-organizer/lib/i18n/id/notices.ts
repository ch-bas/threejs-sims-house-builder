import type { Translation } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  screenshotFailed: 'Tangkapan layar tidak dapat diekspor — gambar gagal dienkode.',
  glbFailed: 'Ekspor GLB gagal.',
  shareFileButton: 'Bagikan file',
  downloadFileButton: 'Unduh file',
  shareFileName: 'Bagikan rumah sebagai file',
  downloadFileName: 'Unduh rumah sebagai file',
  houseFileSent: 'File rumah terkirim.',
  tooLargeShareFile: 'Tata letak ini terlalu besar untuk tautan berbagi. Bagikan sebagai file saja.',
  tooLargeDownloadFile: 'Tata letak ini terlalu besar untuk tautan berbagi. Unduh sebagai file, lalu kirim file tersebut.',
  linkSent: 'Tautan berbagi terkirim.',
  linkSentPlanLeftOut: 'Tautan berbagi terkirim. Gambar denah tidak disertakan agar tautan tetap pendek; file tetap menyimpannya.',
  linkCopied: 'Tautan berbagi disalin ke papan klip.',
  linkCopiedPlanLeftOut:
    'Tautan berbagi disalin ke papan klip. Gambar denah tidak disertakan agar tautan tetap pendek; file tetap menyimpannya.',
  copyLink: 'Salin tautan berbagi ini:',
  shareAction: 'Bagikan',
  shareActionName: 'Bagikan tautan ini',
  importFailedBecause: 'Impor gagal: {reason}',
  importFailed: 'Tata letak gagal diimpor. Periksa format file.',

  replaceTitle: 'Ganti rumah Anda saat ini dengan {incoming}?',
  templateLabel: 'templat {name}',
  sellBackNote: ' Dengan anggaran ketat aktif, perabot dijual kembali seharga {rate}%.',
  sellBackNoteOff: ' Saat anggaran ketat nonaktif, perabot yang sudah ada sebelum dinonaktifkan tetap dijual kembali seharga {rate}%, dicatat untuk saat diaktifkan lagi.',
  replaceTitleNamed: 'Ganti rumah Anda saat ini dengan “{name}”?',
  replaceTitleNamedFrom: 'Ganti rumah Anda saat ini dengan “{name}” dari {time}?',
  replaceTitleRestorePoint: 'Ganti rumah Anda saat ini dengan titik pemulihan dari {time}?',
  replaceTitleRecovered: 'Ganti rumah Anda saat ini dengan salinan yang dipulihkan?',
  replaceTitleImported: 'Ganti rumah Anda saat ini dengan “{name}” yang diimpor?',
  replaceTitleTemplate: 'Ganti rumah Anda saat ini dengan templat {template}?',
  replaceTitleChallenge: 'Ganti rumah Anda saat ini dengan tantangan {challenge}?',
  replaceBody: 'Urungkan akan mengembalikannya, dan rumah ini disimpan di Kelola → Tata letak tersimpan → Riwayat.{note}',
  replaceBodyOpening: 'Rumah tersimpan Anda masih dibuka. Rumah itu disimpan di Kelola → Tata letak tersimpan → Riwayat.{note}',
  replaceConfirm: 'Ganti',

  templateSoldBack: 'Perabot yang diganti dijual kembali seharga {rate}%: {amount} dihapusbukukan.',
  templateBookedLater: 'Perabot yang diganti dijual kembali seharga {rate}%: {amount} dicatat untuk saat anggaran ketat aktif lagi.',
  challengeFundsNote: ' Tantangan ini membawa dananya sendiri, {funds}, dengan anggaran ketat aktif; dana rumah ini kembali bersamanya.',

  sharedHouseName: 'rumah yang dibagikan',
  keptTourCopy: 'Salinan “{name}” disimpan: rumah ini kini tersimpan di sini.',
  keptTourCopyAside:
    'Salinan “{name}” disimpan: rumah ini kini tersimpan di sini. Rumah Anda sebelumnya disimpan sebagai salinan yang dipulihkan di Kelola → Tata letak tersimpan → Riwayat.',

  openingHouseKept: 'Rumah tersimpan Anda masih dibuka, jadi salinannya disimpan di Kelola → Tata letak tersimpan → Riwayat.',
  editsWhileOpening: 'Rumah tersimpan Anda selesai dibuka, jadi perubahan selama pemuatan tidak disimpan.',
  noRoomToKeepYours:
    'Tidak ada ruang untuk menyimpan salinan rumah Anda sendiri terlebih dahulu, jadi tidak ada yang diubah. Kosongkan ruang di Kelola → Penyimpanan & cadangan (“Bangun rumah Anda sendiri” membuka rumah Anda), lalu buka tautan itu lagi.',
  copyNotSavedQuota:
    'Penyimpanan penuh: salinan tidak dapat disimpan, jadi tidak ada yang diubah. Kosongkan ruang di Kelola → Penyimpanan & cadangan, lalu buka tautan itu lagi.',
  copyNotSavedBlocked: 'Browser ini memblokir penyimpanan situs, jadi salinan tidak dapat disimpan di sini. Tidak ada yang diubah.',
  copyNotSavedUnknown: 'Salinan tidak dapat disimpan, jadi tidak ada yang diubah. Coba lagi sebentar lagi.',
  copyNotSavedNewer:
    'Versi editor yang lebih baru menyimpan rumah Anda, jadi versi ini tidak menggantinya. Pilih “Tetap simpan di sini” saat ditanya (atau di bawah status penyimpanan), lalu simpan salinannya lagi.',
  savedHouseUnreadable: 'Rumah tersimpan Anda tidak dapat dibuka, jadi salinannya disimpan di Kelola → Tata letak tersimpan → Riwayat.',
  openedWithoutPlan: 'Rumah dibuka tanpa denahnya. {reason}',
  sharedHouseCrashed: 'Rumah yang dibagikan mengalami galat dan tidak dapat ditampilkan, jadi rumah Anda sendiri yang dibuka.',
  sharedLinkTooLarge: 'Tautan berbagi ini jauh lebih besar dari rumah mana pun, jadi tidak dibuka. Rumah Anda sendiri tidak berubah.',
  shareFailedOwnUnchanged: '{reason} Rumah Anda sendiri tidak berubah.',

  updateNewer: 'Versi baru sudah siap',
  updateStale: 'Tab ini memakai versi lama',
  updateReload: 'Muat ulang',
  updateActionName: 'Muat ulang untuk membuka versi baru',
  updateNotSaved: 'Perubahan terakhir Anda belum disimpan, jadi halaman tidak dimuat ulang. Periksa status penyimpanan, lalu coba lagi.',
  updateNewerSaved:
    'Tab lain menyimpan versi rumah Anda yang lebih baru, jadi halaman tidak dimuat ulang. Pilih “Tetap simpan di sini”, atau muat ulang tab itu terlebih dahulu.',
  updateStuck: 'Versi baru tidak berjalan, jadi tidak ada yang diubah. Coba Muat ulang lagi sebentar lagi.',
  updateNotNow: 'Selesaikan pekerjaan Anda dulu, lalu muat ulang untuk memperbarui.',

  arMakerNotLoaded: 'Pembuat model AR tidak dapat dimuat. Periksa koneksi Anda dan coba lagi.',
  arModelFailed: 'Model AR rumah ini tidak dapat dibuat.',

  photoFailed: 'Foto tidak dapat disimpan — gambar gagal dienkode.',
  albumFullTitle: 'Album menyimpan {cap} foto untuk setiap rumah',
  albumFullBody: (p): string =>
    p.count === 1 ? 'Menyimpan foto ini akan menghapus foto terlama.' : `Menyimpan foto ini akan menghapus ${p.count} foto terlama.`,
  albumFullConfirm: 'Simpan dan hapus',
  albumFullKeepsFirst: 'Foto pertama rumah ini selalu disimpan, untuk “Sebelum / sesudah”.',

  setStorageFull: 'Set tidak dapat disimpan — penyimpanan browser penuh.',
  setSaved: '“{name}” disimpan ke Set perabot.',

  roomCopied: '{name} disalin: Tempel ruangan menaruhnya di lantai mana pun.',

  backupFailed: 'File cadangan tidak dapat ditulis. Tidak ada yang dicatat sebagai dicadangkan.',
  backupLeftOut: (p): string =>
    p.count === 1
      ? '1 tata letak tersimpan tidak dapat dibaca dan tidak ada di cadangan. Tata letak itu tetap ada di browser ini.'
      : `${p.count} tata letak tersimpan tidak dapat dibaca dan tidak ada di cadangan. Tata letak itu tetap ada di browser ini.`,
  backUp: 'Cadangkan',
  backUpName: 'Cadangkan semua rumah ke sebuah file',

  fileStillOpening: 'Sebuah file masih dibuka.',
  fileUnreadable: 'File itu tidak dapat dibaca.',

  engineFailed: 'Mesin 3D gagal dimuat.',
  noWebgl: 'WebGL tidak didukung di lingkungan Anda. Aktifkan akselerasi perangkat keras atau gunakan browser lain.',
  rendererFailed: 'Perender WebGL gagal diinisialisasi.',

  overBudgetPurchase: 'Pembelian {price} ini melebihi anggaran {budget}. Tetap tempatkan?',
  overBudgetRun: '{count} barang ini seharga {price} dan melebihi anggaran {budget}. Tetap pasang?',
  placeAnyway: 'Tetap tempatkan',
  layAnyway: 'Tetap pasang',
  surpriseReplaceTitle: 'Ganti perabot di lantai ini dengan tata letak kejutan?',
  surpriseReplaceBody: 'Dinding, tangga, dan taman tetap ada. Urungkan mengembalikan perabotnya.',
  surpriseMe: 'Beri kejutan',
  overBudgetSurprise: 'Kejutan seharga {price} ini melebihi anggaran {budget}. Tetap tempatkan?',
  surpriseHouseChanged: 'Rumah berubah saat Anda ditanya, jadi tidak ada yang diganti. Coba Beri kejutan lagi.',

  newerSaveTitle: 'Rumah ini terakhir disimpan oleh versi {stamp}, lebih baru dari versi ini ({current}).',
  newerSaveBody: 'Menyimpan di sini dapat menghilangkan detail yang hanya dikenal versi yang lebih baru.',
  newerSaveBodyReload:
    'Menyimpan di sini dapat menghilangkan detail yang hanya dikenal versi yang lebih baru. Versi baru sudah siap: memuat ulang halaman akan membukanya.',
  saveHereAnyway: 'Tetap simpan di sini',
  notNow: 'Nanti saja',
  newerLibraryNote:
    'Tata letak ini disimpan oleh versi yang lebih baru ({savedBy}) dari versi ini ({current}), jadi detail yang hanya dikenal versi itu mungkin hilang.',
};
