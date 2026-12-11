/** Model 3D yang diimpor sebagai perabot (#1179). */
import { type Translation } from '../core';
import type { modelImport as en } from '../en/model-import';

export const modelImport: Translation<typeof en> = {
  importButton: "Impor model 3D",
  reading: "Membaca model…",
  hint: "File GLB hingga {size} MB. File ini masuk ke Perabot Saya dan ditempatkan seperti perabot lainnya.",
  formTitle: "Perabot baru dari model 3D",
  keepProportions: "Pertahankan proporsi",
  ownSize: "Ukuran asli model: {size} × {height}.",
  pieceShape: "Model 3D",
  notGlb: "File itu bukan model GLB. Ekspor sebagai glTF biner (.glb) lalu coba lagi.",
  tooLarge: "Model itu lebih besar dari {size} MB.",
  externalFiles: "Model itu memerlukan file lain di sampingnya. Ekspor sebagai satu GLB yang memuat semuanya.",
  unsupported: "Model itu memakai sesuatu yang tidak bisa dibaca aplikasi ini, seperti kompresi, rig, atau tekstur WebP.",
  tooManyTriangles: "Model itu memiliki lebih dari {limit} segitiga. Sederhanakan lalu coba lagi.",
  textureTooLarge: "Salah satu tekstur model lebih besar dari {size} piksel di satu sisi.",
  tooManyTextures: "Model itu memuat lebih dari {limit} tekstur.",
  tooComplex: "Model itu terlalu rumit: bagian atau titiknya terlalu banyak. Sederhanakan lalu coba lagi.",
  texturesTooLarge: "Tekstur model itu terlalu besar jika dijumlahkan. Gunakan tekstur yang lebih sedikit atau lebih kecil lalu coba lagi.",
  noGeometry: "Model itu tidak memiliki apa pun untuk digambar.",
  unreadable: "Model itu tidak bisa dibaca.",
  notKept: "Browser ini tidak bisa menyimpan model.",
  sessionOnly: "“{name}” tersimpan, tetapi browser ini tidak bisa menyimpan modelnya: setelah dimuat ulang, ia tampil sebagai kotak.",
  missing: () => "Rumah ini memiliki {count} model 3D impor yang tidak ada di perangkat ini: model itu tampil sebagai kotak.",
};
