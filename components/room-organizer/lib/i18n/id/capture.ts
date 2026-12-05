import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: 'Rekam',
  clips: 'Klip video',
  orbit: 'Putaran',
  orbitNote: 'Satu putaran penuh mengelilingi rumah, {seconds} dtk',
  timelapse: 'Fajar hingga malam',
  timelapseNote: 'Hari berlalu dan lampu menyala, {seconds} dtk',
  path: 'Melewati ruangan',
  pathNote: 'Berjalan setinggi mata dari ruangan ke ruangan',
  noRoute: 'Tidak ada ruangan untuk dilewati di lantai ini',
  clipNote: 'Klip hanya merekam adegan, sementara kamera bergerak sendiri. Esc menghentikannya.',
  recording: 'Merekam… {percent}%',
  clipReady: 'Klip Anda sudah siap.',
  saveVideo: 'Simpan video',
  clipFailed: 'Klip tidak dapat direkam.',
  noRecording: 'Browser ini tidak dapat merekam video.',
  stopWalking: 'Berhenti berjalan untuk merekam klip',
  panorama: '360° di sini',
  panoramaProgress: 'Menggambar 360°… {percent}%',
  panoramaSaved: '360° tersimpan dan disimpan di album.',
  panoramaDownloaded: '360° tersimpan; album tidak menyimpannya.',
  panoramaFailed: '360° tidak dapat digambar.',
};
