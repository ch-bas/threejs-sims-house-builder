import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "Bu eşya AR ile (1:1)",
  viewItemHint: "Seçili eşya gerçek boyutunda; odanıza sığıp sığmadığını görün",
  searching: "Bir masa ya da zemin bulmak için telefonunuzu yavaşça hareket ettirin.",
  tapToPlace: "Halkanın üzerine yerleştirmek için dokunun.",
  placed: "Taşımak için başka bir yere dokunun.",
  startFailed: "AR başlatılamadı. Tekrar deneyin ve sorulursa kameraya izin verin.",
  itemFailed: "Bu eşyanın AR modeli oluşturulamadı.",
};
