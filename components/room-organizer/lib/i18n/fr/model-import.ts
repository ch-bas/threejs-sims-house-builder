/** Modèles 3D importés comme meubles (#1179). */
import { type MessageParams, type Translation, plural } from '../core';
import type { modelImport as en } from '../en/model-import';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const modelImport: Translation<typeof en> = {
  importButton: "Importer un modèle 3D",
  reading: "Lecture du modèle…",
  hint: "Un fichier GLB de {size} Mo au plus. Il rejoint Mes meubles et se place comme n’importe quel meuble.",
  formTitle: "Nouveau meuble à partir d’un modèle 3D",
  keepProportions: "Garder les proportions",
  ownSize: "Taille propre du modèle : {size} × {height}.",
  pieceShape: "Modèle 3D",
  notGlb: "Ce fichier n’est pas un modèle GLB. Exportez-le en glTF binaire (.glb) et réessayez.",
  tooLarge: "Ce modèle dépasse {size} Mo.",
  externalFiles: "Ce modèle a besoin de fichiers placés à côté. Exportez-le en un seul GLB qui contient tout.",
  unsupported: "Ce modèle utilise quelque chose que cette appli ne sait pas lire, comme une compression, un squelette ou des textures WebP.",
  tooManyTriangles: "Ce modèle a plus de {limit} triangles. Simplifiez-le et réessayez.",
  textureTooLarge: "Une des textures du modèle dépasse {size} pixels de côté.",
  tooManyTextures: "Ce modèle contient plus de {limit} textures.",
  tooComplex: "Ce modèle est trop complexe\u00a0: il a trop de parties ou de points. Simplifiez-le et réessayez.",
  texturesTooLarge: "Les textures de ce modèle sont trop grandes ensemble. Utilisez des textures moins nombreuses ou plus petites et réessayez.",
  noGeometry: "Ce modèle n’a rien à dessiner.",
  unreadable: "Ce modèle n’a pas pu être lu.",
  notKept: "Ce navigateur n’a pas pu garder le modèle.",
  sessionOnly: "« {name} » est enregistré, mais ce navigateur n’a pas pu garder son modèle : après un rechargement, il apparaît comme une boîte.",
  missing: (p) =>
    plural(n(p), {
      one: "Cette maison contient {count} modèle 3D importé absent de cet appareil : il apparaît comme une boîte.",
      other: "Cette maison contient {count} modèles 3D importés absents de cet appareil : ils apparaissent comme des boîtes.",
    }),
};
