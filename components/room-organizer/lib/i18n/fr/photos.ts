import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "Votre photo",
  choose: "Utiliser ma photo…",
  change: "Changer de photo…",
  remove: "Retirer la photo",
  floorImage: "Image du sol",
  wallImage: "Image des murs",
  chooseImage: "Utiliser mon image…",
  changeImage: "Changer d’image…",
  removeImage: "Retirer l’image",
  tileWidth: "Largeur du carreau",
  tileHeight: "Hauteur du carreau",
  tileHint: "La taille réelle d’un carreau, par exemple {example}.",
  tileRange: "Un carreau mesure entre {min} et {max} de côté.",
  working: "Lecture de l’image…",
  notImage: "Ce fichier n’est pas une image.",
  unreadable: "Cette image n’a pas pu être lue.",
  sessionOnly: "Ce navigateur n’a pas pu garder l’image : elle reste visible jusqu’à la fermeture de la page.",
  shareNote: "Les liens partagés ne transportent pas vos images : leurs couleurs s’affichent à la place.",
};
