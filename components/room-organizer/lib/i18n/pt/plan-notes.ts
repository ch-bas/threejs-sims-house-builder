import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');

export const planNotes: Translation<typeof en> = {
  title: 'Notas da planta',
  intro: 'Notas curtas na planta 2D. Elas são impressas e exportadas com ela.',
  addNotes: 'Adicionar notas',
  stopAdding: 'Parar de adicionar notas',
  showNotes: 'Mostrar notas',
  none: 'Ainda não há notas neste andar.',
  editNote: 'Editar nota: {text}',
  deleteNote: 'Excluir nota: {text}',
  chipPointer: 'Clique na planta para adicionar uma nota ou arraste uma nota para movê-la',
  chipTouch: 'Toque na planta para adicionar uma nota ou arraste uma nota para movê-la',
  newNote: 'Nova nota',
  editTitle: 'Editar nota',
  textLabel: 'Texto da nota',
  placeholder: 'Por exemplo: verificar a altura das tomadas',
  save: 'Salvar',
  cancel: 'Cancelar',
  delete: 'Excluir',
  full: 'Este andar já tem {max} notas. Exclua uma para adicionar outra.',
  houseFull: 'Esta casa já tem {max} notas. Exclua uma para adicionar outra.',
  outside: 'As notas ficam dentro das paredes.',
  added: 'Nota adicionada.',
  saved: 'Nota salva.',
  moved: 'Nota movida.',
  deleted: 'Nota excluída.',
  stepNote: (p) => `editar uma nota da planta${on(p)}`,
};
