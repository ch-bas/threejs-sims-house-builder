import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

const savedLayouts = (count: number): string =>
  plural(count, { one: '{count} agencement enregistré', other: '{count} agencements enregistrés' });
const restorePoints = (count: number): string =>
  plural(count, { one: '{count} point de restauration', other: '{count} points de restauration' });
const keptVersions = (count: number): string => plural(count, { one: '{count} version gardée', other: '{count} versions gardées' });
const recoveryCopies = (count: number): string =>
  plural(count, { one: '{count} copie récupérée', other: '{count} copies récupérées' });
const receivedHouses = (count: number): string => plural(count, { one: '{count} maison reçue', other: '{count} maisons reçues' });
const customSets = (count: number): string =>
  plural(count, { one: '{count} ensemble personnalisé', other: '{count} ensembles personnalisés' });

export const storage: Translation<typeof en> = {
  // lib/backup-file.ts
  countSavedLayouts: (p) => savedLayouts(n(p)),
  countRestorePoints: (p) => restorePoints(n(p)),
  countKeptVersions: (p) => keptVersions(n(p)),
  countRecoveryCopies: (p) => recoveryCopies(n(p)),
  countReceivedHouses: (p) => receivedHouses(n(p)),
  countCustomSets: (p) => customSets(n(p)),
  countSettings: (p) => plural(n(p), { one: '{count} réglage', other: '{count} réglages' }),
  contentsHouse: 'une maison',
  contentsOnlySettings: 'uniquement des réglages',
  contentsUnreadable: (p) =>
    `${String(p.held)} ; ${plural(n(p), { one: '{count} élément illisible', other: '{count} éléments illisibles' })}`,
  restoreTitle: 'Restaurer depuis « {file} » ?',
  restoreBody:
    'Ce fichier contient : {contents}. La restauration ajoute ce qui manque à ce navigateur et ne remplace ni ne supprime jamais vos maisons, ensembles ou réglages ; la maison ouverte reste telle quelle. Des points de restauration plus anciens peuvent céder leur place.',
  restoreConfirm: 'Restaurer',

  // lib/backup.ts
  planImagesNotInBackup:
    'La sauvegarde a été téléchargée, mais une image de plan n’a pas pu être lue dans le stockage de ce navigateur : le fichier la nomme sans la contenir. Rechargez et sauvegardez de nouveau ; d’ici là, cette sauvegarde n’est pas comptée.',
  backupNotJson: 'Ce fichier n’est pas une sauvegarde — ce n’est pas du JSON.',
  backupNotOurs: 'Ce fichier n’est pas une sauvegarde faite par cet éditeur. Pour ouvrir une seule maison, utilisez Importer dans Actions sur l’agencement.',
  backupNewerVersion: 'Cette sauvegarde a été faite par une version plus récente de l’éditeur. Rechargez pour mettre à jour, puis réessayez.',
  failedReceivedHouses: 'les maisons reçues',
  failedCustomSets: 'les ensembles personnalisés',
  failedSavedLayout: 'l’agencement enregistré « {name} »',
  failedRecoveryCopy: 'une copie récupérée',
  failedSetting: 'un réglage',
  quotedName: '« {name} »',
  skippedReceived: (p) => `${receivedHouses(n(p))} (${String(p.names)}) : la boîte de réception est pleine`,
  skippedCustomSets: (p) => `${customSets(n(p))} : les ensembles sont au complet`,
  skippedCareer: 'votre carrière d’architecte : Remplacer garde celle de ce navigateur',
  skippedModeHouse: 'la maison de l’autre mode : Remplacer garde celle de ce navigateur',
  skippedRestorePoints: (p) => `${restorePoints(n(p))} : pas de place à côté des vôtres`,
  skippedKeptVersions: (p) => `${keptVersions(n(p))} : pas de place à côté des vôtres`,
  skippedRecoveryCopies: (p) => `${recoveryCopies(n(p))} : pas de place à côté des vôtres`,
  restoreAdded: 'Ajouté : {list}.',
  restoreNothingNew: 'Rien de nouveau à ajouter — ce navigateur contient déjà tout ce qui est dans la sauvegarde.',
  restoreNothingAdded: 'Rien n’a été ajouté.',
  restoreNotAdded: 'Non ajouté : {list}.',
  restoreDidntFit: 'N’a pas tenu dans le stockage du navigateur : {list}.',
  restoreInvalid: (p) =>
    plural(n(p), {
      one: '{count} élément du fichier n’a pas pu être lu et a été laissé de côté.',
      other: '{count} éléments du fichier n’ont pas pu être lus et ont été laissés de côté.',
    }),
  restoreDropped: (p) =>
    `Pour faire de la place, ${plural(n(p), {
      one: '{count} ancien point de restauration a été supprimé',
      other: '{count} anciens points de restauration ont été supprimés',
    })} ; rien d’autre n’a été remplacé ni supprimé ici.`,
  restoreNothingReplaced: 'Rien n’a été remplacé ni supprimé ici.',
  // lib/backup-file.ts: remplacement et retour en arrière (#707)
  planLibraryAdded: (p) => plural(n(p), { one: '{count} agencement enregistré ajouté', other: '{count} agencements enregistrés ajoutés' }),
  planLibraryReplaced: (p) => plural(n(p), { one: '{count} agencement enregistré écrasé', other: '{count} agencements enregistrés écrasés' }),
  planLibraryDeleted: (p) => plural(n(p), { one: '{count} agencement enregistré supprimé', other: '{count} agencements enregistrés supprimés' }),
  planLibraryUnlisted: (p) =>
    plural(n(p), {
      one: '{count} agencement enregistré impossible à lister supprimé',
      other: '{count} agencements enregistrés impossibles à lister supprimés',
    }),
  planReceived: 'maisons reçues : {before} → {after}',
  planCustomSets: 'ensembles personnalisés : {before} → {after}',
  planSettings: (p) => plural(n(p), { one: '{count} réglage modifié', other: '{count} réglages modifiés' }),
  planOnlyIndex: 'la liste des agencements enregistrés réécrite',
  replaceTitle: 'Remplacer par « {file} » ?',
  replaceBody:
    'Les agencements enregistrés, maisons reçues, ensembles personnalisés et réglages de ce navigateur correspondront à la sauvegarde : {changes}. La maison ouverte reste telle quelle, et les points de restauration, versions gardées et copies récupérées sont conservés. Une copie de sécurité de tout ce qui est remplacé ou supprimé est faite d’abord ; Annuler le remplacement, dans Stockage et sauvegarde, la remet en place.',
  replaceConfirm: 'Remplacer',
  replaceNothing: 'Ce navigateur correspond déjà à « {file} » : rien à remplacer.',
  replaceDone: 'Remplacé : {changes}. Annuler le remplacement, dans Stockage et sauvegarde, remet ce qui était là.',
  replaceDoneNoUndo: 'Remplacé : {changes}.',
  replaceChanged: 'Rien n’a été remplacé : le stockage de ce navigateur a changé après la question. Réessayez.',
  replaceNoVault: 'Rien n’a été remplacé : ce navigateur n’a pas pu garder d’abord une copie de sécurité. Utilisez plutôt Restaurer pour ajouter ce qui manque.',
  replaceQuota:
    'Rien n’a été remplacé : la sauvegarde ne tient pas dans le stockage du navigateur, et un remplacement ne supprime jamais de points de restauration pour faire de la place. Supprimez-en dans Stockage et sauvegarde, ou utilisez Restaurer pour ajouter ce qui manque.',
  replaceAutosaveRoom: 'Rien n’a été remplacé : il ne resterait plus de place pour l’enregistrement automatique, et la maison que vous modifiez ne serait plus enregistrée.',
  replaceBlocked: 'Rien n’a été remplacé : ce navigateur bloque le stockage du site.',
  replaceUnknown: 'Rien n’a été remplacé : le stockage du navigateur a refusé une écriture.',
  replaceNotRestored:
    'Le stockage du navigateur a refusé une écriture en cours de route, et tout n’a pas pu être remis en place d’un coup. Annuler le remplacement, dans Stockage et sauvegarde, remet ce qui était là.',
  putBackTitle: 'Annuler le remplacement fait {age} ?',
  putBackAgainTitle: 'Annuler le retour en arrière fait {age} ?',
  putBackBody: 'Ce navigateur revient à ce qu’il contenait avant : {changes}. Une copie de sécurité de ce qui est là maintenant est faite d’abord.',
  putBackConfirm: 'Remettre',
  putBackNothing: 'Ce navigateur contient déjà ce que contient la copie de sécurité : rien à remettre.',
  putBackDone: 'Remis en place : {changes}.',
  putBackUnreadable: 'La copie de sécurité est illisible, rien n’a donc été remis en place.',

  // lib/backup-reminder.ts
  reminderNever: 'Vos maisons ne se trouvent que dans ce navigateur. Un fichier de sauvegarde en garde une copie s’il efface ses données.',
  reminderLast: 'Dernière sauvegarde : {age}. Sauvegardez pour garder vos dernières modifications.',
  reminderHomeScreen: 'Ajouter à l’écran d’accueil évite que vos maisons soient effacées.',

  // lib/library.ts
  libraryRemedy: (p) => {
    const ways = [
      p.kept ? 'détachez une version gardée dans l’Historique' : null,
      p.layouts ? 'supprimez quelques agencements enregistrés' : null,
      p.image ? 'retirez l’image du plan' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} ou ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toUpperCase()}${listed.slice(1)}, puis réessayez.`
      : 'Libérez de l’espace dans Stockage et sauvegarde, puis réessayez.';
  },
  librarySaveAutosaveRoom:
    'Cette copie n’a pas été enregistrée : elle ne laisserait plus de place à l’enregistrement automatique, et la maison que vous modifiez cesserait d’être enregistrée. {remedy}',
  librarySaveQuota: 'Impossible d’enregistrer l’agencement — le stockage du navigateur est plein. {remedy}',
  librarySaveBlocked: 'Impossible d’enregistrer l’agencement — ce navigateur bloque le stockage des sites.',
  librarySaveUnknown: 'Impossible d’enregistrer l’agencement — le stockage du navigateur l’a refusé.',

  // lib/persistence.ts
  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const total = items + walls + zones;
    const capped = [
      items > 0 ? plural(items, { one: '{count} objet', other: '{count} objets' }) : null,
      walls > 0 ? plural(walls, { one: '{count} mur', other: '{count} murs' }) : null,
      zones > 0 ? plural(zones, { one: '{count} zone', other: '{count} zones' }) : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} et ${capped[capped.length - 1]}` : capped[0];
    // Agreement: feminine only when everything left out is zones.
    const feminine = items + walls === 0;
    const left = plural(total, {
      one: feminine ? 'a été laissée de côté' : 'a été laissé de côté',
      other: feminine ? 'ont été laissées de côté' : 'ont été laissés de côté',
    });
    return `Cette maison contenait plus que ce que l’éditeur garde sur un étage : ${what} ${left}.`;
  },
  trimmedPorchDoors: (p) =>
    plural(n(p), {
      one: n(p) === 1 ? 'Une deuxième porte de porche a été laissée de côté.' : '{count} porte de porche en trop a été laissée de côté.',
      other: '{count} portes de porche en trop ont été laissées de côté.',
    }),
  trimmedWalls: (p) =>
    plural(n(p), {
      one:
        n(p) === 1
          ? 'Un mur sans longueur, ou un deuxième mur du fond du porche, a été laissé de côté.'
          : '{count} mur sans longueur, ou en double du mur du fond du porche, a été laissé de côté.',
      other: '{count} murs sans longueur, ou en double du mur du fond du porche, ont été laissés de côté.',
    }),
  trimmedOriginalKept: 'L’original est gardé dans Gérer → Agencements enregistrés → Historique.',
  keptVersionEvicted: 'Une version gardée, « {label} », a été retirée pour que votre maison puisse être enregistrée.',
  keptVersionsUnreadableEvicted: 'Des versions gardées illisibles ont été retirées pour que votre maison puisse être enregistrée.',
  downloadWithoutPlanImage:
    'Le fichier nomme son image de plan sans la contenir : l’image n’a pas pu être lue dans le stockage de ce navigateur. La maison elle-même est complète.',

  // lib/version-history.ts
  keepMissing: 'Ce point de restauration n’existe plus : il a été effacé pour faire de la place.',
  keepUnreadable: 'Ce point de restauration est illisible : il ne peut donc pas être gardé.',
  keepFull: '{limit} versions sont déjà gardées. Cessez d’abord d’en garder une.',
  keepTooBig: 'Il n’y a pas de place pour garder cette version à côté des autres. Cessez d’abord d’en garder une.',
  keepAutosaveRoom:
    'Garder cette version ne laisserait plus de place pour enregistrer votre maison. Libérez d’abord de l’espace dans Stockage et sauvegarde.',
  keepStorage: 'Impossible de garder cette version : le stockage du navigateur est plein ou bloqué.',
  keepAlready: 'Cette version est déjà gardée.',

  // lib/storage-meter.ts
  tenantMain: 'Maison ouverte',
  tenantLibrary: 'Agencements enregistrés',
  tenantRestorePoints: 'Points de restauration',
  tenantKeptVersions: 'Versions gardées',
  tenantRecovery: 'Copies récupérées',
  tenantPasteboard: 'Maisons reçues',
  tenantCustomSets: 'Ensembles personnalisés',
  tenantSettings: 'Réglages',
  tenantOther: 'Autres sites à cette adresse',
  tenantAlbum: 'Album photo',
  albumPhotos: (p) => plural(n(p), { one: '{count} photo', other: '{count} photos' }, 'fr'),
  albumApart: 'Conservé dans la base de données de ce navigateur, en dehors de l’espace ci-dessus. Les sauvegardes n’incluent pas les photos.',
  sweptBlobs: (p) => plural(n(p), { one: 'Supprimé de la base de données : {count} image ou modèle inutilisé', other: 'Supprimés de la base de données : {count} images et modèles inutilisés' }, 'fr'),

  // lib/plan-image-ref.ts
  planImageGone:
    'L’image du plan n’est plus dans le stockage de ce navigateur (il l’a peut-être effacée). Restaurez une sauvegarde qui la contient, ou importez-la de nouveau.',
  planImageUnreadable:
    'L’image du plan n’a pas pu être lue dans le stockage de ce navigateur pour l’instant. Elle reste enregistrée avec la maison : rechargez pour réessayer.',

  // lib/share.ts
  shareTooLarge: 'Ce lien est bien plus volumineux que n’importe quelle maison : il n’a donc pas été ouvert.',
  shareNewerVersion:
    'Ce lien a été créé par une version plus récente de l’application : il ne peut donc pas être ouvert ici. Rechargez la page pour obtenir la dernière version.',
  shareUnreadable: 'Ce lien est cassé ou incomplet — il a peut-être été tronqué lors de la copie.',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'Le fichier a été enregistré sans son image de plan, qui n’a pas pu être lue dans le stockage de ce navigateur. Rechargez et exportez de nouveau.',

  // lib/blueprint.ts
  blueprintFailed: 'Le plan technique n’a pas pu être dessiné. Fermez quelques onglets et réessayez.',

  // lib/custom-sets.ts
  customSetDescription: (p) => `${plural(n(p), { one: '{count} objet', other: '{count} objets' })} · ensemble enregistré`,

  // lib/view-options.ts
  soundEnable: 'Activer les sons',
  soundAddAmbience: 'Ajouter l’ambiance : pluie, pas, oiseaux et portes en EXPLORER',
  soundMute: 'Couper les sons et l’ambiance',
  fileTooLarge: 'Ce fichier fait {size} Mo, bien plus que n’importe quel agencement de maison (la limite est de {limit} Mo) : il n’a donc pas été ouvert.',
  fileNotLayout: 'Fichier d’agencement non valide : sa structure ne correspond pas au schéma attendu.',
};
