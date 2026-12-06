import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "你的照片",
  choose: "使用我的照片…",
  change: "更换照片…",
  remove: "移除照片",
  floorImage: "地面图片",
  wallImage: "墙面图片",
  chooseImage: "使用我的图片…",
  changeImage: "更换图片…",
  removeImage: "移除图片",
  tileWidth: "瓷砖宽度",
  tileHeight: "瓷砖高度",
  tileHint: "一块瓷砖的实际尺寸，例如 {example}。",
  tileRange: "瓷砖每边在 {min} 到 {max} 之间。",
  working: "正在读取图片…",
  notImage: "该文件不是图片。",
  unreadable: "无法读取该图片。",
  sessionOnly: "此浏览器无法保存该图片，它只会显示到页面关闭为止。",
  shareNote: "分享链接不包含你的图片：那里显示的是它们的颜色。",
};
