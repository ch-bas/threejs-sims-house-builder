import type { MessageParams, Translation } from '../core';
import type { editor as en } from '../en/editor';

/** Accusative object: “Kanepe” öğesini, or 3 öğeyi. */
const whatAcc = (p: MessageParams): string => (p.item !== undefined ? `“${p.item}” öğesini` : `${p.count} öğeyi`);
/** Genitive: “Kanepe” öğesinin, or 3 öğenin. */
const whatGen = (p: MessageParams): string => (p.item !== undefined ? `“${p.item}” öğesinin` : `${p.count} öğenin`);
const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');
const SIDES: Readonly<Record<string, string>> = { north: 'kuzey', east: 'doğu', south: 'güney', west: 'batı' };
const side = (p: MessageParams): string => `${p.inner ? 'iç ' : ''}${SIDES[String(p.side)] ?? String(p.side)}`;

export const editor: Translation<typeof en> = {
  lockedNoteTouch: 'Yerine sabitlendi. Taşımak ya da döndürmek için Kilidi aç’a dokun.',
  lockedNotePointer: 'Yerine sabitlendi. Taşımak ya da döndürmek için U’ya ya da Kilidi aç’a bas.',
  lockedOneTouch: '“{item}” kilitli. Taşımak ya da döndürmek için Kilidi aç’a dokun.',
  lockedOnePointer: '“{item}” kilitli. Taşımak ya da döndürmek için U’ya ya da Kilidi aç’a bas.',
  lockedManyTouch: 'Bu {count} öğe kilitli. Taşımak ya da döndürmek için Kilidi aç’a dokun.',
  lockedManyPointer: 'Bu {count} öğe kilitli. Taşımak ya da döndürmek için U’ya ya da Kilidi aç’a bas.',
  removedOne: '“{item}” kaldırıldı',
  removedMany: '{count} öğe kaldırıldı',
  removedOneFrom: '“{item}” kaldırıldı ({floor})',
  removedManyFrom: '{count} öğe kaldırıldı ({floor})',
  removedUnnamed: 'öğe',
  undoStale: 'Ev o zamandan beri değişti. Geri gitmek için araç çubuğundaki Geri al’ı (Ctrl+Z) kullan.',
  undoButton: 'Geri al',

  stepMove: (p) => `${whatAcc(p)} taşı${on(p)}`,
  stepTurn: (p) => `${whatAcc(p)} döndür${on(p)}`,
  stepResize: (p) => `${whatAcc(p)} yeniden boyutlandır${on(p)}`,
  stepRecolour: (p) => `${whatAcc(p)} yeniden renklendir${on(p)}`,
  stepLock: (p) => `${whatAcc(p)} kilitle${on(p)}`,
  stepUnlock: (p) => `${whatGen(p)} kilidini aç${on(p)}`,
  stepGroup: (p) => `${whatAcc(p)} grupla${on(p)}`,
  stepUngroup: (p) => `${whatGen(p)} grubunu çöz${on(p)}`,
  stepEdit: (p) => `${whatAcc(p)} düzenle${on(p)}`,
  stepAdd: (p) => `${whatAcc(p)} ekle${on(p)}`,
  stepRemove: (p) => `${whatAcc(p)} kaldır${on(p)}`,
  stepWalls: (p) => `duvarları değiştir${on(p)}`,
  stepWallShown: (p) => `bir duvarı göster ya da gizle${on(p)}`,
  stepZones: (p) => `bölgeleri değiştir${on(p)}`,
  stepDimension: (p) => `bir ölçüyü sabitle ya da kaldır${on(p)}`,
  stepStoreyHeight: (p) => `kat yüksekliğini değiştir${on(p)}`,
  stepFinish: (p) => `yüzey kaplamasını değiştir${on(p)}`,
  stepFloorEdit: (p) => `katı düzenle${on(p)}`,
  stepReorderFloors: 'katları yeniden sırala',
  stepAddFloor: '“{name}” katını ekle',
  stepRemoveFloor: '“{name}” katını kaldır',
  stepChangeFloors: 'katları değiştir',
  stepRenameFloor: 'katın adını “{name}” yap',
  stepLoad: '“{name}” evini aç',
  stepHouseShape: 'evin şeklini değiştir',
  stepSeveralFloors: 'birkaç katı değiştir',
  stepRenameHouse: 'evin adını değiştir',
  stepResizeHouse: 'evi yeniden boyutlandır',
  stepRoof: 'çatıyı değiştir',
  stepGrounds: 'bahçe yüzeylerini değiştir',
  stepHouse: 'evi değiştir',

  placeInPorch: 'giriş sahanlığında',
  placeInWall: (p) => `${side(p)} duvarında`,
  placeThroughWall: (p) => `${side(p)} duvarının içinden geçiyor`,
  placeFromWall: (p) => `${side(p)} duvarına ${p.distance}`,
  placeGarden: 'bahçede',
  placeOutside: 'dışarıda',
  placeGardenFromWall: (p) => `bahçede, ${side(p)} duvarına ${p.distance}`,
  placeOutsideFromWall: (p) => `dışarıda, ${side(p)} duvarına ${p.distance}`,
  placeTurned: '{degrees}° döndürüldü',
  groupTurned: (p) => `${p.count} öğe ${p.degrees}° döndürüldü${Number(p.locked) > 0 ? `; kilitli ${p.locked} öğe yerinde kaldı` : ''}.`,
  lockedOne: '“{item}” kilitlendi.',
  unlockedOne: '“{item}” kilidi açıldı.',
  lockedMany: '{count} öğe kilitlendi.',
  unlockedMany: '{count} öğenin kilidi açıldı.',
  undone: 'Geri alındı.',
  redone: 'Yinelendi.',
  undoneStep: 'Geri alındı: {label}.',
  redoneStep: 'Yinelendi: {label}.',
};
