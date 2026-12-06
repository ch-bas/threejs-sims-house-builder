import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** Comment s’ouvrent les portes : [une porte, plusieurs]. */
const OPENS: Readonly<Record<string, readonly [string, string]>> = {
  swing: ['pivote', 'pivotent'],
  slide: ['coulisse', 'coulissent'],
  fold: ['se replie', 'se replient'],
  lift: ['se relève', 'se relèvent'],
  mixed: ['s’ouvre', 's’ouvrent'],
};

function opens(how: MessageParams[string] | undefined, many: boolean): string {
  const forms = OPENS[String(how)] ?? OPENS.mixed!;
  return forms[many ? 1 : 0];
}

export const refusals: Translation<typeof en> = {
  collisionBounds: 'Une partie de cet objet dépasse de la pièce.',
  collisionBuilding: 'Les objets d’extérieur vont hors de la maison.',
  collisionPorch: 'Cet objet est dans le porche, qui se trouve hors de la maison.',
  collisionStairwell: 'Cet objet est au-dessus de la trémie d’escalier.',
  collisionPartition: 'Cet objet est dans une cloison.',
  collisionItem: 'Cet objet chevauche « {item} ».',
  collisionAnotherItem: 'Cet objet en chevauche un autre.',

  pocketInOuterWall: 'Une porte à galandage coulisse dans une cloison : placez-la sur une cloison, pas sur un mur extérieur.',
  railPastEnd: 'Le rail de la porte de grange dépasserait le bout du mur.',
  pocketPastEnd: 'Le caisson de la porte à galandage dépasserait le bout du mur.',
  railAcrossPorch: 'Le rail de la porte de grange passerait au travers du porche.',
  pocketAcrossPorch: 'Le caisson de la porte à galandage passerait au travers du porche.',
  railAcrossItem: 'Le rail de la porte de grange passerait au travers de « {item} ».',
  pocketAcrossItem: 'Le caisson de la porte à galandage passerait au travers de « {item} ».',
  railIntoWall: 'Le rail de la porte de grange buterait contre un mur.',
  pocketIntoWall: 'Le caisson de la porte à galandage buterait contre un mur.',
  itemInRail: 'L’objet « {item} » serait sur le rail de la porte de grange.',
  itemInPocket: 'L’objet « {item} » serait dans le caisson de la porte à galandage.',

  fundsPlainAmount: 'Le budget s’indique par un simple montant, par exemple {amount}',
  fundsUpTo: 'Le budget va jusqu’à {amount}',
  fundsStartAt: 'Le budget commence à {amount}',
  floorCloneOverBudget: 'Dupliquer « {floor} » achète {amount} de meubles. {reason}',
  templateOverBudget: 'Budget dépassé : {template} coûte {price}, et il reste {left} une fois cette maison revendue',
  overBudget: 'Budget dépassé : il reste {left}',

  doorSwingBlocked: (p: MessageParams) =>
    `Là où la porte ${opens(p.how, false)}, il y a : ${String(p.names)}.`,
  itemInDoorSwing: (p: MessageParams) =>
    `Cet objet ${p.hung ? 'est accroché' : 'se trouve'} là où ${
      Number(p.count) > 1 ? `ces portes ${opens(p.how, true)}` : `cette porte ${opens(p.how, false)}`
    } : ${String(p.names)}.`,

  dormersOnL: 'Les lucarnes ne se posent que sur le toit d’une maison rectangulaire. Retirez les lucarnes avant de découper l’angle.',
  dormersNeedRectangle: 'Les lucarnes ne se posent que sur le toit d’une maison rectangulaire : comblez la découpe d’angle pour en ajouter une.',
  cutoutThroughEntrance: 'Cet angle couperait l’entrée en retrait. Déplacez d’abord l’entrée.',
  stairsInCorner: 'L’objet « {item} » se trouve dans cet angle. Déplacez-le d’abord.',
  noClearSpot: 'Il ne reste aucune place libre pour l’objet « {item} ». Faites de la place ou retirez-le d’abord.',
  wouldLandOn: 'L’objet « {item} » atterrirait sur « {other} ». Déplacez d’abord l’un des deux.',
  lockedWouldMove: 'L’objet « {item} » est verrouillé et devrait être déplacé. Déverrouillez-le d’abord.',
  cutoutWings: 'Une découpe doit laisser {length} de maison sur chaque aile.',
  resizeWings: 'La maison doit garder {length} sur chaque aile, à côté de son angle découpé.',

  groundNoteTooSmall: 'trop peu de sa surface reste dégagée',
  groundNoteOnHouse: 'la maison la recouvre',
  groundNoteOnSteps: 'les marches du porche la recouvrent',
  groundNoteByNeighbour: 'la maison voisine se trouve là',
  groundNoteOffLot: 'elle dépasse du terrain, {margin} m autour de la maison',
  groundNoteOnPavement: 'elle se trouve sur le trottoir',
  groundNoteOnSurface: 'une autre surface de jardin se trouve là',
  groundTooSmall: 'Trop petit pour une surface de jardin : tirez au moins 30 cm dans chaque sens.',
  groundOnHouse: 'Les surfaces de jardin se posent sur le terrain autour de la maison, pas sur elle.',
  groundOnSteps: 'Ce sont les marches du porche : posez la surface à côté.',
  groundByNeighbour: 'La maison voisine se trouve là.',
  groundOffLot: 'Les surfaces de jardin restent sur le terrain, à {margin} m au plus de la maison.',
  groundOnPavement: 'Le trottoir longe le mur de façade : il n’y a pas de jardin devant pour la poser.',
  groundOnSurface: 'Cela chevauche une autre surface de jardin.',
  groundTooMany: 'Un terrain accepte au plus {max} surfaces de jardin : retirez-en une d’abord.',

  stampWallsThere: 'Ces murs existent déjà.',
  stampAcrossPorch: 'Une pièce ne peut pas traverser le porche : il est hors de la maison.',
  stampAcrossCorner: 'Une pièce ne peut pas traverser l’angle découpé : il est hors de la maison.',
  floorWallsFull: 'Cet étage a déjà autant de murs qu’il peut en contenir.',

  noRoomHere: 'Il n’y a pas de pièce fermée à cet endroit.',
  roomWithHoles: 'Une pièce qui contient une trémie d’escalier ou une autre pièce ne peut pas encore être déplacée.',
  roomAgainstPorch: 'Une pièce contre le porche ou une trémie d’escalier reste où elle est.',
  stairsStayWithRoom: 'L’objet « {item} » ne peut pas suivre une pièce : déplacez l’escalier séparément.',
  lockedInRoom: 'L’objet « {item} » est verrouillé : déverrouillez-le pour déplacer la pièce.',
  roomWontFit: 'La pièce ne tiendrait pas dans la maison à cet endroit.',
  roomOnPorch: 'Une pièce ne peut pas se trouver sur le porche ni au-dessus d’une trémie d’escalier.',
  roomOnZone: 'La pièce atterrirait sur la zone « {zone} ».',
  copyOnItself: 'La copie atterrirait sur la pièce elle-même.',
  wallThroughRoom: 'Un autre mur traverserait la pièce à cet endroit.',
  storeyWallsFull: 'Cet étage a déjà autant de murs qu’il peut en contenir.',
  storeyItemsFull: 'Cet étage a déjà autant d’objets qu’il peut en contenir.',
  storeyZonesFull: 'Cet étage a déjà autant de zones qu’il peut en contenir.',
  itemLeavesWall: 'L’objet « {item} » quitterait son mur à cet endroit.',
  itemInOuterWall: 'L’objet « {item} » finirait dans un mur extérieur à cet endroit.',
  itemOutsideHouse: 'L’objet « {item} » finirait hors de la maison à cet endroit.',
  zoneWontFit: 'La zone « {zone} » ne tiendrait pas à cet endroit.',
  itemWouldOverlap: 'L’objet « {item} » chevaucherait quelque chose à cet endroit.',
  decorOverOpening: '« {decor} » finirait devant « {opening} ».',
  noFreeSpot: 'Il n’y a pas de place libre pour la copie, ni ici ni à côté.',
  noFreeSpotBecause: 'Il n’y a pas de place libre pour la copie, ni ici ni à côté. {reason}',

  openingOnWallAxis: 'L’objet « {item} » reste aligné sur son mur : on peut seulement le retourner.',
  wallItemWontFit: 'L’objet « {item} » ne tiendrait plus sur ce mur : déplacez-le d’abord.',
  wallBothWontFit: '« {first} » et « {second} » ne tiendraient plus tous les deux sur ce mur : déplacez d’abord l’un des deux.',
  wallDecorOverOpening: '« {decor} » finirait devant « {opening} » : déplacez d’abord l’un des deux.',
  porchWallMoves: 'Le mur du fond du porche suit l’entrée.',
  wallTooShort: 'Cela laisserait un mur trop court pour tenir debout.',
  wallThroughPorch: 'Un mur ne peut pas traverser le porche : il est hors de la maison.',
  wallThroughCorner: 'Un mur ne peut pas traverser l’angle découpé : il est hors de la maison.',
  wallOnWall: 'Cela placerait un mur sur un autre.',
  wallPastOutside: 'Un mur de {length} à partir d’ici dépasse le mur extérieur.',
  porchWallGoes: 'Le mur du fond du porche va avec l’entrée : retirez plutôt l’entrée.',

  entranceTooNarrow: 'Le retrait ne tient pas sur ce mur de façade — élargissez la maison.',
  entranceTooShallow: 'Le retrait ne tient pas dans cette maison — rendez la maison plus profonde.',
  entranceNoStreetStorey: 'Aucun étage au niveau de la rue — abaissez la rue ou ajoutez un étage au-dessus.',
  entranceTooLow: 'L’étage au niveau de la rue est trop bas pour un porche.',
  entranceCutoutClash: 'Le retrait empiète sur l’angle découpé de la maison — déplacez-le le long du mur.',

  gardenOnGround: 'Les objets de jardin vont au rez-de-chaussée',
  closeDialogFirst: 'Fermez d’abord la boîte de dialogue ouverte, puis réessayez avec le fichier.',
  backupTooLarge: 'Cette sauvegarde est trop volumineuse pour être ouverte ici ({size} Mo ; les sauvegardes s’ouvrent jusqu’à {limit} Mo).',
  dropOneFile: 'Déposez un seul fichier à la fois.',
  openOneFile: 'Ouvrez un seul fichier à la fois.',
  dropNotHouseFile: '« {file} » n’est pas un fichier de maison. Déposez une maison ou une sauvegarde au format .json.',
  openNotHouseFile: '« {file} » n’est pas un fichier de maison. Ouvrez une maison ou une sauvegarde au format .json.',
  notWhileExploring: 'Pas pendant l’exploration — passez en CONCEVOIR ou MEUBLER pour modifier la maison',
  notWhileTouring: 'Une maison partagée — choisissez Garder une copie pour la modifier',

  zoneOnPorch: 'Le porche est hors de la maison : il ne peut pas être une zone.',
  zoneInCorner: 'Cet angle est hors de la maison : il ne peut pas être une zone.',

  dimensionsFull: 'Un étage garde au plus {max} cotes épinglées : détachez-en une d’abord.',
  dimensionCantPin: 'Cette mesure ne peut pas être épinglée.',
  dimensionPinned: 'Cote de {length} épinglée sur le plan',
  dimensionUnpinned: 'Cote détachée.',

  runLabel: '{length} · {count} × {item}',
  runBlocked: '« {item} » gêne',
};
