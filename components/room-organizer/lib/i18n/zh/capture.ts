import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: '录制',
  clips: '视频片段',
  orbit: '环绕',
  orbitNote: '绕房子转一整圈，{seconds} 秒',
  timelapse: '从黎明到夜晚',
  timelapseNote: '一天过去，灯光亮起，{seconds} 秒',
  path: '穿过房间',
  pathNote: '以视线高度从一个房间走到另一个房间',
  noRoute: '这个楼层没有可以穿行的房间',
  clipNote: '片段只录制场景，镜头会自动移动。按 Esc 停止。',
  recording: '正在录制… {percent}%',
  clipReady: '片段已准备好。',
  saveVideo: '保存视频',
  clipFailed: '无法录制片段。',
  noRecording: '此浏览器无法录制视频。',
  stopWalking: '停止漫步后才能录制片段',
  panorama: '在此拍 360°',
  panoramaProgress: '正在绘制 360°… {percent}%',
  panoramaSaved: '360° 已保存并存入相册。',
  panoramaDownloaded: '360° 已保存，但相册未能保存它。',
  panoramaFailed: '无法绘制 360°。',
};
