import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** Wie die Türen aufgehen: [eine Tür, mehrere]. */
const OPENS: Readonly<Record<string, readonly [string, string]>> = {
  swing: ['aufschwingt', 'aufschwingen'],
  slide: ['zur Seite gleitet', 'zur Seite gleiten'],
  fold: ['sich auffaltet', 'sich auffalten'],
  lift: ['hochfährt', 'hochfahren'],
  mixed: ['aufgeht', 'aufgehen'],
};

function opens(how: MessageParams[string] | undefined, many: boolean): string {
  const forms = OPENS[String(how)] ?? OPENS.mixed!;
  return forms[many ? 1 : 0];
}

export const refusals: Translation<typeof en> = {
  collisionBounds: 'Ein Teil davon liegt außerhalb des Raums.',
  collisionBuilding: 'Gartenobjekte gehören nach draußen, nicht ins Haus.',
  collisionPorch: 'Es steht im Eingangsbereich, und der liegt außerhalb des Hauses.',
  collisionStairwell: 'Es steht über dem Treppenloch.',
  collisionPartition: 'Es steht in einer Innenwand.',
  collisionItem: 'Es überschneidet sich mit „{item}“.',
  collisionAnotherItem: 'Es überschneidet sich mit einem anderen Objekt.',

  pocketInOuterWall: 'Eine Schiebetür gleitet in eine Innenwand: Setz sie in eine Innenwand.',
  railPastEnd: 'Die Laufschiene der Scheunentor-Schiebetür würde über das Wandende hinausragen.',
  pocketPastEnd: 'Der Wandkasten der Schiebetür würde über das Wandende hinausragen.',
  railAcrossPorch: 'Die Laufschiene der Scheunentor-Schiebetür würde über den Eingangsbereich laufen.',
  pocketAcrossPorch: 'Der Wandkasten der Schiebetür würde über den Eingangsbereich laufen.',
  railAcrossItem: 'Die Laufschiene der Scheunentor-Schiebetür würde über „{item}“ laufen.',
  pocketAcrossItem: 'Der Wandkasten der Schiebetür würde über „{item}“ laufen.',
  railIntoWall: 'Die Laufschiene der Scheunentor-Schiebetür würde an eine Wand stoßen.',
  pocketIntoWall: 'Der Wandkasten der Schiebetür würde an eine Wand stoßen.',
  itemInRail: '„{item}“ würde im Laufweg einer Scheunentor-Schiebetür stehen.',
  itemInPocket: '„{item}“ würde im Wandkasten einer Schiebetür stehen.',

  fundsPlainAmount: 'Gib einen einfachen Betrag ein, zum Beispiel {amount}',
  fundsUpTo: 'Das Budget reicht bis höchstens {amount}',
  fundsStartAt: 'Das Budget beginnt bei {amount}',
  floorCloneOverBudget: 'Das Kopieren von „{floor}“ kauft Möbel für {amount}. {reason}',
  templateOverBudget: 'Budget überschritten: {template} kostet {price}, und nach dem Verkauf dieses Hauses bleiben {left}',
  overBudget: 'Budget überschritten: noch {left} übrig',

  doorSwingBlocked: (p: MessageParams) =>
    `Im Bereich, in dem die Tür ${opens(p.how, false)}, ${Number(p.count) === 1 ? 'steht' : 'stehen'}: ${String(p.names)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    Number(p.count) > 1
      ? `Es ${p.hung ? 'hängt' : 'steht'} im Bereich, in dem diese Türen ${opens(p.how, true)}: ${String(p.names)}.`
      : `Es ${p.hung ? 'hängt' : 'steht'} im Bereich, in dem diese Tür ${opens(p.how, false)}: ${String(p.names)}.`,

  dormersOnL: 'Gauben passen nur auf das Dach eines rechteckigen Hauses. Entferne die Gauben, bevor du die Ecke ausschneidest.',
  dormersNeedRectangle: 'Gauben passen nur auf das Dach eines rechteckigen Hauses: Schließe die Eckaussparung, um eine hinzuzufügen.',
  cutoutThroughEntrance: 'Diese Ecke würde durch den zurückgesetzten Eingang schneiden. Verschieb zuerst den Eingang.',
  stairsInCorner: '„{item}“ steht in dieser Ecke. Verschieb sie zuerst.',
  noClearSpot: 'Für „{item}“ ist kein freier Platz mehr. Schaff Platz oder entferne es zuerst.',
  wouldLandOn: '„{item}“ würde auf „{other}“ landen. Verschieb zuerst eins davon.',
  lockedWouldMove: '„{item}“ ist gesperrt und müsste verschoben werden. Entsperr es zuerst.',
  cutoutWings: 'Eine Aussparung muss auf jedem Flügel {length} Haus übrig lassen.',
  resizeWings: 'Das Haus muss neben der ausgesparten Ecke auf jedem Flügel {length} behalten.',

  groundNoteTooSmall: 'zu wenig davon ist frei',
  groundNoteOnHouse: 'das Haus verdeckt sie',
  groundNoteOnSteps: 'die Eingangsstufen verdecken sie',
  groundNoteByNeighbour: 'dort steht das Nachbarhaus',
  groundNoteOffLot: 'sie reicht über das Grundstück hinaus, {margin} m rund ums Haus',
  groundNoteOnPavement: 'sie liegt auf dem Gehweg',
  groundNoteOnSurface: 'dort liegt eine andere Gartenfläche',
  groundTooSmall: 'Zu klein für eine Gartenfläche: Zieh sie in jede Richtung mindestens 30 cm auf.',
  groundOnHouse: 'Gartenflächen gehören aufs Grundstück rund ums Haus, nicht aufs Haus.',
  groundOnSteps: 'Dort sind die Eingangsstufen: Leg die Fläche daneben.',
  groundByNeighbour: 'Dort steht das Nachbarhaus.',
  groundOffLot: 'Gartenflächen bleiben auf dem Grundstück, höchstens {margin} m vom Haus entfernt.',
  groundOnPavement: 'Der Gehweg reicht bis an die Vorderwand: Es gibt keinen Vorgarten dafür.',
  groundOnSurface: 'Das überschneidet sich mit einer anderen Gartenfläche.',
  groundTooMany: 'Ein Grundstück hat höchstens {max} Gartenflächen: Entferne zuerst eine.',

  stampWallsThere: 'Diese Wände gibt es schon.',
  stampAcrossPorch: 'Ein Raum kann nicht über den Eingangsbereich gehen: Der liegt außerhalb des Hauses.',
  stampAcrossCorner: 'Ein Raum kann nicht über die Ecke gehen: Die liegt außerhalb des Hauses.',
  floorWallsFull: 'Auf dieser Etage ist kein Platz für weitere Wände.',

  noRoomHere: 'Dort ist kein geschlossener Raum.',
  roomWithHoles: 'Ein Raum mit einem Treppenloch oder einem anderen Raum darin lässt sich noch nicht verschieben.',
  roomAgainstPorch: 'Ein Raum am Eingangsbereich oder an einem Treppenloch bleibt, wo er ist.',
  stairsStayWithRoom: '„{item}“ kann nicht mit einem Raum umziehen: Verschieb die Treppe einzeln.',
  lockedInRoom: '„{item}“ ist gesperrt: Entsperr es, um den Raum zu verschieben.',
  roomWontFit: 'Der Raum würde dort nicht ins Haus passen.',
  roomOnPorch: 'Ein Raum kann nicht im Eingangsbereich oder über einem Treppenloch stehen.',
  roomOnZone: 'Der Raum würde auf „{zone}“ landen.',
  copyOnItself: 'Die Kopie würde auf dem Raum selbst landen.',
  wallThroughRoom: 'Dort würde eine andere Wand durch den Raum laufen.',
  storeyWallsFull: 'Auf dieser Etage ist kein Platz für weitere Wände.',
  storeyItemsFull: 'Auf dieser Etage ist kein Platz für weitere Objekte.',
  storeyZonesFull: 'Auf dieser Etage ist kein Platz für weitere Zonen.',
  itemLeavesWall: '„{item}“ würde dort seine Wand verlassen.',
  itemInOuterWall: '„{item}“ würde dort in einer Außenwand landen.',
  itemOutsideHouse: '„{item}“ würde dort außerhalb des Hauses landen.',
  zoneWontFit: '„{zone}“ würde dort nicht als Zone passen.',
  itemWouldOverlap: '„{item}“ würde sich dort mit etwas überschneiden.',
  decorOverOpening: '„{decor}“ würde dann vor „{opening}“ hängen.',
  noFreeSpot: 'Hier und daneben ist kein freier Platz für die Kopie.',
  noFreeSpotBecause: 'Hier und daneben ist kein freier Platz für die Kopie. {reason}',

  openingOnWallAxis: '„{item}“ bleibt an seiner Wand ausgerichtet: Es lässt sich nur umdrehen.',
  wallItemWontFit: '„{item}“ würde nicht mehr auf diese Wand passen: Verschieb es zuerst.',
  wallBothWontFit: '„{first}“ und „{second}“ würden nicht mehr beide auf diese Wand passen: Verschieb zuerst eins davon.',
  wallDecorOverOpening: '„{decor}“ würde dann vor „{opening}“ hängen: Verschieb zuerst eins davon.',
  porchWallMoves: 'Die Rückwand des Eingangsbereichs bewegt sich mit dem Eingang.',
  wallTooShort: 'Dann wäre eine Wand zu kurz, um zu stehen.',
  wallThroughPorch: 'Eine Wand kann nicht durch den Eingangsbereich laufen: Der liegt außerhalb des Hauses.',
  wallThroughCorner: 'Eine Wand kann nicht durch die Ecke laufen: Die liegt außerhalb des Hauses.',
  wallOnWall: 'Dann läge eine Wand auf einer anderen.',
  wallPastOutside: 'Eine Wand von {length} ab hier würde über die Außenwand hinausragen.',
  porchWallGoes: 'Die Rückwand des Eingangsbereichs gehört zum Eingang: Entferne stattdessen den Eingang.',

  entranceTooNarrow: 'Die Nische passt nicht in diese Vorderwand – mach das Haus breiter.',
  entranceTooShallow: 'Die Nische passt nicht in dieses Haus – mach das Haus tiefer.',
  entranceNoStreetStorey: 'Keine Etage auf Straßenhöhe – senk die Straße ab oder füg darüber eine Etage hinzu.',
  entranceTooLow: 'Die Etage auf Straßenhöhe ist zu niedrig für einen Eingangsbereich.',
  entranceCutoutClash: 'Die Nische stößt an die ausgesparte Ecke des Hauses – verschieb sie entlang der Wand.',

  gardenOnGround: 'Gartenobjekte gehören ins Erdgeschoss',
  closeDialogFirst: 'Schließ zuerst den offenen Dialog und versuch es dann noch einmal mit der Datei.',
  backupTooLarge: 'Diese Sicherung ist zu groß, um sie hier zu öffnen ({size} MB; Sicherungen bis {limit} MB).',
  dropOneFile: 'Leg immer nur eine Datei ab.',
  openOneFile: 'Öffne immer nur eine Datei.',
  dropNotHouseFile: '„{file}“ ist keine Hausdatei. Leg ein Haus oder eine Sicherung als .json ab.',
  openNotHouseFile: '„{file}“ ist keine Hausdatei. Öffne ein Haus oder eine Sicherung als .json.',
  notWhileExploring: 'Nicht beim Erkunden – wechsle zu GESTALTEN oder EINRICHTEN, um das Haus zu ändern',
  notWhileTouring: 'Ein geteiltes Haus – behalte eine Kopie, um es zu bearbeiten',

  zoneOnPorch: 'Der Eingangsbereich liegt außerhalb des Hauses und kann keine Zone sein.',
  zoneInCorner: 'Diese Ecke liegt außerhalb des Hauses und kann keine Zone sein.',

  dimensionsFull: 'Eine Etage hat höchstens {max} angeheftete Maße: Löse zuerst eins.',
  dimensionCantPin: 'Dieses Maß lässt sich nicht anheften.',
  dimensionPinned: '{length} im Grundriss angeheftet',
  dimensionUnpinned: 'Maß gelöst.',

  runLabel: '{length} · {count} × {item}',
  runBlocked: '„{item}“ im Weg',
};
