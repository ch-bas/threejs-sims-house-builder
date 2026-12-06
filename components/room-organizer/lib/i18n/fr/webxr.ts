import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "Cet objet en RA (1:1)",
  viewItemHint: "L’objet sélectionné à sa taille réelle, pour voir s’il tient dans votre pièce",
  searching: "Déplacez lentement votre téléphone pour trouver une table ou le sol.",
  tapToPlace: "Touchez pour le poser sur l’anneau.",
  placed: "Touchez un autre endroit pour le déplacer.",
  startFailed: "La RA n’a pas pu démarrer. Réessayez et autorisez la caméra si on vous le demande.",
  itemFailed: "Impossible de créer le modèle RA de cet objet.",
};
