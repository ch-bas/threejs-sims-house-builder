import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "Ringkasan rumah",
  menuEntryHint: "Seluruh rumah sebagai teks, untuk pembaca layar: lantai, ruangan, pintu, jendela, dan perabot",
  title: "Ringkasan rumah",
  intro: "“{house}” sebagai teks: setiap lantai, ruangannya, pintu dan jendelanya, serta perabot di dalamnya.",
  untitled: "Rumah tanpa nama",
  overview: "Ikhtisar",
  footprint: "Luas tapak",
  footprintL: "Bentuk L, {area} (di dalam {size})",
  storeys: "Lantai",
  rooms: "Ruangan",
  doors: "Pintu",
  windows: "Jendela",
  furniture: "Perabot",
  size: "Ukuran",
  roomNumber: "Ruangan {number}",
  sizeAndArea: "{size}, {area}",
  itemCount: "{item} × {count}",
  noFurniture: "Tidak ada perabot.",
  elsewhere: "Di bagian lain lantai ini",
  outside: "Di luar",
  emptyStorey: "Belum ada apa pun di lantai ini.",
  noRooms: "Tidak ada ruangan di lantai ini.",
};
