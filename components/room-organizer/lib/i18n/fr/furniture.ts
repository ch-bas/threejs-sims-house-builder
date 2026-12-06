/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "Mes meubles",
  intro: "Ajoutez un meuble que vous possédez déjà, à sa taille réelle. Les meubles enregistrés se placent comme n’importe quel objet.",
  empty: "Aucun meuble pour l’instant.",
  newPiece: "Nouveau meuble",
  closeForm: "Fermer le formulaire",
  name: "Nom",
  shape: "Forme",
  shapeBox: "Pavé",
  shapeLShape: "En L",
  shapeCylinder: "Cylindre",
  width: "Largeur",
  depth: "Profondeur",
  height: "Hauteur",
  colour: "Couleur",
  category: "Catégorie",
  price: "Prix",
  sizeHint: "Saisissez des mètres ou des pieds et pouces, par exemple 2,1 m ou 6' 11\".",
  save: "Enregistrer dans Mes meubles",
  placeHint: "{name} — cliquez pour le prendre, puis cliquez de nouveau pour le poser, ou appuyez sur Entrée pour le placer et le positionner au clavier",
  deleteNamed: "Supprimer {name}",
  deleteTitle: "Supprimer « {name} » ?",
  deleteBody: "Il quitte Mes meubles. Les exemplaires déjà placés restent dans la maison.",
  delete: "Supprimer",
  saved: "« {name} » enregistré dans Mes meubles.",
  noName: "Donnez un nom au meuble.",
  badWidth: "Saisissez une largeur entre {min} et {max}.",
  badDepth: "Saisissez une profondeur entre {min} et {max}.",
  badHeight: "Saisissez une hauteur entre {min} et {max}.",
  badPrice: "Saisissez un prix entre {min} et {max}.",
  full: "Mes meubles est plein : supprimez d’abord un meuble.",
  notSaved: "Il n’y a plus de place dans le stockage de ce navigateur pour ce meuble.",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { one: "{count} meuble de Mes meubles", other: "{count} meubles de Mes meubles" }),
  skippedPieces: (p) => plural(n(p), { one: "{count} meuble de Mes meubles : la liste est pleine", other: "{count} meubles de Mes meubles : la liste est pleine" }),
  failedPieces: "Mes meubles",
  notInGame: 'Vos propres meubles ne peuvent pas être placés en mode de jeu.',
};
