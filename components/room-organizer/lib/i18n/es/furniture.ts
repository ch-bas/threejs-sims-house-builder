/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "Mis muebles",
  intro: "Añade un mueble que ya tienes con su tamaño real. Los muebles guardados se colocan como cualquier objeto.",
  empty: "Aún no hay muebles.",
  newPiece: "Mueble nuevo",
  closeForm: "Cerrar el formulario",
  name: "Nombre",
  shape: "Forma",
  shapeBox: "Caja",
  shapeLShape: "En L",
  shapeCylinder: "Cilindro",
  width: "Ancho",
  depth: "Fondo",
  height: "Alto",
  colour: "Color",
  category: "Categoría",
  price: "Precio",
  sizeHint: "Escribe metros o pies y pulgadas, por ejemplo 2,1 m o 6' 11\".",
  save: "Guardar en Mis muebles",
  placeHint: "{name}: haz clic para tomarlo y vuelve a hacer clic para colocarlo, o pulsa Intro para colocarlo y moverlo con el teclado",
  deleteNamed: "Eliminar {name}",
  deleteTitle: "¿Eliminar «{name}»?",
  deleteBody: "Sale de Mis muebles. Los que ya colocaste se quedan en la casa.",
  delete: "Eliminar",
  saved: "«{name}» guardado en Mis muebles.",
  noName: "Ponle un nombre al mueble.",
  badWidth: "Escribe un ancho entre {min} y {max}.",
  badDepth: "Escribe un fondo entre {min} y {max}.",
  badHeight: "Escribe un alto entre {min} y {max}.",
  badPrice: "Escribe un precio entre {min} y {max}.",
  full: "Mis muebles está lleno: elimina antes un mueble.",
  notSaved: "No queda espacio en el almacenamiento de este navegador para el mueble.",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { one: "{count} mueble de Mis muebles", other: "{count} muebles de Mis muebles" }),
  skippedPieces: (p) => plural(n(p), { one: "{count} mueble de Mis muebles: la lista está llena", other: "{count} muebles de Mis muebles: la lista está llena" }),
  failedPieces: "Mis muebles",
  notInGame: 'Tus propios muebles no se pueden colocar en el modo de juego.',
};
