/** Imported 3D models as furniture (#1179): the import form, its refusals, and the note for a model that isn't here. */
import { type MessageParams, plural } from '../core';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const modelImport = {
  // panels/model-import-form.tsx
  importButton: 'Import a 3D model',
  reading: 'Reading the model…',
  hint: 'A GLB file up to {size} MB. It joins My furniture and is placed like any piece.',
  formTitle: 'New piece from a 3D model',
  keepProportions: 'Keep proportions',
  ownSize: 'The model’s own size: {size} × {height}.',
  pieceShape: '3D model',
  notGlb: 'That file isn’t a GLB model. Export it as binary glTF (.glb) and try again.',
  tooLarge: 'That model is larger than {size} MB.',
  externalFiles: 'That model needs files kept beside it. Export it as one GLB with everything inside.',
  unsupported: 'That model uses something this app can’t read, such as compression, a rig or WebP textures.',
  tooManyTriangles: 'That model has more than {limit} triangles. Simplify it and try again.',
  textureTooLarge: 'One of the model’s textures is larger than {size} pixels on a side.',
  tooManyTextures: 'That model carries more than {limit} textures.',
  tooComplex: 'That model is too complex: it has too many parts or points. Simplify it and try again.',
  texturesTooLarge: 'That model’s textures are too large together. Use fewer or smaller textures and try again.',
  noGeometry: 'That model has nothing to draw.',
  unreadable: 'That model couldn’t be read.',
  notKept: 'This browser couldn’t keep the model.',
  sessionOnly: 'Saved “{name}”, but this browser couldn’t keep its model: after a reload it shows as a box.',
  // hooks/use-imported-models.ts
  missing: (p: MessageParams) =>
    plural(n(p), {
      one: 'This house has {count} imported 3D model that isn’t on this device: it shows as a box.',
      other: 'This house has {count} imported 3D models that aren’t on this device: they show as boxes.',
    }),
};
