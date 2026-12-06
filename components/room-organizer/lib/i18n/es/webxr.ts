import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "Este objeto en AR (1:1)",
  viewItemHint: "El objeto seleccionado a tamaño real, para ver si cabe en tu habitación",
  searching: "Mueve el teléfono despacio para encontrar una mesa o el suelo.",
  tapToPlace: "Toca para colocarlo en el anillo.",
  placed: "Toca otro sitio para moverlo.",
  startFailed: "No se pudo iniciar AR. Vuelve a intentarlo y permite la cámara si te lo pide.",
  itemFailed: "No se pudo crear el modelo AR de este objeto.",
};
