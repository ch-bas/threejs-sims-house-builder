/** Video clips from photo mode (#1118). */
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
} as const;
