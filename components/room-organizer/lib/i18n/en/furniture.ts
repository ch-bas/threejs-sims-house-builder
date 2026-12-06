/** My furniture (#1110): the player's own pieces, their form, and what a backup says of them. */
import { type MessageParams, plural } from '../core';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture = {
  // panels/my-furniture-panel.tsx
  title: 'My furniture',
  intro: 'Add a piece you already own at its real size. Saved pieces are placed like any item.',
  empty: 'No pieces yet.',
  newPiece: 'New piece',
  closeForm: 'Close the form',
  name: 'Name',
  shape: 'Shape',
  shapeBox: 'Box',
  shapeLShape: 'L-shape',
  shapeCylinder: 'Cylinder',
  width: 'Width',
  depth: 'Depth',
  height: 'Height',
  colour: 'Colour',
  category: 'Category',
  price: 'Price',
  sizeHint: 'Type metres or feet and inches, such as 2.1 m or 6\' 11".',
  save: 'Save to My furniture',
  placeHint: '{name} — click to pick it up and click again to place it, or press Enter to place and position it with the keyboard',
  deleteNamed: 'Delete {name}',
  deleteTitle: 'Delete “{name}”?',
  deleteBody: 'It leaves My furniture. Pieces of it already placed stay in the house.',
  delete: 'Delete',
  saved: 'Saved “{name}” to My furniture.',
  noName: 'Give the piece a name.',
  badWidth: 'Type a width between {min} and {max}.',
  badDepth: 'Type a depth between {min} and {max}.',
  badHeight: 'Type a height between {min} and {max}.',
  badPrice: 'Type a price between {min} and {max}.',
  full: 'My furniture is full: delete a piece first.',
  notSaved: 'There’s no room left in this browser’s storage for the piece.',
  pieceLine: '{shape} · {size} × {height} · {price}',

  // lib/backup.ts, lib/backup-file.ts: what a backup holds and what a restore added
  countPieces: (p: MessageParams) => plural(n(p), { one: '{count} piece of My furniture', other: '{count} pieces of My furniture' }),
  skippedPieces: (p: MessageParams) => plural(n(p), { one: '{count} piece of My furniture: the list is full', other: '{count} pieces of My furniture: the list is full' }),
  failedPieces: 'My furniture',
  // lib/career/unlocks.ts: the career never opens the player's own pieces
  notInGame: 'Your own furniture can’t be placed in Game mode.',
};
