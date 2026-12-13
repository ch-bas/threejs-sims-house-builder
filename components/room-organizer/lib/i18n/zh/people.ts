import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: '人物',
  bodyGroup: '这个人是谁',
  female: '女性，粉色衬衫',
  male: '男性，条纹Polo衫',
  female2: '女性，棕色上衣',
  male2: '男性，灰色连帽衫',
  female3: '女性，黑色西装',
  male3: '男性，粗呢夹克',
  female4: '女性，酒红色夹克',
  male4: '男性，黑色T恤',
  pose: '姿势',
  poseGroup: '这个人的站姿',
  poseStanding: '站立',
  poseLooking: '环顾四周',
  poseTalking: '说话',
  poseListening: '倾听',
  posePhone: '看手机',
  poseWaving: '挥手',
  // #1216: a person sitting on a seat
  poseGroupSeated: '这个人的坐姿',
  poseSitting: '坐着',
  poseTexting: '发消息',
};
