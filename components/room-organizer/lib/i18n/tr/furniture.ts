/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "Mobilyalarım",
  intro: "Zaten sahip olduğunuz bir eşyayı gerçek boyutuyla ekleyin. Kaydedilen eşyalar diğer eşyalar gibi yerleştirilir.",
  empty: "Henüz eşya yok.",
  newPiece: "Yeni eşya",
  closeForm: "Formu kapatın",
  name: "Ad",
  shape: "Biçim",
  shapeBox: "Kutu",
  shapeLShape: "L biçimi",
  shapeCylinder: "Silindir",
  width: "Genişlik",
  depth: "Derinlik",
  height: "Yükseklik",
  colour: "Renk",
  category: "Kategori",
  price: "Fiyat",
  sizeHint: "Metre ya da fit ve inç yazın; örneğin 2,1 m veya 6' 11\".",
  save: "Mobilyalarım’a kaydedin",
  placeHint: "{name} — almak için tıklayın, yerleştirmek için yeniden tıklayın ya da klavyeyle yerleştirip konumlandırmak için Enter’a basın",
  deleteNamed: "Silin: {name}",
  deleteTitle: "“{name}” silinsin mi?",
  deleteBody: "Mobilyalarım’dan çıkar. Daha önce yerleştirilenler evde kalır.",
  delete: "Sil",
  saved: "“{name}” Mobilyalarım’a kaydedildi.",
  noName: "Eşyaya bir ad verin.",
  badWidth: "{min} ile {max} arasında bir genişlik yazın.",
  badDepth: "{min} ile {max} arasında bir derinlik yazın.",
  badHeight: "{min} ile {max} arasında bir yükseklik yazın.",
  badPrice: "{min} ile {max} arasında bir fiyat yazın.",
  full: "Mobilyalarım dolu: önce bir eşyayı silin.",
  notSaved: "Bu tarayıcının depolama alanında eşya için yer kalmadı.",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { other: "Mobilyalarım’dan {count} eşya" }),
  skippedPieces: (p) => plural(n(p), { other: "Mobilyalarım’dan {count} eşya: liste dolu" }),
  failedPieces: "Mobilyalarım",
  notInGame: 'Kendi mobilyalarınız Oyun modunda yerleştirilemez.',
};
