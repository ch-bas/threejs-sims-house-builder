import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? `（${p.floor}）` : '');

export const planNotes: Translation<typeof en> = {
  title: '間取り図のメモ',
  intro: '2D 間取り図に付ける短いメモです。間取り図と一緒に印刷・書き出しされます。',
  addNotes: 'メモを追加',
  stopAdding: 'メモの追加をやめる',
  showNotes: 'メモを表示',
  none: 'この階にはまだメモがありません。',
  editNote: 'メモを編集：{text}',
  deleteNote: 'メモを削除：{text}',
  chipPointer: '間取り図をクリックしてメモを追加するか、メモをドラッグして移動します',
  chipTouch: '間取り図をタップしてメモを追加するか、メモをドラッグして移動します',
  newNote: '新しいメモ',
  editTitle: 'メモを編集',
  textLabel: 'メモの内容',
  placeholder: '例：コンセントの高さを確認',
  save: '保存',
  cancel: 'キャンセル',
  delete: '削除',
  full: 'この階にはすでに {max} 件のメモがあります。追加するには 1 件削除してください。',
  houseFull: 'この家にはすでに {max} 件のメモがあります。追加するには 1 件削除してください。',
  outside: 'メモは壁の内側に置いてください。',
  added: 'メモを追加しました。',
  saved: 'メモを保存しました。',
  moved: 'メモを移動しました。',
  deleted: 'メモを削除しました。',
  stepNote: (p) => `間取り図のメモを編集${on(p)}`,
};
