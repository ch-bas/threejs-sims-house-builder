import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');

export const planNotes: Translation<typeof en> = {
  title: 'Notizen im Grundriss',
  intro: 'Kurze Notizen im 2D-Grundriss. Sie werden mit ihm gedruckt und exportiert.',
  addNotes: 'Notizen hinzufügen',
  stopAdding: 'Keine Notizen mehr hinzufügen',
  showNotes: 'Notizen zeigen',
  none: 'Auf dieser Etage gibt es noch keine Notizen.',
  editNote: 'Notiz bearbeiten: {text}',
  deleteNote: 'Notiz löschen: {text}',
  chipPointer: 'Klicke in den Grundriss, um eine Notiz hinzuzufügen, oder ziehe eine Notiz, um sie zu verschieben',
  chipTouch: 'Tippe in den Grundriss, um eine Notiz hinzuzufügen, oder ziehe eine Notiz, um sie zu verschieben',
  newNote: 'Neue Notiz',
  editTitle: 'Notiz bearbeiten',
  textLabel: 'Text der Notiz',
  placeholder: 'Zum Beispiel: Steckdosenhöhe prüfen',
  save: 'Speichern',
  cancel: 'Abbrechen',
  delete: 'Löschen',
  full: 'Diese Etage hat schon {max} Notizen. Lösche eine, um eine weitere hinzuzufügen.',
  houseFull: 'Dieses Haus hat schon {max} Notizen. Lösche eine, um eine weitere hinzuzufügen.',
  outside: 'Notizen gehören zwischen die Wände.',
  added: 'Notiz hinzugefügt.',
  saved: 'Notiz gespeichert.',
  moved: 'Notiz verschoben.',
  deleted: 'Notiz gelöscht.',
  stepNote: (p) => `Notiz im Grundriss bearbeiten${on(p)}`,
};
