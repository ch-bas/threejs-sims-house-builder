import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');

export const planNotes: Translation<typeof en> = {
  title: 'Plan notları',
  intro: '2D plandaki kısa notlar. Planla birlikte yazdırılır ve dışa aktarılır.',
  addNotes: 'Not ekle',
  stopAdding: 'Not eklemeyi bırak',
  showNotes: 'Notları göster',
  none: 'Bu katta henüz not yok.',
  editNote: 'Notu düzenle: {text}',
  deleteNote: 'Notu sil: {text}',
  chipPointer: 'Not eklemek için plana tıklayın ya da taşımak için bir notu sürükleyin',
  chipTouch: 'Not eklemek için plana dokunun ya da taşımak için bir notu sürükleyin',
  newNote: 'Yeni not',
  editTitle: 'Notu düzenle',
  textLabel: 'Not metni',
  placeholder: 'Örneğin: priz yüksekliğini kontrol edin',
  save: 'Kaydet',
  cancel: 'İptal',
  delete: 'Sil',
  full: 'Bu katta zaten {max} not var. Yeni bir not eklemek için birini silin.',
  houseFull: 'Bu evde zaten {max} not var. Yeni bir not eklemek için birini silin.',
  outside: 'Notlar duvarların içinde olmalıdır.',
  added: 'Not eklendi.',
  saved: 'Not kaydedildi.',
  moved: 'Not taşındı.',
  deleted: 'Not silindi.',
  stepNote: (p) => `bir plan notunu düzenleme${on(p)}`,
};
