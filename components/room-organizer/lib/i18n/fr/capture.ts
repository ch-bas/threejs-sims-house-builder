import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: 'Filmer',
  clips: 'Clips vidéo',
  orbit: 'Tour complet',
  orbitNote: 'Un tour complet de la maison, {seconds} s',
  timelapse: 'De l’aube à la nuit',
  timelapseNote: 'La journée passe et les lampes s’allument, {seconds} s',
  path: 'À travers les pièces',
  pathNote: 'Une promenade à hauteur d’yeux, de pièce en pièce',
  noRoute: 'Aucune pièce à parcourir à cet étage',
  clipNote: 'Le clip n’enregistre que la scène, pendant que la caméra bouge toute seule. Échap l’arrête.',
  recording: 'Enregistrement… {percent} %',
  clipReady: 'Votre clip est prêt.',
  saveVideo: 'Enregistrer la vidéo',
  clipFailed: 'Le clip n’a pas pu être enregistré.',
  noRecording: 'Ce navigateur ne peut pas enregistrer de vidéo.',
  stopWalking: 'Arrêtez la visite pour filmer un clip',
  panorama: '360° ici',
  panoramaProgress: 'Dessin du 360°… {percent} %',
  panoramaSaved: '360° enregistré et gardé dans l’album.',
  panoramaDownloaded: '360° enregistré ; l’album ne l’a pas gardé.',
  panoramaFailed: 'Le 360° n’a pas pu être dessiné.',
};
