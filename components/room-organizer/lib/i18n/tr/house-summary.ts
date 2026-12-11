import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "Ev özeti",
  menuEntryHint: "Evin tamamı metin olarak, ekran okuyucular için: katlar, odalar, kapılar, pencereler ve mobilyalar",
  title: "Ev özeti",
  intro: "“{house}” metin olarak: her kat, odaları, kapıları ve pencereleri ve içlerindeki mobilyalar.",
  untitled: "Adsız ev",
  overview: "Genel bakış",
  footprint: "Taban alanı",
  footprintL: "L biçiminde, {area} ({size} içinde)",
  storeys: "Katlar",
  rooms: "Odalar",
  doors: "Kapılar",
  windows: "Pencereler",
  furniture: "Mobilyalar",
  size: "Boyut",
  roomNumber: "Oda {number}",
  sizeAndArea: "{size}, {area}",
  itemCount: "{item} × {count}",
  noFurniture: "Mobilya yok.",
  elsewhere: "Bu kattaki diğer eşyalar",
  outside: "Dışarıda",
  emptyStorey: "Bu katta henüz bir şey yok.",
  noRooms: "Bu katta oda bulunamadı.",
};
