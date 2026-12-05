import { type MessageParams, type Translation, plural } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  // hooks/use-import-export.ts
  screenshotFailed: 'No se pudo exportar la captura de pantalla: la imagen no se pudo codificar.',
  glbFailed: 'La exportación GLB falló.',
  shareFileButton: 'Compartir archivo',
  downloadFileButton: 'Descargar archivo',
  shareFileName: 'Compartir la casa como archivo',
  downloadFileName: 'Descargar la casa como archivo',
  houseFileSent: 'Archivo de la casa enviado.',
  tooLargeShareFile: 'Esta distribución es demasiado grande para caber en un enlace. Compártela como archivo.',
  tooLargeDownloadFile: 'Esta distribución es demasiado grande para caber en un enlace. Descárgala como archivo y envía ese archivo.',
  linkSent: 'Enlace enviado.',
  linkSentPlanLeftOut: 'Enlace enviado. La imagen del plano se dejó fuera para que sea corto; el archivo sí la incluye.',
  linkCopied: 'Enlace copiado al portapapeles.',
  linkCopiedPlanLeftOut: 'Enlace copiado al portapapeles. La imagen del plano se dejó fuera para que sea corto; el archivo sí la incluye.',
  copyLink: 'Copia este enlace:',
  shareAction: 'Compartir',
  shareActionName: 'Compartir este enlace',
  importFailedBecause: 'La importación falló: {reason}',
  importFailed: 'No se pudo importar la distribución. Comprueba el formato del archivo.',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: '¿Reemplazar tu casa actual por {incoming}?',
  templateLabel: 'la plantilla {name}',
  sellBackNote: ' Con el presupuesto estricto activado, los muebles se revenden al {rate} %.',
  sellBackNoteOff: ' Con el presupuesto estricto desactivado, los muebles que ya estaban al desactivarlo se siguen revendiendo al {rate} %, anotado para cuando vuelva a activarse.',
  replaceTitleNamed: '¿Reemplazar tu casa actual por «{name}»?',
  replaceTitleNamedFrom: '¿Reemplazar tu casa actual por «{name}» de {time}?',
  replaceTitleRestorePoint: '¿Reemplazar tu casa actual por el punto de restauración de {time}?',
  replaceTitleRecovered: '¿Reemplazar tu casa actual por la copia recuperada?',
  replaceTitleImported: '¿Reemplazar tu casa actual por la casa importada «{name}»?',
  replaceTitleTemplate: '¿Reemplazar tu casa actual por la plantilla {template}?',
  replaceTitleChallenge: '¿Reemplazar tu casa actual por el desafío {challenge}?',
  replaceBody: 'Deshacer la recupera, y se guarda en Gestionar → Distribuciones guardadas → Historial.{note}',
  replaceBodyOpening: 'Tu casa guardada aún se está abriendo. Se guarda en Gestionar → Distribuciones guardadas → Historial.{note}',
  replaceConfirm: 'Reemplazar',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'Los muebles reemplazados se revendieron al {rate} %: {amount} dados por perdidos.',
  templateBookedLater: 'Los muebles reemplazados se revendieron al {rate} %: {amount} anotados para cuando el presupuesto estricto vuelva a activarse.',
  challengeFundsNote:
    ' El desafío trae sus propios fondos, {funds}, con el presupuesto estricto activado; los fondos de esta casa vuelven con ella.',

  // hooks/use-house-loading.ts
  sharedHouseName: 'la casa compartida',
  keptTourCopy: 'Se guardó una copia de «{name}»: ahora se guarda aquí.',
  keptTourCopyAside:
    'Se guardó una copia de «{name}»: ahora se guarda aquí. Tu casa anterior se conserva como copia recuperada en Gestionar → Distribuciones guardadas → Historial.',

  // hooks/use-layout-persistence.ts
  openingHouseKept: 'Tu casa guardada aún se estaba abriendo, así que se conserva una copia en Gestionar → Distribuciones guardadas → Historial.',
  editsWhileOpening: 'Tu casa guardada terminó de abrirse, así que los cambios hechos mientras cargaba no se conservaron.',
  noRoomToKeepYours:
    'No hay espacio para guardar antes una copia de tu propia casa, así que no se cambió nada. Libera espacio en Gestionar → Almacenamiento y copia de seguridad («Construye la tuya» abre tu casa) y vuelve a abrir el enlace.',
  copyNotSavedQuota:
    'Almacenamiento lleno: no se pudo guardar la copia, así que no se cambió nada. Libera espacio en Gestionar → Almacenamiento y copia de seguridad y vuelve a abrir el enlace.',
  copyNotSavedBlocked: 'Este navegador bloquea el almacenamiento del sitio, así que no se puede guardar una copia aquí. No se cambió nada.',
  copyNotSavedUnknown: 'No se pudo guardar la copia, así que no se cambió nada. Inténtalo de nuevo en un momento.',
  copyNotSavedNewer:
    'Una versión más reciente del editor guardó tu casa, así que esta no la reemplazó. Elige «Guardar aquí de todos modos» cuando se te pregunte (o bajo el estado de guardado) y vuelve a conservar la copia.',
  savedHouseUnreadable: 'No se pudo abrir tu casa guardada, así que se conservó una copia en Gestionar → Distribuciones guardadas → Historial.',
  openedWithoutPlan: 'La casa se abrió sin su plano. {reason}',
  sharedHouseCrashed: 'La casa compartida tuvo un error y no se pudo mostrar, así que está abierta tu propia casa.',
  sharedLinkTooLarge: 'Este enlace compartido es mucho más grande que cualquier casa, así que no se abrió. Tu propia casa no ha cambiado.',
  shareFailedOwnUnchanged: '{reason} Tu propia casa no ha cambiado.',

  // hooks/use-update-prompt.ts
  updateNewer: 'Hay una nueva versión lista',
  updateStale: 'Esta pestaña usa una versión anterior',
  updateReload: 'Recargar',
  updateActionName: 'Recargar para abrir la nueva versión',
  updateNotSaved: 'Tu último cambio aún no se ha guardado, así que la página no se recargó. Revisa el estado de guardado y vuelve a intentarlo.',
  updateNewerSaved:
    'Otra pestaña guardó una versión más reciente de tu casa, así que la página no se recargó. Elige «Guardar aquí de todos modos» o recarga antes esa pestaña.',
  updateStuck: 'La nueva versión no se inició, así que no se cambió nada. Vuelve a probar «Recargar» en un momento.',
  updateNotNow: 'Termina lo que estás haciendo y luego recarga para actualizar.',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'No se pudo cargar el generador de modelos AR. Comprueba tu conexión y vuelve a intentarlo.',
  arModelFailed: 'No se pudo crear el modelo AR de esta casa.',

  // hooks/use-photo-mode.ts
  photoFailed: 'No se pudo guardar la foto: la imagen no se pudo codificar.',
  albumFullTitle: 'El álbum guarda {cap} fotos de cada casa',
  albumFullBody: (p: MessageParams): string =>
    plural(Number(p.count), {
      one: 'Si guardas esta, se elimina la foto más antigua.',
      other: 'Si guardas esta, se eliminan las {count} fotos más antiguas.',
    }),
  albumFullConfirm: 'Guardar y eliminar',
  albumFullKeepsFirst: 'La primera foto de la casa siempre se queda, para «Antes / después».',

  // hooks/use-selection-actions.ts
  setStorageFull: 'No se pudo guardar el conjunto: el almacenamiento del navegador está lleno.',
  setSaved: 'Se guardó «{name}» en Conjuntos de muebles.',

  // hooks/use-room-transfer.ts
  roomCopied: 'Se copió {name}: «Pegar habitación» la coloca en cualquier planta.',

  // hooks/use-backup-reminder.ts
  backupFailed: 'No se pudo escribir el archivo de copia de seguridad. No se registró ninguna copia.',
  backupLeftOut: (p: MessageParams): string =>
    plural(Number(p.count), {
      one: '{count} distribución guardada no se pudo leer y no está en la copia de seguridad. Sigue en este navegador.',
      other: '{count} distribuciones guardadas no se pudieron leer y no están en la copia de seguridad. Siguen en este navegador.',
    }),
  backUp: 'Hacer copia',
  backUpName: 'Hacer una copia de seguridad de todas las casas en un archivo',

  // hooks/use-file-drop.ts
  fileStillOpening: 'Todavía se está abriendo un archivo.',
  fileUnreadable: 'No se pudo leer ese archivo.',

  // hooks/use-three-scene.ts
  engineFailed: 'No se pudo cargar el motor 3D.',
  noWebgl: 'WebGL no es compatible con tu entorno. Activa la aceleración por hardware o usa otro navegador.',
  rendererFailed: 'No se pudo inicializar el renderizador WebGL.',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: 'Esta compra de {price} te deja por encima del presupuesto de {budget}. ¿Colocarla de todos modos?',
  overBudgetRun: 'Estas {count} piezas cuestan {price} y te dejan por encima del presupuesto de {budget}. ¿Colocarlas de todos modos?',
  placeAnyway: 'Colocar de todos modos',
  layAnyway: 'Colocarlas de todos modos',
  surpriseReplaceTitle: '¿Reemplazar los muebles de esta planta por una distribución sorpresa?',
  surpriseReplaceBody: 'Las paredes, las escaleras y el jardín se quedan. Deshacer recupera los muebles.',
  surpriseMe: 'Sorpréndeme',
  overBudgetSurprise: 'Esta sorpresa de {price} te deja por encima del presupuesto de {budget}. ¿Colocarla de todos modos?',
  surpriseHouseChanged: 'La casa cambió mientras se te preguntaba, así que no se reemplazó nada. Vuelve a probar «Sorpréndeme».',

  // lib/saved-by.ts
  newerSaveTitle: 'Esta casa se guardó por última vez con la versión {stamp}, más reciente que esta ({current}).',
  newerSaveBody: 'Guardar aquí puede perder detalles que solo conoce la versión más reciente.',
  newerSaveBodyReload:
    'Guardar aquí puede perder detalles que solo conoce la versión más reciente. Hay una versión más reciente lista: al recargar la página se abre.',
  saveHereAnyway: 'Guardar aquí de todos modos',
  notNow: 'Ahora no',
  newerLibraryNote:
    'Se guardó con una versión más reciente ({savedBy}) que esta ({current}), así que pueden faltar detalles que solo esa versión conoce.',
};
