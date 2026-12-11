import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? `（${p.floor}）` : '');

export const planNotes: Translation<typeof en> = {
  title: '平面图备注',
  intro: '2D 平面图上的简短备注，会随平面图一起打印和导出。',
  addNotes: '添加备注',
  stopAdding: '停止添加备注',
  showNotes: '显示备注',
  none: '此楼层还没有备注。',
  editNote: '编辑备注：{text}',
  deleteNote: '删除备注：{text}',
  chipPointer: '点击平面图添加备注，或拖动备注来移动它',
  chipTouch: '轻点平面图添加备注，或拖动备注来移动它',
  newNote: '新备注',
  editTitle: '编辑备注',
  textLabel: '备注文字',
  placeholder: '例如：检查插座高度',
  save: '保存',
  cancel: '取消',
  delete: '删除',
  full: '此楼层已有 {max} 条备注。请先删除一条再添加。',
  houseFull: '这栋房子已有 {max} 条备注。请先删除一条再添加。',
  outside: '备注只能放在墙内。',
  added: '已添加备注。',
  saved: '已保存备注。',
  moved: '已移动备注。',
  deleted: '已删除备注。',
  stepNote: (p) => `编辑平面图备注${on(p)}`,
};
