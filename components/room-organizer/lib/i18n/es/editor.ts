import { type MessageParams, type Translation, plural } from '../core';
import type { editor as en } from '../en/editor';

/** «Sofá» or «3 objetos»: the target of an undo label. */
const what = (p: MessageParams): string =>
  p.item !== undefined ? `«${p.item}»` : plural(Number(p.count), { one: '{count} objeto', other: '{count} objetos' });
/** The storey, when the house has several. */
const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');
const SIDES: Readonly<Record<string, string>> = { north: 'norte', east: 'este', south: 'sur', west: 'oeste' };
/** "la pared este", "la pared este de la esquina recortada" (a wall of the cut corner). */
const wallName = (p: MessageParams): string =>
  `la pared ${SIDES[String(p.side)] ?? String(p.side)}${p.inner ? ' de la esquina recortada' : ''}`;

export const editor: Translation<typeof en> = {
  // lib/editor-notices.ts
  lockedNoteTouch: 'Fijado en su sitio. Toca «Desbloquear» para moverlo o girarlo.',
  lockedNotePointer: 'Fijado en su sitio. Pulsa U o «Desbloquear» para moverlo o girarlo.',
  lockedOneTouch: 'El objeto «{item}» está bloqueado. Toca «Desbloquear» para moverlo o girarlo.',
  lockedOnePointer: 'El objeto «{item}» está bloqueado. Pulsa U o «Desbloquear» para moverlo o girarlo.',
  lockedManyTouch: 'Estos {count} objetos están bloqueados. Toca «Desbloquear» para moverlos o girarlos.',
  lockedManyPointer: 'Estos {count} objetos están bloqueados. Pulsa U o «Desbloquear» para moverlos o girarlos.',
  removedOne: 'Objeto quitado: «{item}»',
  removedMany: '{count} objetos quitados',
  removedOneFrom: 'Objeto quitado de «{floor}»: «{item}»',
  removedManyFrom: '{count} objetos quitados de «{floor}»',
  removedUnnamed: 'objeto',
  wallGoneWithOne: 'Pared quitada junto con «{item}»',
  wallGoneWithMany: 'Pared quitada junto con los {count} objetos que tenía',
  wallsGoneWithOne: 'Paredes quitadas junto con «{item}»',
  wallsGoneWithMany: 'Paredes quitadas junto con los {count} objetos que tenían',
  undoStale: 'La casa ha cambiado desde entonces. Usa Deshacer en la barra de herramientas (Ctrl+Z) para volver atrás.',
  undoButton: 'Deshacer',

  // lib/history-label.ts: the phrase after "Deshacer: "
  stepMove: (p) => `mover ${what(p)}${on(p)}`,
  stepTurn: (p) => `girar ${what(p)}${on(p)}`,
  stepResize: (p) => `cambiar el tamaño de ${what(p)}${on(p)}`,
  stepRecolour: (p) => `cambiar el color de ${what(p)}${on(p)}`,
  stepLock: (p) => `bloquear ${what(p)}${on(p)}`,
  stepUnlock: (p) => `desbloquear ${what(p)}${on(p)}`,
  stepGroup: (p) => `agrupar ${what(p)}${on(p)}`,
  stepUngroup: (p) => `desagrupar ${what(p)}${on(p)}`,
  stepEdit: (p) => `editar ${what(p)}${on(p)}`,
  stepAdd: (p) => `añadir ${what(p)}${on(p)}`,
  stepRemove: (p) => `quitar ${what(p)}${on(p)}`,
  stepWalls: (p) => `cambiar las paredes${on(p)}`,
  stepWallShown: (p) => `mostrar u ocultar una pared${on(p)}`,
  stepZones: (p) => `cambiar las zonas${on(p)}`,
  stepDimension: (p) => `fijar o desfijar una cota${on(p)}`,
  stepStoreyHeight: (p) => `cambiar la altura de la planta${on(p)}`,
  stepFinish: (p) => `cambiar el acabado${on(p)}`,
  stepFloorEdit: (p) => `editar la planta${on(p)}`,
  stepReorderFloors: 'reordenar las plantas',
  stepAddFloor: 'añadir la planta «{name}»',
  stepRemoveFloor: 'eliminar la planta «{name}»',
  stepChangeFloors: 'cambiar las plantas',
  stepRenameFloor: 'renombrar la planta «{name}»',
  stepLoad: 'cargar «{name}»',
  stepHouseShape: 'cambiar la forma de la casa',
  stepSeveralFloors: 'cambiar varias plantas',
  stepRenameHouse: 'renombrar la casa',
  stepResizeHouse: 'cambiar el tamaño de la casa',
  stepRoof: 'cambiar el tejado',
  stepGrounds: 'cambiar las superficies del jardín',
  stepHouse: 'cambiar la casa',

  // lib/announce.ts
  placeInPorch: 'en el porche',
  placeInWall: (p) => `en ${wallName(p)}`,
  placeThroughWall: (p) => `a través de ${wallName(p)}`,
  placeFromWall: (p) => `a ${p.distance} de ${wallName(p)}`,
  placeGarden: 'en el jardín',
  placeOutside: 'fuera',
  placeGardenFromWall: (p) => `en el jardín, a ${p.distance} de ${wallName(p)}`,
  placeOutsideFromWall: (p) => `fuera, a ${p.distance} de ${wallName(p)}`,
  placeTurned: 'con un giro de {degrees}°',
  groupTurned: (p) => {
    const turned = plural(Number(p.count), { one: '{count} objeto girado', other: '{count} objetos girados' });
    const locked = Number(p.locked);
    const stayed =
      locked > 0
        ? `; ${plural(locked, { one: '{count} objeto bloqueado se quedó en su sitio', other: '{count} objetos bloqueados se quedaron en su sitio' })}`
        : '';
    return `${turned} ${p.degrees}°${stayed}.`;
  },
  lockedOne: 'Objeto bloqueado: «{item}».',
  unlockedOne: 'Objeto desbloqueado: «{item}».',
  lockedMany: '{count} objetos bloqueados.',
  unlockedMany: '{count} objetos desbloqueados.',
  undone: 'Deshecho.',
  redone: 'Rehecho.',
  undoneStep: 'Deshecho: {label}.',
  redoneStep: 'Rehecho: {label}.',
  // lib/item-cycle.ts
  selectedOf: 'Objeto seleccionado: «{item}», {index} de {count}.',
  selectedOfLocked: 'Objeto seleccionado: «{item}», {index} de {count}. Bloqueado.',

  // three/roof.ts and lib/dormers.ts
  roofNone: 'Sin tejado',
  roofFlat: 'Plano',
  roofGable: 'A dos aguas',
  roofHipped: 'A cuatro aguas',
  dormerRibbon: 'Ventana corrida',
  dormerCasements: 'Par de ventanas abatibles',
  dormerFrench: 'Puertas ventana + ventanas laterales',
  dormerJuliet: 'Puertas ventana + balcón francés',
  // lib/modes.ts
  toolStructure: 'Aberturas',
  toolWalls: 'Paredes',
  toolSeating: 'Asientos',
  toolTables: 'Mesas',
  toolBedroom: 'Dormir',
  toolStorage: 'Almacén',
  toolKitchen: 'Cocina',
  toolBathroom: 'Baño',
  toolDecor: 'Deco',
  toolElectronics: 'Aparatos',
  toolSecurity: 'Seguridad',
  toolOutdoor: 'Exterior',
  toolPeople: 'Personas',
  toolsFurniture: 'Muebles',
  toolsBuild: 'Herramientas de construcción',

  // lib/cctv-models.ts
  cctvDome: 'Domo gran angular',
  cctvBullet: 'Cámara tubular de largo alcance',
  cctvPtz: 'Domo PTZ (giro, inclinación y zoom)',
  cctvIndoor: 'Cámara compacta de interior',
  cctvBattery: 'Cámara inalámbrica con foco',
  cctvExample: 'p. ej., {brand} {model}',

  // lib/message-lists.ts and lib/announce.ts: joints and ends
  listSeparator: ', ',
  listSemicolon: '; ',
  clauseSeparator: ', ',
  sentenceSeparator: ' ',
  sentenceEnd: '{text}.',
  placeWithCollision: '{where} {collision}',
};
