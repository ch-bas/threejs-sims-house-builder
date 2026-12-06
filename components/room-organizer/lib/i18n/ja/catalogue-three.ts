import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'お気に入り',
  recent: '最近',
  addFavourite: '「{item}」をお気に入りに追加',
  removeFavourite: '「{item}」をお気に入りから削除',
  favouritesEmpty: 'カタログのアイテムに星を付けると、ここに残ります。',
  recentEmpty: '最近配置したアイテムがここに表示されます。',
  showFavourites: 'お気に入りのアイテムを表示',
  showRecent: '最近配置したアイテムを表示',
  pickColour: '家から色を拾う',
  stopPicking: '色の拾い取りをやめる',
  pickingColour: '壁、床、アイテムをクリックするとその色を使えます。Esc でやめます。',
  pickingColourTouch: '壁、床、アイテムをタップするとその色を使えます。もう一度スポイトをタップするとやめます。',
  colourTaken: '色を取得しました: {colour}',
  nothingToSample: 'そこには取得できる色がありません。',
};
