import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "Barang ini di AR (1:1)",
  viewItemHint: "Barang yang dipilih dalam ukuran sebenarnya, untuk melihat apakah muat di ruangan Anda",
  searching: "Gerakkan ponsel Anda perlahan untuk menemukan meja atau lantai.",
  tapToPlace: "Ketuk untuk meletakkannya di lingkaran.",
  placed: "Ketuk tempat lain untuk memindahkannya.",
  startFailed: "AR tidak dapat dimulai. Coba lagi, dan izinkan kamera jika diminta.",
  itemFailed: "Model AR barang ini tidak dapat dibuat.",
};
