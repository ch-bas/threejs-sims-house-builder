import type { Translation } from '../core';
import type { whatsNew as en } from '../en/whats-new';

export const whatsNew: Translation<typeof en> = {
  title: '新機能',
  version: 'バージョン {version}',
  dismiss: '「新機能」を閉じる',
  bringBack: '「表示オプション → ヘルプ」でもう一度表示できます。',
  showMe: '場所を見る',
};
