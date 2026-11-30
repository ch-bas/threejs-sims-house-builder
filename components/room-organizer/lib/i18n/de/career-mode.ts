import type { Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

export const careerMode: Translation<typeof en> = {
  modeQuestion: 'Wie möchtest du anfangen?',
  playGame: 'Das Spiel spielen',
  playGameBlurb: 'Kunden, Einzugstag, Einnahmen und Freischaltungen',
  buildHome: 'Einfach ein Zuhause bauen',
  buildHomeBlurb: 'Der freie Baumodus, alle Werkzeuge und Objekte offen',
  back: 'Zurück',
  menuButton: 'Hausmenü: Sprache und Modus',
  menuTitle: 'Hausmenü',
  modeHeading: 'Modus',
  modeGame: 'Spiel',
  modeGameHint: 'Kunden und Einzugstag; die Planungswerkzeuge treten zurück',
  modeHome: 'Hausbau',
  modeHomeHint: 'Der freie Baumodus mit allen Werkzeugen',
  modeTourNote: 'Den Modus kannst du in deinem eigenen Haus ändern.',
  allTools: 'Alle Werkzeuge zeigen',
  allToolsHint: 'Plan-Exporte, Maße, Kameras, WLAN und Grundriss-Vorlagen auch im Spiel',
  switchedToGame: 'Spielmodus. Dein Zuhause bleibt erhalten, bis du zurückwechselst.',
  switchedToHome: 'Hausbau. Dein Spiel bleibt erhalten, bis du zurückwechselst.',
  switchNoRoom: 'In diesem Browser ist kein Platz, um dieses Haus beiseitezulegen, daher bleibt der Modus, wie er ist. Mach unter Verwalten → Speicher etwas Platz frei.',
  switchWhileOpening: 'Dein Haus wird noch geöffnet. Versuch es gleich noch einmal.',
  otherHouseKeptAside: 'Das Haus des anderen Modus ließ sich nicht lesen und wurde als wiederhergestellte Kopie aufbewahrt.',
};
