import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? ` di ${p.floor}` : '');

export const planNotes: Translation<typeof en> = {
  title: 'Catatan denah',
  intro: 'Catatan singkat di denah 2D. Catatan ikut dicetak dan diekspor bersama denah.',
  addNotes: 'Tambah catatan',
  stopAdding: 'Berhenti menambah catatan',
  showNotes: 'Tampilkan catatan',
  none: 'Belum ada catatan di lantai ini.',
  editNote: 'Edit catatan: {text}',
  deleteNote: 'Hapus catatan: {text}',
  chipPointer: 'Klik denah untuk menambah catatan, atau seret catatan untuk memindahkannya',
  chipTouch: 'Ketuk denah untuk menambah catatan, atau seret catatan untuk memindahkannya',
  newNote: 'Catatan baru',
  editTitle: 'Edit catatan',
  textLabel: 'Teks catatan',
  placeholder: 'Misalnya: periksa tinggi stopkontak',
  save: 'Simpan',
  cancel: 'Batal',
  delete: 'Hapus',
  full: 'Lantai ini sudah punya {max} catatan. Hapus satu untuk menambah yang lain.',
  houseFull: 'Rumah ini sudah punya {max} catatan. Hapus satu untuk menambah yang lain.',
  outside: 'Catatan harus berada di dalam dinding.',
  added: 'Catatan ditambahkan.',
  saved: 'Catatan disimpan.',
  moved: 'Catatan dipindahkan.',
  deleted: 'Catatan dihapus.',
  stepNote: (p) => `edit catatan denah${on(p)}`,
};
