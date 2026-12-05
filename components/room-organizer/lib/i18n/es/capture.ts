import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: 'Grabar',
  clips: 'Clips de vídeo',
  orbit: 'Vuelta',
  orbitNote: 'Una vuelta completa alrededor de la casa, {seconds} s',
  timelapse: 'Del alba a la noche',
  timelapseNote: 'Pasa el día y se encienden las lámparas, {seconds} s',
  path: 'Por las habitaciones',
  pathNote: 'Un paseo a la altura de los ojos, de habitación en habitación',
  noRoute: 'No hay habitaciones que recorrer en esta planta',
  clipNote: 'El clip graba solo la escena, mientras la cámara se mueve sola. Esc lo detiene.',
  recording: 'Grabando… {percent} %',
  clipReady: 'Tu clip está listo.',
  saveVideo: 'Guardar vídeo',
  clipFailed: 'No se pudo grabar el clip.',
  noRecording: 'Este navegador no puede grabar vídeo.',
  stopWalking: 'Deja de pasear para grabar un clip',
  panorama: '360° aquí',
  panoramaProgress: 'Dibujando el 360°… {percent} %',
  panoramaSaved: '360° guardado y conservado en el álbum.',
  panoramaDownloaded: '360° guardado; el álbum no lo conservó.',
  panoramaFailed: 'No se pudo dibujar el 360°.',
};
