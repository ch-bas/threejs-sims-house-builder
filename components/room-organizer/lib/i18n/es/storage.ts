import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

const savedLayouts = (count: number): string =>
  plural(count, { one: '{count} distribución guardada', other: '{count} distribuciones guardadas' }, 'es');
const restorePoints = (count: number): string =>
  plural(count, { one: '{count} punto de restauración', other: '{count} puntos de restauración' }, 'es');
const keptVersions = (count: number): string =>
  plural(count, { one: '{count} versión conservada', other: '{count} versiones conservadas' }, 'es');
const recoveryCopies = (count: number): string =>
  plural(count, { one: '{count} copia recuperada', other: '{count} copias recuperadas' }, 'es');
const receivedHouses = (count: number): string =>
  plural(count, { one: '{count} casa recibida', other: '{count} casas recibidas' }, 'es');
const customSets = (count: number): string =>
  plural(count, { one: '{count} conjunto personalizado', other: '{count} conjuntos personalizados' }, 'es');

export const storage: Translation<typeof en> = {
  // lib/backup-file.ts: what a backup holds, and the restore question
  countSavedLayouts: (p) => savedLayouts(n(p)),
  countRestorePoints: (p) => restorePoints(n(p)),
  countKeptVersions: (p) => keptVersions(n(p)),
  countRecoveryCopies: (p) => recoveryCopies(n(p)),
  countReceivedHouses: (p) => receivedHouses(n(p)),
  countCustomSets: (p) => customSets(n(p)),
  countSettings: (p) => plural(n(p), { one: '{count} ajuste', other: '{count} ajustes' }, 'es'),
  contentsHouse: 'una casa',
  contentsOnlySettings: 'solo ajustes',
  contentsUnreadable: (p) =>
    `${String(p.held)}; ${plural(n(p), { one: '{count} parte no se puede leer', other: '{count} partes no se pueden leer' }, 'es')}`,
  restoreTitle: '¿Restaurar desde «{file}»?',
  restoreBody:
    'Contiene {contents}. La restauración añade lo que le falta a este navegador y nunca reemplaza ni elimina tus casas, conjuntos o ajustes; la casa abierta se queda como está. Es posible que se eliminen puntos de restauración antiguos para hacer espacio.',
  restoreConfirm: 'Restaurar',

  // lib/backup.ts: backups that can't be read, and what a restore did
  planImagesNotInBackup:
    'La copia de seguridad se descargó, pero no se pudo leer una imagen de plano del almacenamiento de este navegador, así que el archivo la menciona sin contenerla. Recarga y vuelve a hacer la copia de seguridad; hasta entonces, esta copia no cuenta.',
  backupNotJson: 'Este archivo no es una copia de seguridad: no es JSON.',
  backupNotOurs:
    'Este archivo no es una copia de seguridad hecha con este editor. Para abrir una sola casa, usa «Importar» en Acciones de distribución.',
  backupNewerVersion:
    'Esta copia de seguridad se hizo con una versión más reciente del editor. Recarga para actualizar y vuelve a intentarlo.',
  failedReceivedHouses: 'casas recibidas',
  failedCustomSets: 'conjuntos personalizados',
  failedSavedLayout: 'la distribución guardada «{name}»',
  failedRecoveryCopy: 'una copia recuperada',
  failedSetting: 'un ajuste',
  quotedName: '«{name}»',
  skippedReceived: (p) => `${receivedHouses(n(p))} (${String(p.names)}): el tablón de casas está lleno`,
  skippedCustomSets: (p) => `${customSets(n(p))}: no caben más conjuntos`,
  skippedCareer: 'tu carrera de arquitecto: Reemplazar conserva la de este navegador',
  skippedModeHouse: 'la casa del otro modo: Reemplazar conserva la de este navegador',
  skippedRestorePoints: (p) => `${restorePoints(n(p))}: no hay espacio junto a los tuyos`,
  skippedKeptVersions: (p) => `${keptVersions(n(p))}: no hay espacio junto a las tuyas`,
  skippedRecoveryCopies: (p) => `${recoveryCopies(n(p))}: no hay espacio junto a las tuyas`,
  restoreAdded: 'Se añadió: {list}.',
  restoreNothingNew: 'No hay nada nuevo que añadir: este navegador ya tiene todo lo que contiene la copia de seguridad.',
  restoreNothingAdded: 'No se añadió nada.',
  restoreNotAdded: 'No se añadió: {list}.',
  restoreDidntFit: 'No cupo en el almacenamiento del navegador: {list}.',
  restoreInvalid: (p) =>
    plural(
      n(p),
      {
        one: '{count} parte del archivo no se pudo leer y se dejó fuera.',
        other: '{count} partes del archivo no se pudieron leer y se dejaron fuera.',
      },
      'es',
    ),
  restoreDropped: (p) =>
    `Para hacer espacio, ${plural(
      n(p),
      {
        one: 'se eliminó {count} punto de restauración antiguo',
        other: 'se eliminaron {count} puntos de restauración antiguos',
      },
      'es',
    )}; nada más se reemplazó ni se eliminó aquí.`,
  restoreNothingReplaced: 'Aquí no se reemplazó ni se eliminó nada.',
  // lib/backup-file.ts: a Replace restore and its put-back (#707)
  planLibraryAdded: (p) =>
    plural(n(p), { one: '{count} distribución guardada añadida', other: '{count} distribuciones guardadas añadidas' }, 'es'),
  planLibraryReplaced: (p) =>
    plural(n(p), { one: '{count} distribución guardada sobrescrita', other: '{count} distribuciones guardadas sobrescritas' }, 'es'),
  planLibraryDeleted: (p) =>
    plural(n(p), { one: '{count} distribución guardada eliminada', other: '{count} distribuciones guardadas eliminadas' }, 'es'),
  planLibraryUnlisted: (p) =>
    plural(
      n(p),
      {
        one: '{count} distribución guardada que no se puede listar eliminada',
        other: '{count} distribuciones guardadas que no se pueden listar eliminadas',
      },
      'es',
    ),
  planReceived: 'casas recibidas: {before} → {after}',
  planCustomSets: 'conjuntos personalizados: {before} → {after}',
  planSettings: (p) => plural(n(p), { one: '{count} ajuste cambiado', other: '{count} ajustes cambiados' }, 'es'),
  planOnlyIndex: 'la lista de distribuciones guardadas reescrita',
  replaceTitle: '¿Reemplazar con «{file}»?',
  replaceBody:
    'Las distribuciones guardadas, las casas recibidas, los conjuntos personalizados y los ajustes de este navegador coincidirán con la copia de seguridad: {changes}. La casa abierta se queda como está, y los puntos de restauración, las versiones conservadas y las copias recuperadas se mantienen. Antes se hace una copia preventiva de todo lo que se reemplace o elimine; Deshacer el reemplazo, en Almacenamiento y copia de seguridad, lo repone.',
  replaceConfirm: 'Reemplazar',
  replaceNothing: 'Este navegador ya coincide con «{file}»: no hay nada que reemplazar.',
  replaceDone:
    'Reemplazado: {changes}. Deshacer el reemplazo, en Almacenamiento y copia de seguridad, repone lo que había aquí.',
  replaceDoneNoUndo: 'Reemplazado: {changes}.',
  replaceChanged:
    'No se reemplazó nada: el almacenamiento de este navegador cambió después de la pregunta. Vuelve a intentarlo.',
  replaceNoVault:
    'No se reemplazó nada: este navegador no pudo hacer antes una copia preventiva. Usa Restaurar para añadir lo que falta.',
  replaceQuota:
    'No se reemplazó nada: la copia de seguridad no cabe en el almacenamiento del navegador, y un reemplazo nunca elimina puntos de restauración para hacer espacio. Elimina algunos en Almacenamiento y copia de seguridad, o usa Restaurar para añadir lo que falta.',
  replaceAutosaveRoom:
    'No se reemplazó nada: no dejaría espacio para el guardado automático, y la casa que estás editando dejaría de guardarse.',
  replaceBlocked: 'No se reemplazó nada: este navegador está bloqueando el almacenamiento del sitio.',
  replaceUnknown: 'No se reemplazó nada: el almacenamiento del navegador rechazó una escritura.',
  replaceNotRestored:
    'El almacenamiento del navegador rechazó una escritura a medio camino, y no se pudo reponer todo de una vez. Deshacer el reemplazo, en Almacenamiento y copia de seguridad, repone lo que había aquí.',
  putBackTitle: '¿Deshacer el reemplazo hecho {age}?',
  putBackAgainTitle: '¿Deshacer la reposición hecha {age}?',
  putBackBody: 'Este navegador vuelve a lo que tenía antes: {changes}. Antes se hace una copia preventiva de lo que hay ahora.',
  putBackConfirm: 'Reponer',
  putBackNothing: 'Este navegador ya tiene lo mismo que la copia preventiva: no hay nada que reponer.',
  putBackDone: 'Repuesto: {changes}.',
  putBackUnreadable: 'No se puede leer la copia preventiva, así que no se repuso nada.',

  // lib/backup-reminder.ts
  reminderNever:
    'Tus casas solo están en este navegador. Un archivo de copia de seguridad guarda una copia por si el navegador borra sus datos.',
  reminderLast: 'Tu última copia de seguridad fue {age}. Haz una copia para conservar tus últimos cambios.',
  reminderHomeScreen: 'Añadir a la pantalla de inicio evita que se borren tus casas.',

  // lib/library.ts: a library save that didn't happen
  libraryRemedy: (p) => {
    const ways = [
      p.kept ? 'deja de conservar una versión en el Historial' : null,
      p.layouts ? 'elimina algunas distribuciones guardadas' : null,
      p.image ? 'quita la imagen del plano' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} o ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toUpperCase()}${listed.slice(1)}, y vuelve a intentarlo.`
      : 'Libera espacio en Almacenamiento y copia de seguridad y vuelve a intentarlo.';
  },
  librarySaveAutosaveRoom:
    'Esta copia no se guardó: no dejaría espacio para el guardado automático, y la casa que estás editando dejaría de guardarse. {remedy}',
  librarySaveQuota: 'No se pudo guardar la distribución: el almacenamiento del navegador está lleno. {remedy}',
  librarySaveBlocked: 'No se pudo guardar la distribución: este navegador está bloqueando el almacenamiento del sitio.',
  librarySaveUnknown: 'No se pudo guardar la distribución: el almacenamiento del navegador la rechazó.',

  // lib/persistence.ts: a load that left something out, and what a save evicted
  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const total = items + walls + zones;
    const capped = [
      items > 0 ? plural(items, { one: '{count} objeto', other: '{count} objetos' }, 'es') : null,
      walls > 0 ? plural(walls, { one: '{count} pared', other: '{count} paredes' }, 'es') : null,
      zones > 0 ? plural(zones, { one: '{count} zona', other: '{count} zonas' }, 'es') : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} y ${capped[capped.length - 1]}` : capped[0];
    const left = plural(total, { one: 'se dejó fuera', other: 'se dejaron fuera' }, 'es');
    return `Esta casa tenía más de lo que el editor admite en una planta, así que ${left} ${what}.`;
  },
  trimmedPorchDoors: (p) =>
    n(p) === 1
      ? 'Se dejó fuera una segunda puerta del porche.'
      : plural(
          n(p),
          {
            one: 'Se dejó fuera {count} puerta de porche de más.',
            other: 'Se dejaron fuera {count} puertas de porche de más.',
          },
          'es',
        ),
  trimmedWalls: (p) =>
    n(p) === 1
      ? 'Se dejó fuera una pared sin longitud o una segunda pared trasera del porche.'
      : plural(
          n(p),
          {
            one: 'Se dejó fuera {count} pared sin longitud o que repetía la pared trasera del porche.',
            other: 'Se dejaron fuera {count} paredes sin longitud o que repetían la pared trasera del porche.',
          },
          'es',
        ),
  trimmedOriginalKept: 'El original se conserva en Gestionar → Distribuciones guardadas → Historial.',
  keptVersionEvicted: 'Se eliminó una versión conservada, «{label}», para que tu casa pudiera guardarse.',
  keptVersionsUnreadableEvicted: 'Se eliminaron versiones conservadas ilegibles para que tu casa pudiera guardarse.',
  downloadWithoutPlanImage:
    'El archivo menciona su imagen de plano sin contenerla: no se pudo leer la imagen del almacenamiento de este navegador. La casa en sí está completa.',

  // lib/version-history.ts: why a version couldn't be kept
  keepMissing: 'Ese punto de restauración ya no existe: se borró para hacer espacio.',
  keepUnreadable: 'Ese punto de restauración no se puede leer, así que no se puede conservar.',
  keepFull: 'Ya hay {limit} versiones conservadas. Deja de conservar una primero.',
  keepTooBig: 'No hay espacio para conservar esta versión junto a las demás. Deja de conservar una primero.',
  keepAutosaveRoom:
    'Conservar esta versión dejaría a tu casa sin espacio para guardarse. Libera espacio en Almacenamiento y copia de seguridad primero.',
  keepStorage: 'No se pudo conservar esta versión: el almacenamiento del navegador está lleno o bloqueado.',
  keepAlready: 'Esta versión ya está conservada.',

  // lib/storage-meter.ts: the meter's rows
  tenantMain: 'Casa abierta',
  tenantLibrary: 'Distribuciones guardadas',
  tenantRestorePoints: 'Puntos de restauración',
  tenantKeptVersions: 'Versiones conservadas',
  tenantRecovery: 'Copias recuperadas',
  tenantPasteboard: 'Casas recibidas',
  tenantCustomSets: 'Conjuntos personalizados',
  tenantSettings: 'Ajustes',
  tenantOther: 'Otros sitios en esta dirección',
  tenantAlbum: 'Álbum de fotos',
  albumPhotos: (p) => plural(n(p), { one: '{count} foto', other: '{count} fotos' }, 'es'),
  albumApart: 'Se guarda en la base de datos de este navegador, fuera del espacio de arriba. Las copias de seguridad no incluyen fotos.',
  sweptBlobs: (p) => plural(n(p), { one: 'Eliminado de la base de datos: {count} imagen o modelo sin usar', other: 'Eliminados de la base de datos: {count} imágenes y modelos sin usar' }, 'es'),

  // lib/plan-image-ref.ts
  planImageGone:
    'La imagen del plano ya no está en el almacenamiento de este navegador (es posible que el navegador la haya borrado). Restaura una copia de seguridad que la tenga o vuelve a subirla.',
  planImageUnreadable:
    'No se pudo leer la imagen del plano del almacenamiento de este navegador en este momento. Sigue guardada con la casa: recarga para volver a intentarlo.',

  // lib/share.ts: a link that didn't open
  shareTooLarge: 'Este enlace es mucho más grande que cualquier casa, así que no se abrió.',
  shareNewerVersion:
    'Este enlace se creó con una versión más reciente de la aplicación, así que no se puede abrir aquí. Recarga la página para obtener la última versión.',
  shareUnreadable: 'Este enlace está roto o incompleto: puede que se haya cortado al copiarlo.',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'El archivo se guardó sin su imagen de plano, que no se pudo leer del almacenamiento de este navegador. Recarga y vuelve a exportar.',

  // lib/blueprint.ts
  blueprintFailed: 'No se pudo dibujar el plano técnico. Cierra algunas pestañas y vuelve a intentarlo.',

  // lib/custom-sets.ts: a saved set's line in the sets list
  customSetDescription: (p) =>
    `${plural(n(p), { one: '{count} objeto', other: '{count} objetos' }, 'es')} · conjunto guardado`,

  // lib/view-options.ts: the sound tile
  soundEnable: 'Activar los sonidos',
  soundAddAmbience: 'Añadir ambiente: lluvia, pasos, pájaros y puertas en EXPLORAR',
  soundMute: 'Silenciar los sonidos y el ambiente',
  // lib/file-io.ts: why a file didn't open (inside importFailedBecause)
  fileTooLarge:
    'Este archivo ocupa {size} MB, mucho más que cualquier casa (el límite es {limit} MB), así que no se abrió.',
  fileNotLayout: 'Archivo de distribución no válido: su estructura no coincide con el esquema esperado.',
};
