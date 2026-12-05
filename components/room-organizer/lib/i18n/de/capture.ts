import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: 'Aufnehmen',
  clips: 'Videoclips',
  orbit: 'Rundflug',
  orbitNote: 'Eine ganze Runde ums Haus, {seconds} s',
  timelapse: 'Morgen bis Nacht',
  timelapseNote: 'Der Tag vergeht und die Lampen gehen an, {seconds} s',
  path: 'Durch die Räume',
  pathNote: 'Ein Gang auf Augenhöhe von Raum zu Raum',
  noRoute: 'Auf dieser Etage gibt es keine Räume zum Durchgehen',
  clipNote: 'Der Clip nimmt nur die Szene auf, während sich die Kamera von selbst bewegt. Esc stoppt ihn.',
  recording: 'Aufnahme läuft… {percent} %',
  clipReady: 'Dein Clip ist fertig.',
  saveVideo: 'Video speichern',
  clipFailed: 'Der Clip konnte nicht aufgenommen werden.',
  noRecording: 'Dieser Browser kann kein Video aufnehmen.',
  stopWalking: 'Beende den Rundgang, um einen Clip aufzunehmen',
  panorama: '360° von hier',
  panoramaProgress: '360° wird gezeichnet… {percent} %',
  panoramaSaved: '360° gespeichert und im Album behalten.',
  panoramaDownloaded: '360° gespeichert; das Album hat es nicht behalten.',
  panoramaFailed: 'Das 360° konnte nicht gezeichnet werden.',
};
