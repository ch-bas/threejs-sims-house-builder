import type { Translation } from '../core';
import type { common as en } from '../en/common';

export const common: Translation<typeof en> = {
  language: '语言',
  close: '关闭',
  cancel: '取消',
  ok: '确定',
  labelled: '{label}：',
  labelledValue: '{label}：{value}',
  documentTitle: 'Three.js 房屋建造器',
};
