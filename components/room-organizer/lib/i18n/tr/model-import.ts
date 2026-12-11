/** Mobilya olarak içe aktarılan 3D modeller (#1179). */
import { type MessageParams, type Translation, plural } from '../core';
import type { modelImport as en } from '../en/model-import';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const modelImport: Translation<typeof en> = {
  importButton: "3D model içe aktarın",
  reading: "Model okunuyor…",
  hint: "En fazla {size} MB bir GLB dosyası. Mobilyalarım’a eklenir ve diğer eşyalar gibi yerleştirilir.",
  formTitle: "3D modelden yeni eşya",
  keepProportions: "Oranları koruyun",
  ownSize: "Modelin kendi boyutu: {size} × {height}.",
  pieceShape: "3D model",
  notGlb: "Bu dosya bir GLB modeli değil. İkili glTF (.glb) olarak dışa aktarıp yeniden deneyin.",
  tooLarge: "Bu model {size} MB’tan büyük.",
  externalFiles: "Bu model yanında başka dosyalar gerektiriyor. Her şeyi içeren tek bir GLB olarak dışa aktarın.",
  unsupported: "Bu model, bu uygulamanın okuyamadığı bir şey kullanıyor; örneğin sıkıştırma, iskelet ya da WebP dokular.",
  tooManyTriangles: "Bu modelde {limit} üçgenden fazlası var. Sadeleştirip yeniden deneyin.",
  textureTooLarge: "Modelin dokularından biri bir kenarda {size} pikselden büyük.",
  tooManyTextures: "Bu model {limit} dokudan fazlasını içeriyor.",
  tooComplex: "Bu model çok karmaşık: çok fazla parçası ya da noktası var. Sadeleştirip yeniden deneyin.",
  texturesTooLarge: "Bu modelin dokuları toplamda çok büyük. Daha az ya da daha küçük doku kullanıp yeniden deneyin.",
  noGeometry: "Bu modelde çizilecek bir şey yok.",
  unreadable: "Bu model okunamadı.",
  notKept: "Bu tarayıcı modeli saklayamadı.",
  sessionOnly: "“{name}” kaydedildi ancak bu tarayıcı modelini saklayamadı: yeniden yüklemeden sonra kutu olarak görünür.",
  missing: (p) =>
    plural(n(p), {
      one: "Bu evde bu cihazda bulunmayan {count} içe aktarılmış 3D model var: kutu olarak görünüyor.",
      other: "Bu evde bu cihazda bulunmayan {count} içe aktarılmış 3D model var: kutu olarak görünüyorlar.",
    }),
};
