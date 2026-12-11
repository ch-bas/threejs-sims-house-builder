import type { MessageParams, Translation } from '../core';
import type { planNotes as en } from '../en/plan-notes';

const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');

export const planNotes: Translation<typeof en> = {
  title: 'Notes sur le plan',
  intro: 'De courtes notes sur le plan 2D. Elles s’impriment et s’exportent avec lui.',
  addNotes: 'Ajouter des notes',
  stopAdding: 'Arrêter d’ajouter des notes',
  showNotes: 'Afficher les notes',
  none: 'Aucune note à cet étage pour l’instant.',
  editNote: 'Modifier la note : {text}',
  deleteNote: 'Supprimer la note : {text}',
  chipPointer: 'Cliquez sur le plan pour ajouter une note, ou faites glisser une note pour la déplacer',
  chipTouch: 'Touchez le plan pour ajouter une note, ou faites glisser une note pour la déplacer',
  newNote: 'Nouvelle note',
  editTitle: 'Modifier la note',
  textLabel: 'Texte de la note',
  placeholder: 'Par exemple : vérifier la hauteur des prises',
  save: 'Enregistrer',
  cancel: 'Annuler',
  delete: 'Supprimer',
  full: 'Cet étage a déjà {max} notes. Supprimez-en une pour en ajouter une autre.',
  houseFull: 'Cette maison a déjà {max} notes. Supprimez-en une pour en ajouter une autre.',
  outside: 'Les notes se placent à l’intérieur des murs.',
  added: 'Note ajoutée.',
  saved: 'Note enregistrée.',
  moved: 'Note déplacée.',
  deleted: 'Note supprimée.',
  stepNote: (p) => `modifier une note du plan${on(p)}`,
};
