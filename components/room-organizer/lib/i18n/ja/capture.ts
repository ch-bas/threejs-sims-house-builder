import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: '録画',
  clips: 'ビデオクリップ',
  orbit: '周回',
  orbitNote: '家のまわりを一周、{seconds} 秒',
  timelapse: '夜明けから夜まで',
  timelapseNote: '一日が過ぎてランプが灯ります、{seconds} 秒',
  path: '部屋をめぐる',
  pathNote: '目の高さで部屋から部屋へ歩きます',
  noRoute: 'この階には歩いてめぐる部屋がありません',
  clipNote: 'クリップはシーンだけを録画し、カメラは自動で動きます。Esc で止まります。',
  recording: '録画中… {percent}%',
  clipReady: 'クリップができました。',
  saveVideo: '動画を保存',
  clipFailed: 'クリップを録画できませんでした。',
  noRecording: 'このブラウザーは動画を録画できません。',
  stopWalking: 'クリップを録画するにはウォークを終了してください',
  panorama: 'ここで 360°',
  panoramaProgress: '360° を描画中… {percent}%',
  panoramaSaved: '360° を保存し、アルバムに入れました。',
  panoramaDownloaded: '360° を保存しましたが、アルバムには入りませんでした。',
  panoramaFailed: '360° を描画できませんでした。',
};
