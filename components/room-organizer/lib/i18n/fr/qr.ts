import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: 'Code QR',
  buttonHint: 'Afficher un code QR du lien de cette maison, pour l’ouvrir sur un téléphone',
  arButton: 'RA sur votre téléphone',
  arButtonHint: 'Cet ordinateur ne peut pas afficher la RA : scannez un code pour ouvrir la maison sur votre téléphone, prête pour la RA',
  shareTitle: 'Partager avec un code QR',
  arTitle: 'Voir en RA sur votre téléphone',
  shareHint: 'Scannez le code avec l’appareil photo d’un téléphone pour ouvrir cette maison.',
  arHint: 'Scannez le code avec l’appareil photo de votre téléphone. La maison s’y ouvre, avec « Voir en RA » prêt à démarrer.',
  preparing: 'Création du code…',
  codeLabel: 'Code QR du lien vers cette maison',
  linkLabel: 'Lien vers cette maison',
  copyLink: 'Copier le lien',
  linkCopied: 'Lien copié',
  planLeftOut: 'L’image du plan n’est pas dans le lien.',
  tooLong: 'Le lien de cette maison compte {length} caractères, trop pour un code QR (au plus {max}). Partagez plutôt le lien ou le fichier de la maison.',
  tooLargeForLink: 'Cette maison est trop grande pour un lien, donc aussi pour un code QR. Partagez plutôt le fichier de la maison.',
  failed: 'Le code n’a pas pu être créé.',
  notLoaded: 'Impossible de charger le créateur de code QR. Vérifiez votre connexion et réessayez.',
  noArHere: 'Ce navigateur ne peut pas lancer la RA. Ouvrez le lien sur un iPhone, un iPad ou un téléphone Android compatible RA.',
};
