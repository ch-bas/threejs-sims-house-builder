import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: '检查搬运路线',
  checkHint: '从前门开始追踪搬入路线，找出它可能过不去的门、通道或楼梯',
  fits: '很可能搬得进去：从前门进来的路线看起来畅通。',
  fitsTight: ({ count }: MessageParams) => plural(Number(count), { other: '很可能搬得进去，但路上有 {count} 处较窄：送货前请先量一下。' }, 'zh'),
  doorWidth: '请检查这扇门：净宽约 {have}，而“{item}”至少需要 {need}。',
  doorHeight: '请检查这扇门：净高约 {have}，而“{item}”至少需要 {need}。',
  doorTurn: '请检查这扇门：门前只有约 {have} 的空间来转动“{item}”。',
  passage: '请检查这条通道：宽约 {have}，而“{item}”至少需要 {need}。',
  stairWidth: '请检查楼梯：扶手内宽约 {have}，而“{item}”至少需要 {need}。',
  stairHeadroom: '请检查楼梯上方的净空：约 {have}，而“{item}”至少需要 {need}。',
  stairTurn: '请检查楼梯的转弯处：对“{item}”来说很可能太窄。',
  noStairs: '没有楼梯通往“{floor}”，所以无法把“{item}”搬过去。',
  noWay: '从前门到“{item}”没有通路：被墙挡住了。',
  noDoor: '这栋房子没有外门，无法把“{item}”搬进来。',
  markedOn: '卡住的位置已在“{floor}”的平面图上用红色标出。',
  caveat: '仅供参考：购买前请测量物品和沿途的每一扇门。',
  showOn: '在“{floor}”上显示',
  loadFailed: '搬运路线检查无法加载。请检查网络连接后重试。',
};
