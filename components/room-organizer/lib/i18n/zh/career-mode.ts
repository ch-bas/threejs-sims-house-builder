import type { Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

export const careerMode: Translation<typeof en> = {
  modeQuestion: '想怎样开始？',
  playGame: '玩游戏',
  playGameBlurb: '客户、入住日、收入和解锁',
  buildHome: '只想建个家',
  buildHomeBlurb: '自由建造，所有工具和物品都已开放',
  back: '返回',
  menuButton: '房屋菜单：语言和模式',
  menuTitle: '房屋菜单',
  modeHeading: '模式',
  modeGame: '游戏',
  modeGameHint: '客户和入住日；规划工具暂时隐藏',
  modeHome: '自由建造',
  modeHomeHint: '拥有全部工具的自由建造',
  modeTourNote: '模式可在你自己的房屋中更改。',
  allTools: '显示全部工具',
  allToolsHint: '在游戏中也显示平面图导出、尺寸标注、摄像头、Wi-Fi 和平面图描摹',
  switchedToGame: '游戏模式。你的房屋已保留，切换回来即可继续。',
  switchedToHome: '自由建造。你的游戏已保留，切换回来即可继续。',
  switchNoRoom: '此浏览器没有空间保留这座房屋，因此模式未改变。请在“管理 → 存储”中释放一些空间。',
  switchWhileOpening: '房屋仍在打开中。请稍后再试。',
  otherHouseKeptAside: '另一模式的房屋无法读取，已作为恢复副本保留。',
};
