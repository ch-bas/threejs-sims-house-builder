import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "房屋概要",
  menuEntryHint: "以文字呈现整栋房屋，供读屏软件使用：楼层、房间、门、窗和家具",
  title: "房屋概要",
  intro: "以文字呈现“{house}”：每个楼层、其中的房间、房间的门窗以及里面的家具。",
  untitled: "未命名房屋",
  overview: "概览",
  footprint: "占地",
  footprintL: "L 形，{area}（在 {size} 范围内）",
  storeys: "楼层",
  rooms: "房间",
  doors: "门",
  windows: "窗",
  furniture: "家具",
  size: "尺寸",
  roomNumber: "房间 {number}",
  sizeAndArea: "{size}，{area}",
  itemCount: "{item} × {count}",
  noFurniture: "没有家具。",
  elsewhere: "本楼层其他位置",
  outside: "室外",
  emptyStorey: "这个楼层还没有任何东西。",
  noRooms: "这个楼层没有找到房间。",
};
