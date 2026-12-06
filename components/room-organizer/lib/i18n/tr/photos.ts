import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "Fotoğrafın",
  choose: "Fotoğrafımı kullan…",
  change: "Fotoğrafı değiştir…",
  remove: "Fotoğrafı kaldır",
  floorImage: "Zemin görseli",
  wallImage: "Duvar görseli",
  chooseImage: "Görselimi kullan…",
  changeImage: "Görseli değiştir…",
  removeImage: "Görseli kaldır",
  tileWidth: "Karo genişliği",
  tileHeight: "Karo yüksekliği",
  tileHint: "Bir karonun gerçek boyutu, örneğin {example}.",
  tileRange: "Bir karonun her kenarı {min} ile {max} arasındadır.",
  working: "Görsel okunuyor…",
  notImage: "Bu dosya bir görsel değil.",
  unreadable: "Bu görsel okunamadı.",
  sessionOnly: "Bu tarayıcı görseli saklayamadı; görsel yalnızca sayfa kapanana kadar görünür.",
  shareNote: "Paylaşılan bağlantılar görsellerini taşımaz: orada renkleri görünür.",
};
