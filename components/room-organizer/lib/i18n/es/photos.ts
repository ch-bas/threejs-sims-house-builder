import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "Tu foto",
  choose: "Usar mi foto…",
  change: "Cambiar foto…",
  remove: "Quitar foto",
  floorImage: "Imagen del suelo",
  wallImage: "Imagen de las paredes",
  chooseImage: "Usar mi imagen…",
  changeImage: "Cambiar imagen…",
  removeImage: "Quitar imagen",
  tileWidth: "Ancho de la baldosa",
  tileHeight: "Alto de la baldosa",
  tileHint: "El tamaño real de una baldosa, por ejemplo {example}.",
  tileRange: "Una baldosa mide entre {min} y {max} de lado.",
  working: "Leyendo la imagen…",
  notImage: "Ese archivo no es una imagen.",
  unreadable: "No se pudo leer esa imagen.",
  sessionOnly: "Este navegador no pudo guardar la imagen, así que solo se verá hasta que se cierre la página.",
  shareNote: "Los enlaces compartidos no llevan tus imágenes: allí se ven sus colores.",
};
