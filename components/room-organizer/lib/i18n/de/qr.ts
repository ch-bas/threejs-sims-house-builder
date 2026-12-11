import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: 'QR-Code',
  buttonHint: 'Einen QR-Code mit dem Link zu diesem Haus zeigen, um es auf einem Handy zu öffnen',
  arButton: 'AR auf dem Handy',
  arButtonHint: 'Dieser Computer kann kein AR zeigen: Scanne einen Code, um das Haus auf deinem Handy zu öffnen, bereit für AR',
  shareTitle: 'Mit QR-Code teilen',
  arTitle: 'Auf dem Handy in AR ansehen',
  shareHint: 'Scanne den Code mit einer Handykamera, um dieses Haus zu öffnen.',
  arHint: 'Scanne den Code mit der Kamera deines Handys. Das Haus öffnet sich dort, und „In AR ansehen“ ist startbereit.',
  preparing: 'Code wird erstellt …',
  codeLabel: 'QR-Code mit dem Link zu diesem Haus',
  linkLabel: 'Link zu diesem Haus',
  copyLink: 'Link kopieren',
  linkCopied: 'Link kopiert',
  planLeftOut: 'Das Grundrissbild ist nicht im Link enthalten.',
  tooLong: 'Der Link zu diesem Haus ist {length} Zeichen lang, zu lang für einen QR-Code (höchstens {max}). Teile stattdessen den Link oder die Hausdatei.',
  tooLargeForLink: 'Dieses Haus ist zu groß für einen Link und damit auch für einen QR-Code. Teile stattdessen die Hausdatei.',
  failed: 'Der Code konnte nicht erstellt werden.',
  notLoaded: 'Der QR-Code-Ersteller konnte nicht geladen werden. Prüfe deine Verbindung und versuch es noch einmal.',
  noArHere: 'Dieser Browser kann kein AR starten. Öffne den Link auf einem iPhone, iPad oder Android-Handy mit AR.',
};
