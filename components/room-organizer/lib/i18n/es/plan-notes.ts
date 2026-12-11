import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');

export const planNotes: Translation<typeof en> = {
  title: 'Notas del plano',
  intro: 'Notas breves en el plano 2D. Se imprimen y exportan con él.',
  addNotes: 'Añadir notas',
  stopAdding: 'Dejar de añadir notas',
  showNotes: 'Mostrar notas',
  none: 'Todavía no hay notas en esta planta.',
  editNote: 'Editar nota: {text}',
  deleteNote: 'Eliminar nota: {text}',
  chipPointer: 'Haz clic en el plano para añadir una nota, o arrastra una nota para moverla',
  chipTouch: 'Toca el plano para añadir una nota, o arrastra una nota para moverla',
  newNote: 'Nueva nota',
  editTitle: 'Editar nota',
  textLabel: 'Texto de la nota',
  placeholder: 'Por ejemplo: comprobar la altura de los enchufes',
  save: 'Guardar',
  cancel: 'Cancelar',
  delete: 'Eliminar',
  full: 'Esta planta ya tiene {max} notas. Elimina una para añadir otra.',
  houseFull: 'Esta casa ya tiene {max} notas. Elimina una para añadir otra.',
  outside: 'Las notas van dentro de las paredes.',
  added: 'Nota añadida.',
  saved: 'Nota guardada.',
  moved: 'Nota movida.',
  deleted: 'Nota eliminada.',
  stepNote: (p) => `editar una nota del plano${on(p)}`,
};
