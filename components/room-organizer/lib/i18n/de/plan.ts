import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Raum benennen',
  densityLegend: 'Dichte in {unit}',
  openBelow: 'offen nach unten',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Nicht maßstäblich – größer als {paper} bei 1:{denominator}, passend verkleinert',
  orientationPortrait: 'Hochformat',
  orientationLandscape: 'Querformat',
  popupBlockedPlan: 'Pop-ups sind blockiert – erlaube Pop-ups für diese Seite, um den Grundriss zu drucken.',
  popupBlockedBlueprint: 'Pop-ups sind blockiert – erlaube Pop-ups für diese Seite, um den Bauplan zu drucken.',
  printFailedPlan: 'Der Grundriss konnte nicht gedruckt werden. Schließ ein paar Tabs und versuch es noch einmal.',
  printFailedBlueprint: 'Der Bauplan konnte nicht gedruckt werden. Schließ ein paar Tabs und versuch es noch einmal.',
  printLoadFailedPlan: 'Was zum Drucken des Grundrisses nötig ist, konnte nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.',
  printLoadFailedBlueprint: 'Was zum Drucken des Bauplans nötig ist, konnte nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.',
};
