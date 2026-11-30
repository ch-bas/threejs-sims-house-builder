import { plural, type MessageParams, type Translation } from '../core';
import type { aHeader as en } from '../en/a-header';

const count = (p: MessageParams): number => Number(p.count);
const items = (n: number): string => plural(n, { one: '{count} objeto', other: '{count} objetos' }, 'es');
const UPPER = ['Primera planta', 'Segunda planta', 'Tercera planta', 'Cuarta planta'];

export const aHeader: Translation<typeof en> = {
  floor: 'Planta',
  floors: 'Plantas',
  itemCount: (p) => items(count(p)),
  floorHint: (p) => `${p.name} · ${items(count(p))}`,
  addAFloor: 'Añadir una planta',
  maxFloors: 'Máximo {max} plantas',
  addFloor: 'Añadir planta',
  all: 'Todas',
  showAllPill: 'Mostrar todas las plantas a la vez (las plantas inferiores se ven translúcidas)',
  showAllPill2D: 'Mostrar todas las plantas a la vez (las plantas inferiores se ven translúcidas): vuelve a la vista 3D',
  allFloors: 'Todas las plantas',
  showAllSwitcher:
    'Mostrar todas las plantas a la vez (las demás plantas se ven translúcidas, o sólidas con todas las paredes arriba)',
  showAllSwitcher2D:
    'Mostrar todas las plantas a la vez (las demás plantas se ven translúcidas, o sólidas con todas las paredes arriba): vuelve a la vista 3D',
  duplicateFloor: 'Duplicar la planta activa',
  clone: 'Clonar',
  addEmptyFloor: 'Añadir una planta nueva vacía',
  floorName: 'Nombre de la planta',
  renameFloor: 'Renombrar {name}',
  rename: 'Renombrar',
  removeFloorQuestion: (p) => {
    const n = count(p);
    return plural(n, {
      one: `¿Eliminar «${p.name}» y su objeto?`,
      other: `¿Eliminar «${p.name}» y sus {count} objetos?`,
    }, 'es');
  },
  undoBringsFloorBack: 'Deshacer recupera la planta.{note}',
  removeFloor: 'Eliminar planta',
  removeNamed: 'Eliminar {name}',
  moveNamedUp: 'Subir {name}',
  moveUp: 'Subir',
  moveNamedDown: 'Bajar {name}',
  moveDown: 'Bajar',
  floorsFooterTouch:
    'Toca ✎ para renombrar una planta. Cada planta apila su altura sobre la de abajo: {height} hasta el alero.',
  floorsFooter:
    'Haz doble clic en un nombre para renombrarlo. Cada planta apila su altura sobre la de abajo: {height} hasta el alero.',
  items: 'Objetos',
  room: 'Habitación',
  cost: 'Costo',
  shareLink: 'Compartir un enlace a esta casa',
  shareLinkHint: 'Compartir un enlace a esta casa: se abre como visita',
  changedElsewhere: 'Cambiada en otra pestaña',
  loadOtherHint: 'Cargar la versión de la otra pestaña (Ctrl+Z lo deshace)',
  load: 'Cargar',
  keepThisHint: 'Conservar la versión de esta pestaña',
  dismiss: 'Descartar',
  quotaLabel: 'Almacenamiento lleno: cambios sin guardar',
  quotaDetail:
    'El almacenamiento del navegador está lleno. Quita la imagen del plano, elimina distribuciones guardadas o copias recuperadas en Gestionar → Distribuciones guardadas → Historial, o conserva tu trabajo con Gestionar → Exportar / compartir → JSON.',
  blockedLabel: 'Guardar está bloqueado en este navegador: exporta un JSON para conservar tu trabajo',
  blockedDetail:
    'Este navegador bloquea el almacenamiento del sitio (modo privado, cookies bloqueadas o un ajuste de privacidad), así que aquí no se puede guardar nada. Gestionar → Exportar / compartir → JSON descarga tu casa.',
  unknownLabel: 'Error al guardar: exporta un JSON para conservar tu trabajo',
  unknownDetail: 'El navegador se negó a guardar la casa. Gestionar → Exportar / compartir → JSON conserva tu trabajo.',
  newerLabel: 'Sin guardar: una versión más reciente guardó esta casa',
  newerDetail:
    'Una versión más reciente del editor guardó esta casa por última vez. Guardar aquí puede perder detalles que solo esa versión conoce, así que esta espera a que decidas: «Guardar aquí de todos modos» sigue guardando en esta versión, y Gestionar → Exportar / compartir → JSON conserva lo que ves en pantalla en cualquier caso.',
  autoSaveOn: 'Autoguardado activado',
  saving: 'Guardando…',
  savedAgo: 'Guardado {age}',
  hide: 'Ocultar',
  whatToDo: 'Qué hacer',
  saveHereAnyway: 'Guardar aquí de todos modos',
  floorGround: 'Planta baja',
  floorUpper: (p: MessageParams): string => UPPER[Number(p.level) - 1] ?? `Planta ${Number(p.level)}`,
  houseDefault: 'Mi casa',
  houseUntitled: 'Sin título',
};
