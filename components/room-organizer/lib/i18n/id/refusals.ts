import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** Cara pintu membuka (Bahasa Indonesia tidak membedakan tunggal dan jamak). */
const OPENS: Readonly<Record<string, string>> = {
  swing: 'berayun terbuka',
  slide: 'bergeser terbuka',
  fold: 'terlipat terbuka',
  lift: 'terangkat terbuka',
  mixed: 'terbuka',
};

function opens(how: MessageParams[string] | undefined): string {
  return OPENS[String(how)] ?? OPENS.mixed!;
}

export const refusals: Translation<typeof en> = {
  collisionBounds: 'Sebagian barang berada di luar ruangan.',
  collisionBuilding: 'Barang luar ruangan ditempatkan di luar rumah.',
  collisionPorch: 'Barang berdiri di teras, yang berada di luar rumah.',
  collisionStairwell: 'Barang berdiri di atas lubang tangga.',
  collisionPartition: 'Barang berdiri di dalam sekat.',
  collisionItem: 'Barang bertumpang tindih dengan {item}.',
  collisionAnotherItem: 'Barang bertumpang tindih dengan barang lain.',

  pocketInOuterWall: 'Pintu geser tanam masuk ke dalam sekat: pasang di dinding dalam.',
  railPastEnd: 'Rel pintu lumbung akan melewati ujung dinding.',
  pocketPastEnd: 'Rongga pintu geser tanam akan melewati ujung dinding.',
  railAcrossPorch: 'Rel pintu lumbung akan melintasi teras.',
  pocketAcrossPorch: 'Rongga pintu geser tanam akan melintasi teras.',
  railAcrossItem: 'Rel pintu lumbung akan melintasi {item}.',
  pocketAcrossItem: 'Rongga pintu geser tanam akan melintasi {item}.',
  railIntoWall: 'Rel pintu lumbung akan menabrak dinding.',
  pocketIntoWall: 'Rongga pintu geser tanam akan menabrak dinding.',
  itemInRail: '{item} akan berdiri di rel pintu lumbung.',
  itemInPocket: '{item} akan berdiri di rongga pintu geser tanam.',

  fundsPlainAmount: 'Dana hanya menerima jumlah biasa, seperti {amount}',
  fundsUpTo: 'Dana paling tinggi {amount}',
  fundsStartAt: 'Dana paling rendah {amount}',
  floorCloneOverBudget: 'Menggandakan {floor} membeli perabot senilai {amount}. {reason}',
  templateOverBudget: 'Melebihi anggaran: {template} berharga {price}, dan sisa {left} setelah rumah ini dijual kembali',
  overBudget: 'Melebihi anggaran: sisa {left}',

  doorSwingBlocked: (p: MessageParams) => `${String(p.names)} berdiri di tempat pintu ini ${opens(p.how)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    `Barang ini ${p.hung ? 'tergantung' : 'berdiri'} di tempat ${String(p.names)} ${opens(p.how)}.`,

  dormersOnL: 'Dormer hanya dapat dipasang di atap rumah persegi panjang. Hapus dormer sebelum memotong sudut.',
  dormersNeedRectangle: 'Dormer hanya dapat dipasang di atap rumah persegi panjang: isi kembali potongan sudut untuk menambahkannya.',
  cutoutThroughEntrance: 'Sudut itu akan memotong pintu masuk yang menjorok ke dalam. Pindahkan pintu masuk terlebih dahulu.',
  stairsInCorner: '{item} berdiri di sudut itu. Pindahkan terlebih dahulu.',
  noClearSpot: 'Tidak ada lagi tempat kosong untuk {item}. Sediakan ruang atau hapus terlebih dahulu.',
  wouldLandOn: '{item} akan mendarat di atas {other}. Pindahkan salah satunya terlebih dahulu.',
  lockedWouldMove: '{item} terkunci dan harus dipindahkan. Buka kuncinya terlebih dahulu.',
  cutoutWings: 'Potongan sudut harus menyisakan {length} rumah di setiap sayap.',
  resizeWings: 'Rumah harus menyisakan {length} di setiap sayap di samping sudut yang dipotong.',

  groundNoteTooSmall: 'bagian yang tersisa kosong terlalu sedikit',
  groundNoteOnHouse: 'rumah menutupinya',
  groundNoteOnSteps: 'tangga teras menutupinya',
  groundNoteByNeighbour: 'rumah tetangga berdiri di sana',
  groundNoteOffLot: 'permukaan melewati batas lahan, {margin} m di sekeliling rumah',
  groundNoteOnPavement: 'permukaan berada di trotoar',
  groundTooSmall: 'Terlalu kecil untuk permukaan taman: seret setidaknya 30 cm ke setiap arah.',
  groundOnHouse: 'Permukaan taman ditempatkan di lahan sekitar rumah, bukan di atas rumah.',
  groundOnSteps: 'Itu tangga teras: letakkan permukaan di sampingnya.',
  groundByNeighbour: 'Rumah tetangga berdiri di sana.',
  groundOffLot: 'Permukaan taman harus tetap di lahan, dalam jarak {margin} m dari rumah.',
  groundOnPavement: 'Trotoar membentang sampai dinding depan: tidak ada taman depan untuk meletakkannya.',
  groundOnSurface: 'Itu bertumpang tindih dengan permukaan taman lain.',
  groundTooMany: 'Satu lahan memuat paling banyak {max} permukaan taman: hapus salah satunya terlebih dahulu.',

  stampWallsThere: 'Dinding-dinding itu sudah ada.',
  stampAcrossPorch: 'Ruangan tidak dapat melintasi teras: teras berada di luar rumah.',
  stampAcrossCorner: 'Ruangan tidak dapat melintasi sudut: sudut itu berada di luar rumah.',
  floorWallsFull: 'Lantai ini sudah memuat dinding sebanyak yang dapat ditampungnya.',

  noRoomHere: 'Tidak ada ruangan tertutup di sana.',
  roomWithHoles: 'Ruangan yang di dalamnya ada lubang tangga atau ruangan lain belum dapat dipindahkan.',
  roomAgainstPorch: 'Ruangan yang menempel pada teras atau lubang tangga tetap di tempatnya.',
  stairsStayWithRoom: '{item} tidak dapat dipindahkan bersama ruangan: pindahkan tangga secara terpisah.',
  lockedInRoom: '{item} terkunci: buka kuncinya untuk memindahkan ruangan.',
  roomWontFit: 'Ruangan tidak akan muat di dalam rumah di sana.',
  roomOnPorch: 'Ruangan tidak dapat berada di teras atau di atas lubang tangga.',
  roomOnZone: 'Ruangan akan mendarat di atas {zone}.',
  copyOnItself: 'Salinan akan mendarat di atas ruangan itu sendiri.',
  wallThroughRoom: 'Dinding lain akan melintasi ruangan di sana.',
  storeyWallsFull: 'Lantai ini sudah memuat dinding sebanyak yang dapat ditampungnya.',
  storeyItemsFull: 'Lantai ini sudah memuat barang sebanyak yang dapat ditampungnya.',
  storeyZonesFull: 'Lantai ini sudah memuat zona sebanyak yang dapat ditampungnya.',
  itemLeavesWall: '{item} akan terlepas dari dindingnya di sana.',
  itemInOuterWall: '{item} akan berakhir di dalam dinding luar di sana.',
  itemOutsideHouse: '{item} akan berakhir di luar rumah di sana.',
  zoneWontFit: '{zone} tidak akan muat di sana sebagai zona.',
  itemWouldOverlap: '{item} akan bertumpang tindih dengan sesuatu di sana.',
  decorOverOpening: '{decor} akan berakhir di atas {opening}.',
  noFreeSpot: 'Tidak ada tempat kosong untuk salinan di sini atau di sampingnya.',
  noFreeSpotBecause: 'Tidak ada tempat kosong untuk salinan di sini atau di sampingnya. {reason}',

  openingOnWallAxis: '{item} tetap sejajar dengan dindingnya: barang ini hanya dapat diputar balik.',
  wallItemWontFit: '{item} tidak akan muat lagi di dinding itu: pindahkan terlebih dahulu.',
  wallBothWontFit: '{first} dan {second} tidak akan muat bersama lagi di dinding itu: pindahkan salah satunya terlebih dahulu.',
  wallDecorOverOpening: '{decor} akan berakhir di atas {opening}: pindahkan salah satunya terlebih dahulu.',
  porchWallMoves: 'Dinding belakang teras ikut berpindah bersama pintu masuk.',
  wallTooShort: 'Itu akan menyisakan dinding yang terlalu pendek untuk berdiri.',
  wallThroughPorch: 'Dinding tidak dapat melintasi teras: teras berada di luar rumah.',
  wallThroughCorner: 'Dinding tidak dapat melintasi sudut: sudut itu berada di luar rumah.',
  wallOnWall: 'Itu akan menempatkan satu dinding di atas dinding lain.',
  wallPastOutside: 'Dinding sepanjang {length} dari sini melewati dinding luar.',
  porchWallGoes: 'Dinding belakang teras ikut bersama pintu masuk: hapus pintu masuknya saja.',

  entranceTooNarrow: 'Ceruk tidak muat di dinding depan ini — lebarkan rumah.',
  entranceTooShallow: 'Ceruk tidak muat di rumah ini — perdalam rumah.',
  entranceNoStreetStorey: 'Tidak ada lantai setinggi jalan — turunkan jalan atau tambahkan lantai di atasnya.',
  entranceTooLow: 'Lantai setinggi jalan terlalu rendah untuk teras.',
  entranceCutoutClash: 'Ceruk menabrak potongan sudut rumah — geser ceruk di sepanjang dinding.',

  gardenOnGround: 'Barang taman ditempatkan di lantai dasar',
  closeDialogFirst: 'Tutup dialog yang terbuka terlebih dahulu, lalu coba file itu lagi.',
  backupTooLarge: 'Cadangan ini terlalu besar untuk dibuka di sini ({size} MB; cadangan dapat dibuka hingga {limit} MB).',
  dropOneFile: 'Lepaskan satu file setiap kali.',
  openOneFile: 'Buka satu file setiap kali.',
  dropNotHouseFile: '“{file}” bukan file rumah. Lepaskan file rumah atau cadangan .json.',
  openNotHouseFile: '“{file}” bukan file rumah. Buka file rumah atau cadangan .json.',
  notWhileExploring: 'Tidak bisa saat menjelajah — beralih ke RANCANG atau ISI PERABOT untuk mengubah rumah',
  notWhileTouring: 'Rumah yang dibagikan — pilih “Simpan salinan” untuk mengeditnya',

  zoneOnPorch: 'Teras berada di luar rumah, sehingga tidak dapat menjadi zona.',
  zoneInCorner: 'Sudut itu berada di luar rumah, sehingga tidak dapat menjadi zona.',

  dimensionsFull: 'Satu lantai menyimpan paling banyak {max} dimensi yang disematkan: lepaskan salah satunya terlebih dahulu.',
  dimensionCantPin: 'Pengukuran itu tidak dapat disematkan.',
  dimensionPinned: '{length} disematkan di denah',
  dimensionUnpinned: 'Sematan dimensi dilepas.',

  runLabel: '{length} · {count} × {item}',
  runBlocked: '{item} menghalangi',
};
