import { type MessageParams, plural, type Translation } from '../core';
import type { careerProgress as en } from '../en/career-progress';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);
const signed = (p: MessageParams): string => {
  const delta = n(p, 'delta');
  return delta < 0 ? `−${Math.abs(delta)}` : `+${delta}`;
};

export const careerProgress: Translation<typeof en> = {
  itemLocked: 'Se desbloquea en el nivel de arquitecto {level}. Termina encargos para ganar reputación.',
  lockedBadge: 'Nv. {level}',
  floorsLocked: 'Más plantas en el nivel de arquitecto {level}.',
  alreadyHandedOver: 'Esta casa ya se entregó: está en el historial de tu carrera.',
  notWhileTouring: 'Tu carrera no se guarda mientras recorres una casa compartida.',
  newerCareer: 'Una versión más reciente de la aplicación guardó tu carrera, así que esta no la modificará. Recarga para actualizar.',
  noRoom:
    'No se pudo guardar tu carrera: el almacenamiento de este navegador está lleno. Elimina una distribución guardada o un punto de restauración antiguo y vuelve a intentarlo.',
  invalidCareer: 'No se pudo registrar esta entrega: su resultado no cuadraba. No se pagó ni se guardó nada.',
  storageBlocked: 'No se pudo guardar tu carrera: este navegador bloquea el almacenamiento del sitio.',
  backupHoldsCareer: (p: MessageParams) =>
    plural(n(p), { one: 'tu carrera de arquitecto ({count} casa terminada)', other: 'tu carrera de arquitecto ({count} casas terminadas)' }, 'es'),
  restoredCareer: (p: MessageParams) =>
    plural(n(p), { one: '{count} casa terminada para tu carrera', other: '{count} casas terminadas para tu carrera' }, 'es'),
  failedCareer: 'tu carrera',
  title: 'Carrera de arquitecto',
  level: 'Nivel {level}',
  earnings: 'Ganancias',
  reputation: 'Reputación',
  towardsNext: 'Progreso hacia el siguiente nivel',
  progressText: '{into} de {span} de reputación para el nivel {level}',
  topLevel: 'Nivel máximo alcanzado',
  nextOpens: 'El nivel {level} desbloquea: {list}',
  lotStarter: 'terrenos iniciales',
  lotNarrow: 'terrenos estrechos entre medianeras',
  lotCorner: 'terrenos en esquina',
  lotSloped: 'terrenos en pendiente',
  lotWideGarden: 'terrenos con jardín amplio',
  unlockTier2: 'más partes del catálogo',
  unlockTier3: 'piezas de gama alta',
  unlockFloors: (p: MessageParams) => plural(n(p), { one: 'hasta {count} planta', other: 'hasta {count} plantas' }, 'es'),
  unlockWishes: (p: MessageParams) => plural(n(p), { one: 'clientes con {count} deseo', other: 'clientes con {count} deseos' }, 'es'),
  levelReached: '¡Nivel de arquitecto {level}! Novedades: {list}.',
  history: 'Casas terminadas',
  historyEmpty: 'Todavía no has entregado ninguna casa. Cada una paga sus honorarios y aumenta tu reputación.',
  starsLabel: (p: MessageParams) => plural(n(p), { one: '{count} de 3 estrellas', other: '{count} de 3 estrellas' }, 'es'),
  paid: 'Pagado: {amount}',
  reputationChange: (p: MessageParams) => `${signed(p)} de reputación`,
  dailyTag: 'Encargo del día',
  quickTag: 'Encargo rápido',
  commissionFallback: 'Encargo',
  houseGone: 'Su casa guardada se eliminó.',
  noNewTab: 'El navegador no abrió una pestaña nueva. Permite las ventanas emergentes para este sitio y vuelve a intentarlo.',
  tooBigToView: 'Esta casa es demasiado grande para abrirla como enlace.',
  view: 'Ver',
  viewHint: 'Abrirla en solo lectura en una pestaña nueva',
  viewNamed: 'Ver «{name}»',
  copy: 'Abrir una copia',
  copyHint: 'Guardar una copia en tu biblioteca y abrirla para seguir construyendo',
  copyNamed: 'Abrir una copia de «{name}»',
  copyQuestion: '¿Abrir una copia de «{name}»?',
  copyName: '{name} (copia)',
  openedCopy: 'Se abrió una copia de «{name}». Deshacer recupera la casa que tenías.',
};
