import { type MessageParams, type Translation, plural } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  // hooks/use-import-export.ts
  screenshotFailed: 'Impossible d’exporter la capture d’écran — l’image n’a pas pu être encodée.',
  glbFailed: 'L’export GLB a échoué.',
  shareFileButton: 'Partager le fichier',
  downloadFileButton: 'Télécharger le fichier',
  shareFileName: 'Partager la maison sous forme de fichier',
  downloadFileName: 'Télécharger la maison sous forme de fichier',
  houseFileSent: 'Fichier de la maison envoyé.',
  tooLargeShareFile: 'Cet agencement est trop volumineux pour tenir dans un lien de partage. Partagez-le plutôt sous forme de fichier.',
  tooLargeDownloadFile:
    'Cet agencement est trop volumineux pour tenir dans un lien de partage. Téléchargez-le sous forme de fichier et envoyez plutôt ce fichier.',
  linkSent: 'Lien de partage envoyé.',
  linkSentPlanLeftOut: 'Lien de partage envoyé. L’image du plan a été laissée de côté pour le garder court ; le fichier la conserve.',
  linkCopied: 'Lien de partage copié dans le presse-papiers.',
  linkCopiedPlanLeftOut:
    'Lien de partage copié dans le presse-papiers. L’image du plan a été laissée de côté pour le garder court ; le fichier la conserve.',
  copyLink: 'Copiez ce lien de partage :',
  shareAction: 'Partager',
  shareActionName: 'Partager ce lien',
  importFailedBecause: 'Échec de l’import : {reason}',
  importFailed: 'Impossible d’importer l’agencement. Vérifiez le format du fichier.',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: 'Remplacer votre maison actuelle par {incoming} ?',
  templateLabel: 'le modèle « {name} »',
  sellBackNote: ' Avec le budget strict activé, les meubles sont revendus à {rate} %.',
  sellBackNoteOff: ' Avec le budget strict désactivé, les meubles déjà là lors de sa désactivation sont toujours revendus à {rate} %, comptés pour sa réactivation.',
  replaceTitleNamed: 'Remplacer votre maison actuelle par « {name} » ?',
  replaceTitleNamedFrom: 'Remplacer votre maison actuelle par « {name} » de {time} ?',
  replaceTitleRestorePoint: 'Remplacer votre maison actuelle par le point de restauration de {time} ?',
  replaceTitleRecovered: 'Remplacer votre maison actuelle par la copie récupérée ?',
  replaceTitleImported: 'Remplacer votre maison actuelle par la maison importée « {name} » ?',
  replaceTitleTemplate: 'Remplacer votre maison actuelle par le modèle « {template} » ?',
  replaceTitleChallenge: 'Remplacer votre maison actuelle par le défi « {challenge} » ?',
  replaceBody: 'Annuler la rétablit, et elle est gardée dans Gérer → Agencements enregistrés → Historique.{note}',
  replaceBodyOpening: 'Votre maison enregistrée est encore en cours d’ouverture. Elle est gardée dans Gérer → Agencements enregistrés → Historique.{note}',
  replaceConfirm: 'Remplacer',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'Les meubles remplacés ont été revendus à {rate} % : {amount} passés en perte.',
  templateBookedLater: 'Les meubles remplacés ont été revendus à {rate} % : {amount} comptés pour la réactivation du budget strict.',
  challengeFundsNote:
    ' Le défi apporte son propre budget, {funds}, avec le budget strict activé ; le budget de cette maison revient avec lui.',

  // hooks/use-house-loading.ts
  sharedHouseName: 'la maison partagée',
  keptTourCopy: 'Copie de « {name} » gardée : elle s’enregistre ici désormais.',
  keptTourCopyAside:
    'Copie de « {name} » gardée : elle s’enregistre ici désormais. Votre maison précédente est gardée comme copie récupérée dans Gérer → Agencements enregistrés → Historique.',

  // hooks/use-layout-persistence.ts
  openingHouseKept:
    'Votre maison enregistrée était encore en cours d’ouverture : une copie en est donc gardée dans Gérer → Agencements enregistrés → Historique.',
  editsWhileOpening: 'Votre maison enregistrée a fini de s’ouvrir : les modifications faites pendant le chargement n’ont donc pas été gardées.',
  noRoomToKeepYours:
    'Pas assez de place pour garder d’abord une copie de votre propre maison : rien n’a donc été modifié. Libérez de l’espace dans Gérer → Stockage et sauvegarde (Construire la vôtre ouvre votre maison), puis rouvrez le lien.',
  copyNotSavedQuota:
    'Stockage plein : la copie n’a pas pu être enregistrée, rien n’a donc été modifié. Libérez de l’espace dans Gérer → Stockage et sauvegarde, puis rouvrez le lien.',
  copyNotSavedBlocked: 'Ce navigateur bloque le stockage des sites : aucune copie ne peut être gardée ici. Rien n’a été modifié.',
  copyNotSavedUnknown: 'La copie n’a pas pu être enregistrée, rien n’a donc été modifié. Réessayez dans un instant.',
  copyNotSavedNewer:
    'Une version plus récente de l’éditeur a enregistré votre maison : celle-ci ne l’a donc pas remplacée. Choisissez Enregistrer ici quand même lorsque la question s’affiche (ou sous l’état de l’enregistrement), puis gardez de nouveau la copie.',
  savedHouseUnreadable:
    'Votre maison enregistrée n’a pas pu être ouverte : une copie en a donc été gardée dans Gérer → Agencements enregistrés → Historique.',
  openedWithoutPlan: 'La maison s’est ouverte sans son plan. {reason}',
  sharedHouseCrashed: 'La maison partagée a rencontré une erreur et n’a pas pu être affichée : c’est donc votre propre maison qui est ouverte.',
  sharedLinkTooLarge: 'Ce lien partagé est bien plus volumineux que n’importe quelle maison : il n’a donc pas été ouvert. Votre propre maison n’a pas changé.',
  shareFailedOwnUnchanged: '{reason} Votre propre maison n’a pas changé.',

  // hooks/use-update-prompt.ts
  updateNewer: 'Une nouvelle version est prête',
  updateStale: 'Cet onglet utilise une version plus ancienne',
  updateReload: 'Recharger',
  updateActionName: 'Recharger pour ouvrir la nouvelle version',
  updateNotSaved:
    'Votre dernière modification n’est pas encore enregistrée : la page n’a donc pas été rechargée. Vérifiez l’état de l’enregistrement, puis réessayez.',
  updateNewerSaved:
    'Un autre onglet a enregistré une version plus récente de votre maison : la page n’a donc pas été rechargée. Choisissez Enregistrer ici quand même, ou rechargez d’abord cet onglet.',
  updateStuck: 'La nouvelle version n’a pas démarré : rien n’a donc été modifié. Réessayez Recharger dans un instant.',
  updateNotNow: 'Terminez d’abord ce que vous faites, puis rechargez pour mettre à jour.',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'Impossible de charger le créateur de modèle RA. Vérifiez votre connexion et réessayez.',
  arModelFailed: 'Impossible de créer le modèle RA de cette maison.',

  // hooks/use-photo-mode.ts
  photoFailed: 'Impossible d’enregistrer la photo — l’image n’a pas pu être encodée.',
  albumFullTitle: 'L’album garde {cap} photos par maison',
  albumFullBody: (p: MessageParams): string =>
    plural(Number(p.count), {
      one: 'Garder celle-ci retire la photo la plus ancienne.',
      other: 'Garder celle-ci retire les {count} photos les plus anciennes.',
    }),
  albumFullConfirm: 'Garder et retirer',
  albumFullKeepsFirst: 'La première photo de la maison reste toujours, pour « Avant / après ».',

  // hooks/use-selection-actions.ts
  setStorageFull: 'Impossible d’enregistrer l’ensemble — le stockage du navigateur est plein.',
  setSaved: 'Ensemble « {name} » enregistré dans le panneau Ensembles de meubles.',

  // hooks/use-room-transfer.ts
  roomCopied: 'Pièce « {name} » copiée : Coller la pièce la pose sur n’importe quel étage.',

  // hooks/use-backup-reminder.ts
  backupFailed: 'Impossible d’écrire le fichier de sauvegarde. Aucune sauvegarde n’a été comptée.',
  backupLeftOut: (p: MessageParams): string =>
    plural(Number(p.count), {
      one: '{count} agencement enregistré n’a pas pu être lu et n’est pas dans la sauvegarde. Il reste dans ce navigateur.',
      other: '{count} agencements enregistrés n’ont pas pu être lus et ne sont pas dans la sauvegarde. Ils restent dans ce navigateur.',
    }),
  backUp: 'Sauvegarder',
  backUpName: 'Sauvegarder toutes les maisons dans un fichier',

  // hooks/use-file-drop.ts
  fileStillOpening: 'Un fichier est encore en cours d’ouverture.',
  fileUnreadable: 'Impossible de lire ce fichier.',

  // hooks/use-three-scene.ts
  engineFailed: 'Échec du chargement du moteur 3D.',
  noWebgl: 'WebGL n’est pas pris en charge dans votre environnement. Activez l’accélération matérielle ou utilisez un autre navigateur.',
  rendererFailed: 'Échec de l’initialisation du moteur de rendu WebGL.',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: 'Cet achat de {price} vous fait dépasser le budget de {budget}. Le placer quand même ?',
  overBudgetRun: 'Ces {count} éléments coûtent {price} et vous font dépasser le budget de {budget}. Les poser quand même ?',
  placeAnyway: 'Placer quand même',
  layAnyway: 'Poser quand même',
  surpriseReplaceTitle: 'Remplacer les meubles de cet étage par un agencement surprise ?',
  surpriseReplaceBody: 'Les murs, les escaliers et le jardin restent. Annuler fait revenir les meubles.',
  surpriseMe: 'Surprenez-moi',
  overBudgetSurprise: 'Cette surprise à {price} vous fait dépasser le budget de {budget}. La placer quand même ?',
  surpriseHouseChanged: 'La maison a changé pendant la question : rien n’a donc été remplacé. Réessayez Surprenez-moi.',

  // lib/saved-by.ts
  newerSaveTitle: 'Cette maison a été enregistrée en dernier par la version {stamp}, plus récente que celle-ci ({current}).',
  newerSaveBody: 'Enregistrer ici peut perdre des détails que seule la version plus récente connaît.',
  newerSaveBodyReload:
    'Enregistrer ici peut perdre des détails que seule la version plus récente connaît. Une version plus récente est prête : recharger la page l’ouvre.',
  saveHereAnyway: 'Enregistrer ici quand même',
  notNow: 'Pas maintenant',
  newerLibraryNote:
    'Il a été enregistré par une version plus récente ({savedBy}) que celle-ci ({current}) : des détails que seule cette version connaît peuvent donc manquer.',
};
