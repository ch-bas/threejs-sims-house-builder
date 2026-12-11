/** Modelos 3D importados como móveis (#1179). */
import { type MessageParams, type Translation, plural } from '../core';
import type { modelImport as en } from '../en/model-import';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const modelImport: Translation<typeof en> = {
  importButton: "Importar um modelo 3D",
  reading: "Lendo o modelo…",
  hint: "Um arquivo GLB de até {size} MB. Ele entra em Meus móveis e é colocado como qualquer móvel.",
  formTitle: "Novo móvel a partir de um modelo 3D",
  keepProportions: "Manter proporções",
  ownSize: "Tamanho próprio do modelo: {size} × {height}.",
  pieceShape: "Modelo 3D",
  notGlb: "Esse arquivo não é um modelo GLB. Exporte-o como glTF binário (.glb) e tente de novo.",
  tooLarge: "Esse modelo passa de {size} MB.",
  externalFiles: "Esse modelo precisa de arquivos ao lado. Exporte-o como um único GLB com tudo dentro.",
  unsupported: "Esse modelo usa algo que este app não consegue ler, como compressão, um esqueleto ou texturas WebP.",
  tooManyTriangles: "Esse modelo tem mais de {limit} triângulos. Simplifique-o e tente de novo.",
  textureTooLarge: "Uma das texturas do modelo passa de {size} pixels de lado.",
  tooManyTextures: "Esse modelo traz mais de {limit} texturas.",
  tooComplex: "Esse modelo é complexo demais: tem partes ou pontos demais. Simplifique-o e tente de novo.",
  texturesTooLarge: "As texturas desse modelo são grandes demais juntas. Use menos texturas ou texturas menores e tente de novo.",
  noGeometry: "Esse modelo não tem nada para desenhar.",
  unreadable: "Não foi possível ler esse modelo.",
  notKept: "Este navegador não conseguiu guardar o modelo.",
  sessionOnly: "“{name}” foi salvo, mas este navegador não conseguiu guardar o modelo: depois de recarregar, ele aparece como uma caixa.",
  missing: (p) =>
    plural(n(p), {
      one: "Esta casa tem {count} modelo 3D importado que não está neste dispositivo: ele aparece como uma caixa.",
      other: "Esta casa tem {count} modelos 3D importados que não estão neste dispositivo: eles aparecem como caixas.",
    }),
};
