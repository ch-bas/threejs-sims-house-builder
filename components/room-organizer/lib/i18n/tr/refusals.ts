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
  collisionPorch: 'Evin dışında kalan sundurmada duruyor.',
  collisionStairwell: 'Merdiven boşluğunun üzerinde duruyor.',
  collisionPartition: 'Bir iç duvarın içinde duruyor.',
  collisionItem: '“{item}” eşyasıyla çakışıyor.',
  collisionAnotherItem: 'Başka bir eşyayla çakışıyor.',

  pocketInOuterWall: 'Gömme sürgülü kapı bir bölme duvarının içine kayar: onu bir iç duvara yerleştirin.',
  railPastEnd: 'Ahır tipi sürgülü kapının rayı duvarın ucunu aşar.',
  pocketPastEnd: 'Gömme sürgülü kapının cebi duvarın ucunu aşar.',
  railAcrossPorch: 'Ahır tipi sürgülü kapının rayı sundurmanın üzerinden geçer.',
  pocketAcrossPorch: 'Gömme sürgülü kapının cebi sundurmanın üzerinden geçer.',
  railAcrossItem: 'Ahır tipi sürgülü kapının rayı “{item}” eşyasının üzerinden geçer.',
  pocketAcrossItem: 'Gömme sürgülü kapının cebi “{item}” eşyasının üzerinden geçer.',
  railIntoWall: 'Ahır tipi sürgülü kapının rayı bir duvara çarpar.',
  pocketIntoWall: 'Gömme sürgülü kapının cebi bir duvara çarpar.',
  itemInRail: '“{item}” eşyası, ahır tipi sürgülü kapının rayının önünde kalır.',
  itemInPocket: '“{item}” eşyası, gömme sürgülü kapının cebinde kalır.',

  fundsPlainAmount: 'Bütçe düz bir tutar olmalı, örneğin {amount}',
  fundsUpTo: 'Bütçe en fazla {amount} olabilir',
  fundsStartAt: 'Bütçe en az {amount} olmalı',
  floorCloneOverBudget: '“{floor}” katını kopyalamak {amount} tutarında mobilya satın alır. {reason}',
  templateOverBudget: 'Bütçe aşıldı: “{template}” {price} tutuyor; bu ev geri satılınca kalan {left}',
  overBudget: 'Bütçe aşıldı: kalan {left}',

  doorSwingBlocked: (p: MessageParams) => `Kapının ${opens(p.how)} alanda eşya duruyor: ${String(p.names)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    `Bu eşya, ${Number(p.count) > 1 ? 'şu kapıların' : 'şu kapının'} ${opens(p.how)} alanda ${p.hung ? 'asılı' : 'duruyor'}: ${String(p.names)}.`,

  dormersOnL: 'Çatı pencereleri yalnızca dikdörtgen bir evin çatısına konabilir. Köşeyi kesmeden önce çatı pencerelerini kaldırın.',
  dormersNeedRectangle: 'Çatı pencereleri yalnızca dikdörtgen bir evin çatısına konabilir: Eklemek için köşe kesimini kapatın.',
  cutoutThroughEntrance: 'Bu köşe, içeri çekik girişi keser. Önce girişi taşıyın.',
  stairsInCorner: '“{item}” eşyası o köşede duruyor. Önce onu taşıyın.',
  noClearSpot: '“{item}” eşyası için boş yer kalmadı. Yer açın ya da önce onu kaldırın.',
  wouldLandOn: '“{item}” eşyası “{other}” eşyasının üzerine gelecek. Önce birini taşıyın.',
  lockedWouldMove: '“{item}” eşyası kilitli ve taşınması gerekecek. Önce kilidini açın.',
  cutoutWings: 'Köşe kesimi her kanatta {length} ev bırakmalıdır.',
  resizeWings: 'Evin, kesilen köşenin yanındaki her kanatta {length} bırakması gerekir.',

  groundNoteTooSmall: 'çok azı boş kalıyor',
  groundNoteOnHouse: 'ev onu örtüyor',
  groundNoteOnSteps: 'giriş basamakları onu örtüyor',
  groundNoteByNeighbour: 'orada komşu ev duruyor',
  groundNoteOffLot: 'arsanın dışına taşıyor (evin çevresinde {margin} m)',
  groundNoteOnPavement: 'kaldırımın üzerinde',
  groundTooSmall: 'Bahçe yüzeyi için çok küçük: her yönde en az 30 cm sürükleyin.',
  groundOnHouse: 'Bahçe yüzeyleri evin üzerine değil, çevresindeki arsaya döşenir.',
  groundOnSteps: 'Orası giriş basamakları: yüzeyi yanlarına döşeyin.',
  groundByNeighbour: 'Orada komşu ev duruyor.',
  groundOffLot: 'Bahçe yüzeyleri arsada, evden en fazla {margin} m uzakta kalır.',
  groundOnPavement: 'Kaldırım ön duvara kadar uzanıyor: döşenecek ön bahçe yok.',
  groundOnSurface: 'Bu, başka bir bahçe yüzeyiyle çakışıyor.',
  groundTooMany: 'Bir arsada en fazla {max} bahçe yüzeyi olabilir: önce birini kaldırın.',

  stampWallsThere: 'Bu duvarlar zaten var.',
  stampAcrossPorch: 'Bir oda sundurmanın üzerinden geçemez: orası evin dışında.',
  stampAcrossCorner: 'Bir oda köşenin üzerinden geçemez: orası evin dışında.',
  floorWallsFull: 'Bu katta daha fazla duvara yer yok.',

  noRoomHere: 'Orada kapalı bir oda yok.',
  roomWithHoles: 'İçinde merdiven boşluğu ya da başka bir oda olan oda henüz taşınamaz.',
  roomAgainstPorch: 'Sundurmaya ya da merdiven boşluğuna bitişik oda yerinde kalır.',
  stairsStayWithRoom: '“{item}” odayla birlikte taşınamaz: merdiveni ayrıca taşıyın.',
  lockedInRoom: '“{item}” kilitli: odayı taşımak için kilidini açın.',
  roomWontFit: 'Oda orada evin içine sığmaz.',
  roomOnPorch: 'Bir oda sundurmada ya da merdiven boşluğunun üzerinde duramaz.',
  roomOnZone: 'Oda “{zone}” bölgesinin üzerine gelecek.',
  copyOnItself: 'Kopya odanın kendisinin üzerine gelecek.',
  wallThroughRoom: 'Orada başka bir duvar odanın içinden geçer.',
  storeyWallsFull: 'Bu katta daha fazla duvara yer yok.',
  storeyItemsFull: 'Bu katta daha fazla eşyaya yer yok.',
  storeyZonesFull: 'Bu katta daha fazla bölgeye yer yok.',
  itemLeavesWall: '“{item}” orada duvarından ayrılır.',
  itemInOuterWall: '“{item}” orada bir dış duvara denk gelir.',
  itemOutsideHouse: '“{item}” orada evin dışında kalır.',
  zoneWontFit: '“{zone}” orada bölge olarak sığmaz.',
  itemWouldOverlap: '“{item}” orada bir şeyle çakışır.',
  decorOverOpening: '“{decor}”, “{opening}” eşyasının önüne gelecek.',
  noFreeSpot: 'Kopya için ne burada ne de yanında boş yer var.',
  noFreeSpotBecause: 'Kopya için ne burada ne de yanında boş yer var. {reason}',

  openingOnWallAxis: '“{item}” duvarıyla hizalı kalır: yalnızca ters çevrilebilir.',
  wallItemWontFit: '“{item}” artık o duvara sığmıyor: önce onu taşıyın.',
  wallBothWontFit: '“{first}” ve “{second}” artık o duvara birlikte sığmıyor: önce birini taşıyın.',
  wallDecorOverOpening: '“{decor}”, “{opening}” eşyasının önüne gelecek: önce birini taşıyın.',
  porchWallMoves: 'Sundurmanın arka duvarı girişle birlikte hareket eder.',
  wallTooShort: 'Bu, ayakta duramayacak kadar kısa bir duvar bırakır.',
  wallThroughPorch: 'Bir duvar sundurmadan geçemez: orası evin dışında.',
  wallThroughCorner: 'Bir duvar köşeden geçemez: orası evin dışında.',
  wallOnWall: 'Bu, bir duvarı başka bir duvarın üzerine koyar.',
  wallPastOutside: 'Buradan çizilen {length} uzunluğundaki duvar dış duvarın dışına taşıyor.',
  porchWallGoes: 'Sundurmanın arka duvarı girişle birliktedir: bunun yerine girişi kaldırın.',

  entranceTooNarrow: 'Giriş nişi bu ön duvara sığmıyor — evi genişletin.',
  entranceTooShallow: 'Giriş nişi bu eve sığmıyor — evi derinleştirin.',
  entranceNoStreetStorey: 'Sokak seviyesinde kat yok — sokağı alçaltın ya da üstüne bir kat ekleyin.',
  entranceTooLow: 'Sokak seviyesindeki kat sundurma için çok alçak.',
  entranceCutoutClash: 'Giriş nişi evin kesik köşesine çarpıyor — onu duvar boyunca kaydırın.',

  gardenOnGround: 'Bahçe eşyaları zemin kata konur',
  closeDialogFirst: 'Önce açık pencereyi kapatın, sonra dosyayı yeniden deneyin.',
  backupTooLarge: 'Bu yedek burada açılamayacak kadar büyük ({size} MB; yedekler en fazla {limit} MB olabilir).',
  dropOneFile: 'Bir seferde tek dosya bırakın.',
  openOneFile: 'Bir seferde tek dosya açın.',
  dropNotHouseFile: '“{file}” bir ev dosyası değil. Bir .json ev ya da yedek dosyası bırakın.',
  openNotHouseFile: '“{file}” bir ev dosyası değil. Bir .json ev ya da yedek dosyası açın.',
  notWhileExploring: 'Keşfederken olmaz — evi değiştirmek için TASARLA ya da DÖŞE moduna geçin',
  notWhileTouring: 'Paylaşılan bir ev — düzenlemek için bir kopyasını saklayın',

  zoneOnPorch: 'Sundurma evin dışında, bu yüzden bölge olamaz.',
  zoneInCorner: 'O köşe evin dışında, bu yüzden bölge olamaz.',

  dimensionsFull: 'Bir katta en fazla {max} sabitlenmiş ölçü olabilir: önce birini kaldırın.',
  dimensionCantPin: 'Bu ölçü sabitlenemez.',
  dimensionPinned: 'Planda {length} sabitlendi',
  dimensionUnpinned: 'Ölçünün sabitlemesi kaldırıldı.',

  runLabel: '{length} · {count} × {item}',
  runBlocked: '“{item}” yolu kapatıyor',
};
