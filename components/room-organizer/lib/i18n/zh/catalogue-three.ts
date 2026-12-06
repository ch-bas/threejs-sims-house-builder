import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: '收藏',
  recent: '最近',
  addFavourite: '将“{item}”加入收藏',
  removeFavourite: '将“{item}”移出收藏',
  favouritesEmpty: '为目录中的物品加星标，即可保存在这里。',
  recentEmpty: '你最近放置的物品会显示在这里。',
  showFavourites: '显示收藏的物品',
  showRecent: '显示最近放置的物品',
  pickColour: '从房屋中吸取颜色',
  stopPicking: '停止吸取颜色',
  pickingColour: '点击墙、地面或物品即可取用其颜色，按 Esc 停止。',
  pickingColourTouch: '点按墙、地面或物品即可取用其颜色，再次点按吸管即可停止。',
  colourTaken: '已取用颜色：{colour}',
  nothingToSample: '那里没有可取用的颜色。',
};
