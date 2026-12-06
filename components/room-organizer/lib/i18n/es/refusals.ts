import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** How the doors open: [one door, several]. */
const OPENS: Readonly<Record<string, readonly [string, string]>> = {
  swing: ['gira al abrirse', 'giran al abrirse'],
  slide: ['se desliza al abrirse', 'se deslizan al abrirse'],
  fold: ['se pliega al abrirse', 'se pliegan al abrirse'],
  lift: ['se levanta al abrirse', 'se levantan al abrirse'],
  mixed: ['se abre', 'se abren'],
};

function opens(how: MessageParams[string] | undefined, many: boolean): string {
  const forms = OPENS[String(how)] ?? OPENS.mixed!;
  return forms[many ? 1 : 0];
}

export const refusals: Translation<typeof en> = {
  // Why an item shows red (lib/collision-reason)
  collisionBounds: 'Una parte queda fuera de la habitación.',
  collisionBuilding: 'Los objetos de exterior van fuera de la casa.',
  collisionPorch: 'Está en el porche, que queda fuera de la casa.',
  collisionStairwell: 'Está sobre el hueco de la escalera.',
  collisionPartition: 'Está dentro de un tabique.',
  collisionItem: 'Se superpone con «{item}».',
  collisionAnotherItem: 'Se superpone con otro objeto.',

  // Barn and pocket door tracks (lib/opening-walls)
  pocketInOuterWall: 'Una puerta corredera empotrada se desliza dentro de un tabique: colócala en una pared interior.',
  railPastEnd: 'El riel de la puerta de granero sobrepasaría el final de la pared.',
  pocketPastEnd: 'El cajón de la puerta corredera empotrada sobrepasaría el final de la pared.',
  railAcrossPorch: 'El riel de la puerta de granero atravesaría el porche.',
  pocketAcrossPorch: 'El cajón de la puerta corredera empotrada atravesaría el porche.',
  railAcrossItem: 'El riel de la puerta de granero pasaría por encima de «{item}».',
  pocketAcrossItem: 'El cajón de la puerta corredera empotrada atravesaría «{item}».',
  railIntoWall: 'El riel de la puerta de granero chocaría con una pared.',
  pocketIntoWall: 'El cajón de la puerta corredera empotrada chocaría con una pared.',
  itemInRail: '«{item}» quedaría en el riel de la puerta de granero.',
  itemInPocket: '«{item}» quedaría en el cajón de la puerta corredera empotrada.',

  // Funds and the hard budget (lib/budget)
  fundsPlainAmount: 'Los fondos admiten solo una cantidad, como {amount}',
  fundsUpTo: 'Los fondos llegan hasta {amount}',
  fundsStartAt: 'Los fondos empiezan en {amount}',
  floorCloneOverBudget: 'Clonar {floor} compra {amount} en muebles. {reason}',
  templateOverBudget: 'Presupuesto superado: {template} cuesta {price} y quedan {left} al revender esta casa',
  overBudget: 'Presupuesto superado: quedan {left}',

  // Door swings (lib/door-clearance). `names` is the joined list, `count` how many, `how` swing/slide/fold/lift/mixed.
  doorSwingBlocked: (p: MessageParams) =>
    `Donde la puerta ${opens(p.how, false)} hay: ${String(p.names)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    `${p.hung ? 'Cuelga' : 'Está'} donde ${
      Number(p.count) > 1 ? `estas puertas ${opens(p.how, true)}` : `esta puerta ${opens(p.how, false)}`
    }: ${String(p.names)}.`,

  // The corner cut-out (lib/cutout)
  dormersOnL:
    'Las buhardillas solo van en el tejado de una casa rectangular. Quita las buhardillas antes de recortar la esquina.',
  dormersNeedRectangle:
    'Las buhardillas solo van en el tejado de una casa rectangular: rellena el recorte de la esquina para añadir una.',
  cutoutThroughEntrance: 'Esa esquina atravesaría la entrada retranqueada. Mueve primero la entrada.',
  stairsInCorner: 'El objeto «{item}» está en esa esquina. Muévelo primero.',
  noClearSpot: 'No queda ningún sitio libre para el objeto «{item}». Haz espacio o quítalo primero.',
  wouldLandOn: '«{item}» acabaría sobre «{other}». Mueve primero uno de los dos.',
  lockedWouldMove: 'El objeto «{item}» está bloqueado y tendría que moverse. Desbloquéalo primero.',
  cutoutWings: 'Un recorte tiene que dejar {length} de casa en cada ala.',
  resizeWings: 'La casa tiene que conservar {length} en cada ala junto a su esquina recortada.',

  // Garden surfaces (lib/grounds): why one isn't shown, and why one isn't laid
  groundNoteTooSmall: 'queda muy poca parte libre',
  groundNoteOnHouse: 'la casa la cubre',
  groundNoteOnSteps: 'los escalones del porche la cubren',
  groundNoteByNeighbour: 'ahí está la casa vecina',
  groundNoteOffLot: 'se sale del terreno, a {margin} m alrededor de la casa',
  groundNoteOnPavement: 'está sobre la acera',
  groundNoteOnSurface: 'ahí hay otra superficie de jardín',
  groundTooSmall: 'Demasiado pequeña para una superficie de jardín: arrastra al menos 30 cm en cada dirección.',
  groundOnHouse: 'Las superficies de jardín van en el terreno alrededor de la casa, no sobre ella.',
  groundOnSteps: 'Ahí están los escalones del porche: coloca la superficie junto a ellos.',
  groundByNeighbour: 'Ahí está la casa vecina.',
  groundOffLot: 'Las superficies de jardín se quedan en el terreno, a menos de {margin} m de la casa.',
  groundOnPavement: 'La acera llega hasta la pared delantera: no hay jardín delantero donde colocarla.',
  groundOnSurface: 'Se superpone con otra superficie de jardín.',
  groundTooMany: 'Un terreno admite como máximo {max} superficies de jardín: quita una primero.',

  // Room stamps (lib/room-stamp)
  stampWallsThere: 'Esas paredes ya existen.',
  stampAcrossPorch: 'Una habitación no puede atravesar el porche: queda fuera de la casa.',
  stampAcrossCorner: 'Una habitación no puede atravesar la esquina: queda fuera de la casa.',
  floorWallsFull: 'Esta planta ya tiene todas las paredes que admite.',

  // Moving, copying and mirroring a room (lib/room-transfer)
  noRoomHere: 'Ahí no hay ninguna habitación cerrada.',
  roomWithHoles: 'Una habitación con un hueco de escalera u otra habitación dentro aún no se puede mover.',
  roomAgainstPorch: 'Una habitación junto al porche o a un hueco de escalera se queda donde está.',
  stairsStayWithRoom: '«{item}» no se puede mover con una habitación: mueve la escalera por separado.',
  lockedInRoom: 'El objeto «{item}» está bloqueado: desbloquéalo para mover la habitación.',
  roomWontFit: 'La habitación no cabría dentro de la casa ahí.',
  roomOnPorch: 'Una habitación no puede estar en el porche ni sobre un hueco de escalera.',
  roomOnZone: 'La habitación acabaría sobre {zone}.',
  copyOnItself: 'La copia acabaría sobre la propia habitación.',
  wallThroughRoom: 'Ahí otra pared atravesaría la habitación.',
  storeyWallsFull: 'Esta planta ya tiene todas las paredes que admite.',
  storeyItemsFull: 'Esta planta ya tiene todos los objetos que admite.',
  storeyZonesFull: 'Esta planta ya tiene todas las zonas que admite.',
  itemLeavesWall: '«{item}» se saldría de su pared ahí.',
  itemInOuterWall: '«{item}» acabaría en una pared exterior ahí.',
  itemOutsideHouse: '«{item}» acabaría fuera de la casa ahí.',
  zoneWontFit: '{zone} no cabría ahí como zona.',
  itemWouldOverlap: '«{item}» se superpondría con algo ahí.',
  decorOverOpening: '«{decor}» acabaría sobre «{opening}».',
  noFreeSpot: 'No hay ningún sitio libre para la copia aquí ni al lado.',
  noFreeSpotBecause: 'No hay ningún sitio libre para la copia aquí ni al lado. {reason}',

  // Moving walls (lib/wall-edit, hooks/use-wall-edit, hooks/use-wall-draft)
  openingOnWallAxis: 'El objeto «{item}» se mantiene alineado con su pared: solo se le puede dar la vuelta.',
  wallItemWontFit: 'El objeto «{item}» ya no cabría en esa pared: muévelo primero.',
  wallBothWontFit: '«{first}» y «{second}» ya no cabrían los dos en esa pared: mueve uno primero.',
  wallDecorOverOpening: '«{decor}» acabaría sobre «{opening}»: mueve uno primero.',
  porchWallMoves: 'La pared trasera del porche se mueve con la entrada.',
  wallTooShort: 'Eso dejaría una pared demasiado corta para sostenerse.',
  wallThroughPorch: 'Una pared no puede atravesar el porche: queda fuera de la casa.',
  wallThroughCorner: 'Una pared no puede atravesar la esquina: queda fuera de la casa.',
  wallOnWall: 'Eso pondría una pared encima de otra.',
  wallPastOutside: 'Una pared de {length} desde aquí sobrepasa la pared exterior.',
  porchWallGoes: 'La pared trasera del porche va con la entrada: quita la entrada en su lugar.',

  // The recessed entrance (lib/street)
  entranceTooNarrow: 'El retranqueo no cabe en esta pared delantera: ensancha la casa.',
  entranceTooShallow: 'El retranqueo no cabe en esta casa: hazla más profunda.',
  entranceNoStreetStorey: 'No hay ninguna planta a nivel de la calle: baja la calle o añade una planta por encima.',
  entranceTooLow: 'La planta a nivel de la calle es demasiado baja para un porche.',
  entranceCutoutClash: 'El retranqueo choca con la esquina recortada de la casa: desplázalo a lo largo de la pared.',

  // The catalogue, files and EXPLORE
  gardenOnGround: 'Los objetos de jardín van en la planta baja',
  closeDialogFirst: 'Cierra primero el cuadro de diálogo abierto y vuelve a probar con el archivo.',
  backupTooLarge:
    'Esta copia de seguridad es demasiado grande para abrirla aquí ({size} MB; las copias se abren hasta {limit} MB).',
  dropOneFile: 'Suelta un solo archivo cada vez.',
  openOneFile: 'Abre un solo archivo cada vez.',
  dropNotHouseFile: '«{file}» no es un archivo de casa. Suelta una casa o una copia de seguridad .json.',
  openNotHouseFile: '«{file}» no es un archivo de casa. Abre una casa o una copia de seguridad .json.',
  notWhileExploring: 'No mientras exploras: cambia a DISEÑAR o AMUEBLAR para modificar la casa',
  notWhileTouring: 'Una casa compartida: usa «Guardar una copia» para editarla',

  // Zones drawn on the plan (hooks/use-canvas-2d-interaction)
  zoneOnPorch: 'El porche queda fuera de la casa, así que no puede ser una zona.',
  zoneInCorner: 'Esa esquina queda fuera de la casa, así que no puede ser una zona.',

  // Pinned dimensions (hooks/use-measure-tool)
  dimensionsFull: 'Una planta admite como máximo {max} cotas fijadas: desfija una primero.',
  dimensionCantPin: 'Esa medida no se puede fijar.',
  dimensionPinned: 'Se fijó {length} en el plano',
  dimensionUnpinned: 'Cota desfijada.',

  // A run of items in the placement ghost (hooks/use-placement-ghost)
  runLabel: '{length} · {count} × {item}',
  runBlocked: '«{item}» estorba',
};
