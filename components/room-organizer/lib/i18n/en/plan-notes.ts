import type { MessageParams } from '../core';

/** The storey, when the house has several. */
const on = (p: MessageParams): string => (p.floor !== undefined ? ` on ${p.floor}` : '');

/** Text notes on the 2D plan (#1181). */
export const planNotes = {
  // panels/plan-notes-panel.tsx
  title: 'Plan notes',
  intro: 'Short notes on the 2D plan. They print and export with it.',
  addNotes: 'Add notes',
  stopAdding: 'Stop adding notes',
  showNotes: 'Show notes',
  none: 'No notes on this floor yet.',
  /** text: the note's own text. */
  editNote: 'Edit note: {text}',
  /** text: the note's own text. */
  deleteNote: 'Delete note: {text}',
  // panels/plan-notes-layer.tsx: the tool's chip and the note editor
  chipPointer: 'Click the plan to add a note, or drag a note to move it',
  chipTouch: 'Tap the plan to add a note, or drag a note to move it',
  newNote: 'New note',
  editTitle: 'Edit note',
  textLabel: 'Note text',
  placeholder: 'For example: check socket height',
  save: 'Save',
  cancel: 'Cancel',
  delete: 'Delete',
  // Notices (lib/editor-notices)
  /** max: a number, already formatted. */
  full: 'This floor already has {max} notes. Delete one to add another.',
  /** max: a number, already formatted. */
  houseFull: 'This house already has {max} notes. Delete one to add another.',
  outside: 'Notes go inside the walls.',
  added: 'Note added.',
  saved: 'Note saved.',
  moved: 'Note moved.',
  deleted: 'Note deleted.',
  // lib/history-label.ts: what undo would take back
  stepNote: (p: MessageParams) => `edit a plan note${on(p)}`,
};
