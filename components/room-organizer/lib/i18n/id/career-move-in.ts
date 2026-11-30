import { fill, plural } from '../core';
import type { MessageParams, Translation } from '../core';
import type { careerMoveIn as en } from '../en/career-move-in';

/** Room types in a sentence (lib/room-score RoomType): "di dapur", "ke ruang keluarga". */
const ROOMS: Readonly<Record<string, string>> = {
  bathroom: 'kamar mandi',
  kitchen: 'dapur',
  bedroom: 'kamar tidur',
  living: 'ruang keluarga',
  dining: 'ruang makan',
  study: 'ruang kerja',
};

const room = (p: MessageParams): string => ROOMS[String(p.room)] ?? String(p.room);

/**
 * The move-in day and the house critic (#1023, #1024): each finding's reason
 * on the rating card (`<kind>`), the line a resident says when it meets it
 * (`<kind>Say`), the card itself and the wishes' names. Slots: {resident}
 * a name, {metres} a formatted length, {item} an item's name, {room} a room
 * type, {count}/{minutes}/{seats}/{people} numbers.
 */
export const careerMoveIn: Translation<typeof en> = {
  // The critic's findings.
  longWalkToToilet: 'Jarak {metres} dari tempat tidur ke toilet',
  longWalkToToiletSay: 'Jauh sekali ke toilet kalau malam!',
  toiletNearBeds: 'Toilet dekat dengan setiap tempat tidur',
  toiletNearBedsSay: 'Praktis, toiletnya dekat sekali.',
  kitchenFarFromTable: 'Makanan harus dibawa {metres} dari kompor ke meja',
  kitchenFarFromTableSay: 'Makanannya keburu dingin sebelum sampai di meja.',
  kitchenNearTable: 'Meja makan tepat di samping dapur',
  kitchenNearTableSay: 'Senang sekali mejanya dekat dapur.',
  seatFacesTv: 'Ada tempat duduk nyaman menghadap TV',
  seatFacesTvSay: 'Tempat yang pas untuk nonton TV.',
  tvNoSeat: 'Tidak ada tempat duduk yang menghadap TV',
  tvNoSeatSay: 'Terus, saya harus duduk di mana untuk nonton?',
  worktopShort: 'Hanya ada {metres} meja dapur',
  worktopShortSay: 'Dapurnya sempit sekali!',
  worktopGenerous: 'Meja dapur sepanjang {metres} untuk memasak',
  worktopGenerousSay: 'Leluasa sekali untuk memasak!',
  darkRoom: (p: MessageParams) => `Tidak ada jendela di ${room(p)}`,
  darkRoomSay: 'Gelap sekali di sini.',
  brightRoom: (p: MessageParams) => `Cahaya alami yang indah di ${room(p)}`,
  brightRoomSay: 'Terang dan nyaman di sini.',
  bedroomOffLiving: (p: MessageParams) => `Kamar tidur langsung terbuka ke ${room(p)}`,
  bedroomOffLivingSay: 'Semua orang bisa melihat ke dalam kamar tidur.',
  privateBedrooms: 'Setiap kamar tidur punya privasi',
  privateBedroomsSay: 'Tenang dan privat di sini.',
  bathroomOffLiving: (p: MessageParams) => `Kamar mandi terbuka ke ${room(p)}`,
  bathroomOffLivingSay: 'Pintu kamar mandinya langsung menghadap semua orang!',
  doorsClash: 'Dua pintu saling berbenturan saat dibuka',
  doorsClashSay: 'Pintu-pintu ini terus saja bertabrakan.',
  doorBlocked: 'Ada perabot di jalur ayunan pintu',
  doorBlockedSay: 'Pintu ini tidak bisa terbuka dengan benar.',
  deadEndCorridor: 'Lorong sepanjang {metres} tidak menuju ke mana pun',
  deadEndCorridorSay: 'Lorong ini sebenarnya untuk apa?',
  crampedRoom: (p: MessageParams) => `Terlalu banyak perabot di ${room(p)}`,
  crampedRoomSay: 'Saya hampir tidak bisa bergerak di sini.',
  unreachableSpot: 'Tidak terjangkau oleh siapa pun: {item}',
  unreachableSpotSay: 'Bagaimana caranya ke sana?',
  storeyCutOff: 'Tidak ada tangga ke salah satu lantai',
  storeyCutOffSay: 'Bagaimana kita naik ke atas?',
  noToiletOnFloor: 'Tidak ada toilet di lantai yang memiliki kamar tidur',
  noToiletOnFloorSay: 'Di atas sini tidak ada toilet?',
  noTable: 'Tidak ada meja untuk makan',
  noTableSay: 'Kita makan di mana?',
  tableTooSmall: (p: MessageParams) =>
    fill(plural(Number(p.people), { other: 'Meja hanya menampung {seats} dari {people} orang' }, 'id'), p),
  tableTooSmallSay: 'Kita tidak muat semua di meja.',
  tableSeatsEveryone: 'Meja menampung semua orang',
  tableSeatsEveryoneSay: 'Ada tempat di meja untuk kita semua.',

  noToilet: 'Tidak ada toilet sama sekali di rumah ini',
  noToiletSay: 'Tunggu, toiletnya di mana?',
  openToilet: 'Toilet tidak punya ruangan sendiri',
  openToiletSay: 'Toilet di tempat terbuka? Yang benar saja?',
  noFrontDoor: 'Tidak ada pintu masuk dari luar',
  noFrontDoorSay: 'Lalu kita masuknya lewat mana?',
  bedInOpenSpace: 'Ada tempat tidur di area dapur',
  bedInOpenSpaceSay: 'Tidur di sebelah kulkas…',

  // What the day found.
  ateAtTable: 'Semua orang makan di meja',
  ateStanding: (p: MessageParams) => fill(plural(Number(p.count), { other: '{count} kali makan sambil berdiri' }, 'id'), p),
  ateStandingSay: 'Makan sambil berdiri lagi…',
  queuedBathroom: '{resident} mengantre {minutes} menit untuk kamar mandi',
  queuedBathroomSay: 'Kapan sih ada yang keluar dari kamar mandi itu?',
  noBathroomQueue: 'Tidak ada yang perlu mengantre untuk kamar mandi',
  longTrip: '{resident} berjalan {metres} hanya untuk satu hal: {item}',
  everyoneHasBed: 'Semua orang punya tempat tidur',
  sleptOnSofa: '{resident} tidur di sofa',
  sleptOnFloor: '{resident} tidur di lantai',
  couldNotEat: 'Tidak ada apa pun untuk memasak atau makan',
  couldNotWash: 'Tidak ada tempat untuk mandi',
  nothingToDo: 'Tidak ada kegiatan sepanjang hari',
  stairsForAvoider: (p: MessageParams) =>
    fill(plural(Number(p.count), { other: '{resident} terpaksa naik tangga {count} kali, padahal tidak suka' }, 'id'), p),
  enjoyedGarden: '{resident} senang sekali dengan tamannya',
  noGarden: '{resident} merindukan taman',
  workedAtDesk: '{resident} bekerja di meja kerja yang layak',
  noDesk: '{resident} tidak punya meja untuk bekerja',
  kidsPlayed: 'Anak-anak menemukan banyak hal untuk dimainkan',

  // The rating card.
  title: 'Hari pindahan',
  starsLabel: (p: MessageParams) => fill(plural(Number(p.stars), { other: 'Dinilai {stars} dari 3 bintang' }, 'id'), p),
  score: 'Skor {score} dari 100',
  feedback: 'Masukan klien',
  loved: 'Yang mereka sukai',
  bothered: 'Yang mengganggu mereka',
  wishes: 'Keinginan',
  wishMet: 'Terpenuhi',
  wishMissed: 'Tidak terpenuhi',
  fee: 'Honor ({stars} dari 3 bintang)',
  bonus: 'Bonus untuk sisa uang',
  paid: 'Dibayar',
  refused: 'Klien menolak rumah ini: rumah ini tidak layak huni, jadi tidak ada yang dibayar.',
  continue: 'Lanjutkan',
  residentFallback: 'Penghuni {n}',
  /** A reason with no name of its own, said by a resident: "Ayu: …". */
  saidBy: '{resident}: “{line}”',

  // The wishes' names (WishId).
  wishKitchenWithWorktop: 'Dapur dengan meja dapur yang memadai',
  wishHomeOffice: 'Ruang kerja di rumah',
  wishNoStairsNeeded: 'Semuanya tanpa naik tangga',
  wishKidsShareBedroom: 'Anak-anak berbagi kamar tidur',
  wishTableSeatsEveryone: 'Meja yang menampung semua orang',
  wishGardenSeat: 'Tempat duduk di taman',
  wishBathroomEveryFloor: 'Kamar mandi di setiap lantai',
  wishBedroomAwayFromLiving: 'Kamar tidur jauh dari ruang keluarga',
  wishReadingCorner: 'Sudut baca',
  wishMusicCorner: 'Sudut musik',
  wishBrightRooms: 'Ruangan yang terang',
  wishUnderBudget: 'Tidak melebihi anggaran',
};
