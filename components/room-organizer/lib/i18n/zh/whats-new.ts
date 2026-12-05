import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: '新功能',
  version: '版本 {version}',
  dismiss: '关闭新功能介绍',
  bringBack: '可在“视图选项 → 帮助”中再次打开。',
  showMe: '带我看看',
};
