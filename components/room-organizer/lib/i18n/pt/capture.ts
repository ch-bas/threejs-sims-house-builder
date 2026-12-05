import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: 'Gravar',
  clips: 'Clipes de vídeo',
  orbit: 'Volta',
  orbitNote: 'Uma volta completa ao redor da casa, {seconds} s',
  timelapse: 'Do amanhecer à noite',
  timelapseNote: 'O dia passa e as luminárias acendem, {seconds} s',
  path: 'Pelos cômodos',
  pathNote: 'Um passeio na altura dos olhos, de cômodo em cômodo',
  noRoute: 'Não há cômodos para percorrer neste andar',
  clipNote: 'O clipe grava só a cena, enquanto a câmera se move sozinha. Esc interrompe.',
  recording: 'Gravando… {percent}%',
  clipReady: 'Seu clipe está pronto.',
  saveVideo: 'Salvar vídeo',
  clipFailed: 'Não foi possível gravar o clipe.',
  noRecording: 'Este navegador não consegue gravar vídeo.',
  stopWalking: 'Pare de caminhar para gravar um clipe',
  panorama: '360° aqui',
  panoramaProgress: 'Desenhando o 360°… {percent}%',
  panoramaSaved: '360° salvo e guardado no álbum.',
  panoramaDownloaded: '360° salvo; o álbum não o guardou.',
  panoramaFailed: 'Não foi possível desenhar o 360°.',
};
