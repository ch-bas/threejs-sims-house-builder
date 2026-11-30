import { type MessageParams, type Translation, fill, plural } from '../core';
import type { tail as en } from '../en/tail';

/** `{count}` picks the form; the other slots fill after. */
const counted = (p: MessageParams, one: string, other: string): string => fill(plural(Number(p.count), { one, other }, 'es'), p);

export const tail: Translation<typeof en> = {
  // Walls & floor
  wallsTitle: '🎨 Paredes y suelo',
  floorPatternLabel: 'Acabado del suelo',
  floorPatternAria: 'Acabado del suelo',
  wallPatternLabel: 'Acabado de las paredes',
  wallPatternAria: 'Acabado de las paredes',
  wallNorth: 'Pared norte',
  wallSouth: 'Pared sur',
  wallEast: 'Pared este',
  wallWest: 'Pared oeste',
  floorSolid: 'Liso',
  floorWood: 'Tablones de madera',
  floorTile: 'Baldosa',
  floorCarpet: 'Moqueta',
  floorConcrete: 'Hormigón',
  wallSolid: 'Liso',
  wallBrick: 'Ladrillo',
  wallWallpaper: 'Papel pintado',
  wallPanel: 'Panel de madera',
  wallPlaster: 'Yeso',
  wallSiding: 'Revestimiento',
  wallTile: 'Azulejo',

  // Start chooser
  welcomeTitle: 'Te damos la bienvenida al juego',
  welcomeTagline: 'Un constructor de casas en 3D para la web moderna',
  welcomeIntro:
    'Construye paredes y puertas en DISEÑAR, llena las habitaciones en AMUEBLAR y luego recórrelas en EXPLORAR. ¿Cómo quieres empezar?',
  startEmpty: 'Empezar desde cero',
  surpriseTemplate: 'Sorpréndeme con una plantilla',
  pickTemplate: 'O elige una plantilla',

  // Zone chip
  zoneDrawTouch: 'Arrastra para añadir, toca para ajustar',
  zoneDrawHint: 'Arrastra para añadir una zona · haz clic en una para ajustarla · Esc para parar',
  stopDrawingZones: 'Dejar de dibujar zonas',
  done: 'Listo',
  nameThisZone: 'Ponle nombre a esta zona',
  zoneName: 'Nombre de la zona',
  save: 'Guardar',

  // Zones panel
  zonesTitle: '🏷️ Zonas',
  drawingZones: '✏️ Dibujando zonas: haz clic para parar',
  drawZone: '✏️ Dibujar zona',
  drawingHint: 'Arrastra un rectángulo en el plano 2D y luego ponle nombre.',
  nameRoomsHint: 'Ponles nombre a las habitaciones de esta planta para ver cuánto cuesta y mide cada una.',
  tooManyWalls: 'No se detectan habitaciones en una planta con más de {count} paredes.',
  roomsWithoutName: 'Habitaciones sin nombre',
  closedRoom: 'Habitación cerrada · {area}',
  nameThisRoom: 'Ponle nombre a esta habitación',
  zonesOnFloor: 'Zonas de esta planta',
  zoneColour: 'Color de «{zone}»',
  renameZone: 'Renombrar «{zone}»',
  rename: 'Renombrar',
  deleteZone: 'Eliminar «{zone}»',
  zoneStats: (p: MessageParams) => counted(p, '{count} objeto · {cost} · {area}', '{count} objetos · {cost} · {area}'),
  zoneStatsFollows: (p: MessageParams) =>
    counted(
      p,
      '{count} objeto · {cost} · {area} · sigue sus paredes',
      '{count} objetos · {cost} · {area} · sigue sus paredes',
    ),
  zoneFloorPattern: 'Acabado del suelo de «{zone}»',
  zoneFloorColour: 'Color del suelo de «{zone}»',
  storeyFloor: 'Suelo de la planta',
  reset: 'Restablecer',
  zoneDefaultName: 'Zona {number}',
};
