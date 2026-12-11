/** Modelos 3D importados como muebles (#1179). */
import { type MessageParams, type Translation, plural } from '../core';
import type { modelImport as en } from '../en/model-import';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const modelImport: Translation<typeof en> = {
  importButton: "Importar un modelo 3D",
  reading: "Leyendo el modelo…",
  hint: "Un archivo GLB de hasta {size} MB. Se añade a Mis muebles y se coloca como cualquier mueble.",
  formTitle: "Mueble nuevo a partir de un modelo 3D",
  keepProportions: "Mantener proporciones",
  ownSize: "Tamaño propio del modelo: {size} × {height}.",
  pieceShape: "Modelo 3D",
  notGlb: "Ese archivo no es un modelo GLB. Expórtalo como glTF binario (.glb) y vuelve a intentarlo.",
  tooLarge: "Ese modelo supera los {size} MB.",
  externalFiles: "Ese modelo necesita archivos a su lado. Expórtalo como un único GLB que lo contenga todo.",
  unsupported: "Ese modelo usa algo que esta aplicación no puede leer, como compresión, un esqueleto o texturas WebP.",
  tooManyTriangles: "Ese modelo tiene más de {limit} triángulos. Simplifícalo y vuelve a intentarlo.",
  textureTooLarge: "Una de las texturas del modelo supera los {size} píxeles de lado.",
  tooManyTextures: "Ese modelo contiene más de {limit} texturas.",
  tooComplex: "Ese modelo es demasiado complejo: tiene demasiadas piezas o puntos. Simplifícalo y vuelve a intentarlo.",
  texturesTooLarge: "Las texturas de ese modelo son demasiado grandes en conjunto. Usa menos texturas o más pequeñas y vuelve a intentarlo.",
  noGeometry: "Ese modelo no tiene nada que dibujar.",
  unreadable: "No se pudo leer ese modelo.",
  notKept: "Este navegador no pudo guardar el modelo.",
  sessionOnly: "Se guardó «{name}», pero este navegador no pudo guardar su modelo: al recargar aparecerá como una caja.",
  missing: (p) =>
    plural(n(p), {
      one: "Esta casa tiene {count} modelo 3D importado que no está en este dispositivo: aparece como una caja.",
      other: "Esta casa tiene {count} modelos 3D importados que no están en este dispositivo: aparecen como cajas.",
    }),
};
