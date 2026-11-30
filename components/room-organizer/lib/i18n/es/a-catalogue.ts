import { plural, type MessageParams, type Translation } from '../core';
import type { aCatalogue as en } from '../en/a-catalogue';

const count = (p: MessageParams): number => Number(p.count);

export const aCatalogue: Translation<typeof en> = {
  securityCameras: 'Cámaras de seguridad',
  catalogue: 'Catálogo',
  catalogueSelection: 'Selección del catálogo',
  all: 'Todo',
  previous: 'Anterior',
  next: 'Siguiente',
  showCatalogue: 'Mostrar catálogo',
  hideCatalogue: 'Ocultar catálogo',
  overBudget: 'Fuera de presupuesto',
  stripTileHint:
    '{item} — {price}. Haz clic para tomarlo y vuelve a hacer clic para colocarlo, arrástralo a la vista o pulsa Intro para colocarlo y moverlo con el teclado.',
  panelTileHint:
    '{item} — haz clic para tomarlo y vuelve a hacer clic para colocarlo, arrástralo a la vista o pulsa Intro para colocarlo y moverlo con el teclado',
  modelCount: (p) => plural(count(p), { one: '{count} modelo', other: '{count} modelos' }, 'es'),
  cameraTypeHint: 'Cámara {type} — {blurb} ({models})',
  typeCamera: 'Cámara {type}',
  example: ' · p. ej., {model}',
  dropsOnWall: 'Se coloca en la pared más cercana · elige el modelo exacto en su panel',
  cctvDome: 'Domo',
  cctvBullet: 'Bullet',
  cctvPTZ: 'PTZ',
  cctvIndoor: 'Interior',
  cctvBattery: 'Batería',
  itemCount: (p) => plural(count(p), { one: '{count} objeto', other: '{count} objetos' }, 'es'),
  searchFurniture: 'Buscar muebles',
  searchPlaceholder: '🔍 Buscar muebles…',
  noMatch: 'Ningún objeto coincide con este filtro.',
  tryBroader: 'Prueba una categoría más amplia o borra la búsqueda.',
  panelHint: 'Haz clic para tomar y otra vez para colocar · arrastra a la vista · Intro para colocar con el teclado',
  dragToLay: (p) => `Arrastra fuera de la casa para colocar ${String(p.surface).toLowerCase()}`,
  dragToLayEsc: (p) => `Arrastra fuera de la casa para colocar ${String(p.surface).toLowerCase()} · Esc para terminar`,
  stopLaying: 'Dejar de colocar superficies de jardín',
  done: 'Listo',
  gardenSurfaces: '🌿 Superficies de jardín',
  layGround: 'Colocar una superficie de jardín',
  dragRectangle: 'Arrastra un rectángulo en el plano 2D, fuera de la casa.',
  groundsFull: 'Un terreno admite como máximo {max} superficies de jardín.',
  groundsIntro: 'Coloca un patio, un camino de grava, una tarima o césped en el terreno alrededor de la casa.',
  groundsOnLot: 'Superficies de jardín en el terreno',
  groundKind: '{label}: tipo',
  groundNotShown: ' · no se muestra: {reason}',
  removeGround: 'Quitar {label}',
};
