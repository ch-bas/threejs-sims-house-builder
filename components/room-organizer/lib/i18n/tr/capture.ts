import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: 'Kaydet',
  clips: 'Video klipleri',
  orbit: 'Tur',
  orbitNote: 'Evin çevresinde tam bir tur, {seconds} sn',
  timelapse: 'Şafaktan geceye',
  timelapseNote: 'Gün geçer ve lambalar yanar, {seconds} sn',
  path: 'Odaların içinden',
  pathNote: 'Göz hizasında odadan odaya bir yürüyüş',
  noRoute: 'Bu katta içinden geçilecek oda yok',
  clipNote: 'Klip yalnızca sahneyi kaydeder, kamera kendi kendine hareket eder. Esc ile durdurun.',
  recording: 'Kaydediliyor… %{percent}',
  clipReady: 'Klibiniz hazır.',
  saveVideo: 'Videoyu kaydet',
  clipFailed: 'Klip kaydedilemedi.',
  noRecording: 'Bu tarayıcı video kaydedemiyor.',
  stopWalking: 'Klip kaydetmek için yürüyüşü bitirin',
  panorama: 'Buradan 360°',
  panoramaProgress: '360° çiziliyor… %{percent}',
  panoramaSaved: '360° kaydedildi ve albümde tutuldu.',
  panoramaDownloaded: '360° kaydedildi; albüm onu tutmadı.',
  panoramaFailed: '360° çizilemedi.',
};
