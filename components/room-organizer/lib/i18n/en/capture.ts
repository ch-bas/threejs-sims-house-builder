/** Video clips (#1118) and 360° panoramas (#1120) from photo mode. */
export const capture = {
  /** The shutter's button that opens the clip choices. */
  record: 'Record',
  /** The clip panel's accessible name. */
  clips: 'Video clips',
  orbit: 'Orbit',
  orbitNote: 'A full turn round the house, {seconds} s',
  timelapse: 'Dawn to night',
  timelapseNote: 'The day passes and the lamps come on, {seconds} s',
  path: 'Through the rooms',
  pathNote: 'A walk at eye height from room to room',
  noRoute: 'No rooms to walk through on this floor',
  /** Under the clip choices. */
  clipNote: 'The clip records the scene alone, as the camera moves on its own. Escape stops it.',
  /** `{percent}` is a number formatted for the language. */
  recording: 'Recording… {percent}%',
  clipReady: 'Your clip is ready.',
  saveVideo: 'Save video',
  clipFailed: 'The clip couldn’t be recorded.',
  noRecording: 'This browser can’t record video.',
  /** The Record button's tooltip while walking. */
  stopWalking: 'Stop walking to record a clip',
  /** The shutter's button for a panorama from the eye point. */
  panorama: '360° here',
  panoramaProgress: 'Drawing the 360°… {percent}%',
  panoramaSaved: '360° saved and kept in the album.',
  panoramaDownloaded: '360° saved; the album didn’t keep it.',
  panoramaFailed: 'The 360° couldn’t be drawn.',
  recordingStarted: 'Recording the clip.',
  clipShort: 'The clip stopped early: this device couldn’t keep up.',
  clipResized: 'The window changed size, so the clip stopped.',
  clipLost: 'The 3D view was lost, so the clip stopped.',
  discardTitle: 'Discard this clip?',
  discardBody: 'It hasn’t been saved or shared yet.',
  discardConfirm: 'Discard',
  panoramaStarted: 'Drawing the 360°.',
  panoramaLost: 'The 3D view was lost; no 360° was saved.',
} as const;
