import { type MessageParams, plural, type Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

export const careerMode: Translation<typeof en> = {
  modeQuestion: '¿Cómo quieres empezar?',
  playGame: 'Jugar al juego',
  playGameBlurb: 'Clientes, día de la mudanza, ganancias y desbloqueos',
  buildHome: 'Solo construir una casa',
  buildHomeBlurb: 'El constructor libre, con todas las herramientas y objetos disponibles',
  back: 'Atrás',
  menuButton: 'Menú de la casa: idioma y modo',
  menuTitle: 'Menú de la casa',
  modeHeading: 'Modo',
  modeGame: 'Juego',
  modeGameHint: 'Clientes y día de la mudanza; las herramientas de planificación se apartan',
  modeHome: 'Constructor libre',
  modeHomeHint: 'El constructor libre con todas las herramientas',
  allTools: 'Mostrar todas las herramientas',
  allToolsHint: 'Exportación del plano, cotas, cámaras, wifi y calco del plano de planta también en el juego',
  switchedToGame: 'Modo juego. Tu casa se guarda para cuando vuelvas.',
  switchedToHome: 'Constructor libre. Tu partida se guarda para cuando vuelvas.',
  switchNoRoom:
    'No hay espacio en este navegador para apartar esta casa, así que el modo no cambia. Libera espacio en Gestionar → Almacenamiento y copia de seguridad.',
  switchWhileOpening: 'Tu casa todavía se está abriendo. Vuelve a intentarlo en un momento.',
  otherHouseKeptAside: 'No se pudo leer la casa del otro modo, así que se guardó como copia recuperada.',
  staleNote: 'Otra pestaña cambió de modo. Carga la casa de esa pestaña (Cambiada en otra pestaña → Cargar) o recarga esta página.',
  switchOtherTab: 'Otra pestaña cambió de modo, así que esta casa no se cambió. Carga primero la casa de esa pestaña o recarga esta página.',
  switchNewer: 'Una versión más reciente de la aplicación guardó esta casa, así que el modo no cambia.',
  otherModeLabel: 'Sin guardar: otra pestaña cambió de modo',
  otherModeDetail: 'Otra pestaña muestra ahora la casa del otro modo. Cárgala o recarga esta página; hasta entonces, esta casa se conserva.',
  copyNotSavedOtherMode: 'No se guardó nada: otra pestaña cambió de modo. Recarga esta página y vuelve a intentarlo.',
  countModeHouses: (p: MessageParams) => plural(Number(p.count ?? 0), { one: 'la casa del otro modo', other: 'la casa del otro modo' }, 'es'),
};
