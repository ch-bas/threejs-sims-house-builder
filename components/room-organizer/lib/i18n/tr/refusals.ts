import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** Kapıların nasıl açıldığı, sıfat-fiil olarak. */
const OPENS: Readonly<Record<string, string>> = {
  swing: 'açıldığı',
  slide: 'kaydığı',
  fold: 'katlandığı',
  lift: 'kalktığı',
  mixed: 'açıldığı',
};

function opens(how: MessageParams[string] | undefined): string {
  return OPENS[String(how)] ?? OPENS.mixed!;
}

export const refusals: Translation<typeof en> = {
  collisionBounds: 'Bir kısmı odanın dışında.',
  collisionBuilding: 'Bahçe eşyaları evin dışına konur.',
  collisionPorch: 'Evin dışında kalan giriş sahanlığında duruyor.',
  collisionStairwell: 'Merdiven boşluğunun üzerinde duruyor.',
  collisionPartition: 'Bir iç duvarın içinde duruyor.',
  collisionItem: '“{item}” eşyasıyla çakışıyor.',
  collisionAnotherItem: 'Başka bir eşyayla çakışıyor.',

  pocketInOuterWall: 'Gömme sürgülü kapı bir bölme duvarın içine kayar: onu bir iç duvara koy.',
  railPastEnd: 'Ahır tipi sürgülü kapının rayı duvarın ucunu aşar.',
  pocketPastEnd: 'Gömme sürgülü kapının cebi duvarın ucunu aşar.',
  railAcrossPorch: 'Ahır tipi sürgülü kapının rayı giriş sahanlığının üzerinden geçer.',
  pocketAcrossPorch: 'Gömme sürgülü kapının cebi giriş sahanlığının üzerinden geçer.',
  railAcrossItem: 'Ahır tipi sürgülü kapının rayı “{item}” eşyasının üzerinden geçer.',
  pocketAcrossItem: 'Gömme sürgülü kapının cebi “{item}” eşyasının üzerinden geçer.',
  railIntoWall: 'Ahır tipi sürgülü kapının rayı bir duvara çarpar.',
  pocketIntoWall: 'Gömme sürgülü kapının cebi bir duvara çarpar.',
  itemInRail: '“{item}” eşyası, ahır tipi sürgülü kapının rayının önünde kalır.',
  itemInPocket: '“{item}” eşyası, gömme sürgülü kapının cebinde kalır.',

  fundsPlainAmount: 'Bütçe için düz bir tutar gir, örneğin {amount}',
  fundsUpTo: 'Bütçe en fazla {amount} olabilir',
  fundsStartAt: 'Bütçe en az {amount} olabilir',
  floorCloneOverBudget: '“{floor}” katını kopyalamak {amount} tutarında mobilya satın alır. {reason}',
  templateOverBudget: 'Bütçe aşıldı: {template} için fiyat {price}; bu ev geri satılınca kalan tutar {left}',
  overBudget: 'Bütçe aşıldı: kalan {left}',

  doorSwingBlocked: (p: MessageParams) => `Kapının ${opens(p.how)} alanda eşya duruyor: ${String(p.names)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    `Bu eşya, ${Number(p.count) > 1 ? 'şu kapıların' : 'şu kapının'} ${opens(p.how)} alanda ${p.hung ? 'asılı' : 'duruyor'}: ${String(p.names)}.`,
  namesAnd: '{first} ve {last}',

  pitchedRoofOnL: 'Beşik ya da kırma çatı henüz L biçimli bir evi örtemez. Önce düz çatı ya da çatısız seç.',
  pitchedOverCutout: 'Beşik ya da kırma çatı henüz L biçimli bir evi örtemez. Önce köşe kesimini kaldır.',
  cutoutThroughEntrance: 'Bu köşe, içeri çekik girişi keser. Önce girişi taşı.',
  stairsInCorner: '“{item}” eşyası o köşede duruyor. Önce onu taşı.',
  noClearSpot: '“{item}” eşyası için boş yer kalmadı. Yer aç ya da önce onu kaldır.',
  wouldLandOn: '“{item}” eşyası “{other}” eşyasının üzerine düşer. Önce birini taşı.',
  lockedWouldMove: '“{item}” eşyası kilitli ve taşınması gerekir. Önce kilidini aç.',
  cutoutWings: 'Köşe kesimi her kanatta {length} ev bırakmalı.',
  resizeWings: 'Ev, kesik köşesinin yanındaki her kanatta {length} korumalı.',

  groundNoteTooSmall: 'çok azı boş kalıyor',
  groundNoteOnHouse: 'ev onu örtüyor',
  groundNoteOnSteps: 'giriş basamakları onu örtüyor',
  groundNoteByNeighbour: 'orada komşu ev duruyor',
  groundNoteOffLot: 'arsanın dışına taşıyor (evin çevresinde {margin} m)',
  groundNoteOnPavement: 'kaldırımın üzerinde',
  groundTooSmall: 'Bahçe zemini için çok küçük: her yönde en az 30 cm sürükle.',
  groundOnHouse: 'Bahçe zeminleri evin üzerine değil, çevresindeki arsaya konur.',
  groundOnSteps: 'Orası giriş basamakları: zemini yanlarına döşe.',
  groundByNeighbour: 'Orada komşu ev duruyor.',
  groundOffLot: 'Bahçe zeminleri arsada, evden en fazla {margin} m uzakta kalır.',
  groundOnPavement: 'Kaldırım ön duvara kadar uzanıyor: döşenecek ön bahçe yok.',
  groundOnSurface: 'Bu, başka bir bahçe zeminiyle çakışıyor.',
  groundTooMany: 'Bir arsada en fazla {max} bahçe zemini olabilir: önce birini kaldır.',

  stampWallsThere: 'Bu duvarlar zaten var.',
  stampAcrossPorch: 'Bir oda giriş sahanlığının üzerinden geçemez: orası evin dışında.',
  stampAcrossCorner: 'Bir oda köşenin üzerinden geçemez: orası evin dışında.',
  floorWallsFull: 'Bu katta daha fazla duvara yer yok.',

  noRoomHere: 'Orada kapalı bir oda yok.',
  roomWithHoles: 'İçinde merdiven boşluğu ya da başka bir oda olan oda henüz taşınamaz.',
  roomAgainstPorch: 'Giriş sahanlığına ya da merdiven boşluğuna bitişik oda yerinde kalır.',
  stairsStayWithRoom: '“{item}” odayla birlikte taşınamaz: merdiveni ayrıca taşı.',
  lockedInRoom: '“{item}” kilitli: odayı taşımak için kilidini aç.',
  roomWontFit: 'Oda orada evin içine sığmaz.',
  roomOnPorch: 'Bir oda giriş sahanlığında ya da merdiven boşluğunun üzerinde duramaz.',
  roomOnZone: 'Oda “{zone}” alanının üzerine düşer.',
  copyOnItself: 'Kopya odanın kendisinin üzerine düşer.',
  wallThroughRoom: 'Orada başka bir duvar odanın içinden geçer.',
  storeyWallsFull: 'Bu katta daha fazla duvara yer yok.',
  storeyItemsFull: 'Bu katta daha fazla eşyaya yer yok.',
  storeyZonesFull: 'Bu katta daha fazla alana yer yok.',
  itemLeavesWall: '“{item}” orada duvarından ayrılır.',
  itemInOuterWall: '“{item}” orada bir dış duvara denk gelir.',
  itemOutsideHouse: '“{item}” orada evin dışında kalır.',
  zoneWontFit: '“{zone}” orada alan olarak sığmaz.',
  itemWouldOverlap: '“{item}” orada bir şeyle çakışır.',
  decorOverOpening: '“{decor}”, “{opening}” eşyasının önüne gelir.',
  noFreeSpot: 'Kopya için ne burada ne de yanında boş yer var.',
  noFreeSpotBecause: 'Kopya için ne burada ne de yanında boş yer var. {reason}',

  wallItemWontFit: '“{item}” artık o duvara sığmaz: önce onu taşı.',
  wallBothWontFit: '“{first}” ve “{second}” artık o duvara birlikte sığmaz: önce birini taşı.',
  wallDecorOverOpening: '“{decor}”, “{opening}” eşyasının önüne gelir: önce birini taşı.',
  porchWallMoves: 'Giriş sahanlığının arka duvarı girişle birlikte hareket eder.',
  wallTooShort: 'Bu, ayakta duramayacak kadar kısa bir duvar bırakır.',
  wallThroughPorch: 'Bir duvar giriş sahanlığından geçemez: orası evin dışında.',
  wallThroughCorner: 'Bir duvar köşeden geçemez: orası evin dışında.',
  wallOnWall: 'Bu, bir duvarı başka bir duvarın üzerine koyar.',
  wallPastOutside: 'Buradan başlayan {length} uzunluğundaki duvar dış duvarı aşar.',
  porchWallGoes: 'Giriş sahanlığının arka duvarı girişe aittir: bunun yerine girişi kaldır.',

  entranceTooNarrow: 'Giriş nişi bu ön duvara sığmıyor — evi genişlet.',
  entranceTooShallow: 'Giriş nişi bu eve sığmıyor — evi derinleştir.',
  entranceNoStreetStorey: 'Sokak seviyesinde kat yok — sokağı alçalt ya da üstüne bir kat ekle.',
  entranceTooLow: 'Sokak seviyesindeki kat giriş sahanlığı için çok alçak.',
  entranceCutoutClash: 'Giriş nişi evin kesik köşesine çarpıyor — onu duvar boyunca kaydır.',

  gardenOnGround: 'Bahçe eşyaları zemin kata konur',
  closeDialogFirst: 'Önce açık pencereyi kapat, sonra dosyayı yeniden dene.',
  dropOneFile: 'Bir seferde tek dosya bırak.',
  openOneFile: 'Bir seferde tek dosya aç.',
  dropNotHouseFile: '“{file}” bir ev dosyası değil. Bir .json ev ya da yedek dosyası bırak.',
  openNotHouseFile: '“{file}” bir ev dosyası değil. Bir .json ev ya da yedek dosyası aç.',
  notWhileExploring: 'Keşfederken olmaz — evi değiştirmek için DESIGN ya da FURNISH moduna geç',
  notWhileTouring: 'Paylaşılan bir ev — düzenlemek için bir kopyasını sakla',

  zoneOnPorch: 'Giriş sahanlığı evin dışında, bu yüzden alan olamaz.',
  zoneInCorner: 'O köşe evin dışında, bu yüzden alan olamaz.',

  dimensionsFull: 'Bir katta en fazla {max} sabitlenmiş ölçü olabilir: önce birini kaldır.',
  dimensionCantPin: 'Bu ölçü sabitlenemez.',
  dimensionPinned: 'Planda {length} sabitlendi',
  dimensionUnpinned: 'Ölçünün sabitlemesi kaldırıldı.',

  runLabel: '{length} · {count} × {item}',
  runBlocked: '“{item}” yolu kapatıyor',
};
