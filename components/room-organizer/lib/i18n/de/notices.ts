import type { MessageParams, Translation } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  // hooks/use-import-export.ts
  screenshotFailed: 'Der Screenshot konnte nicht exportiert werden – das Bild ließ sich nicht kodieren.',
  glbFailed: 'GLB-Export fehlgeschlagen.',
  shareFileButton: 'Datei teilen',
  downloadFileButton: 'Datei herunterladen',
  shareFileName: 'Das Haus als Datei teilen',
  downloadFileName: 'Das Haus als Datei herunterladen',
  houseFileSent: 'Hausdatei gesendet.',
  tooLargeShareFile: 'Dieses Layout ist zu groß für einen Teilen-Link. Teile es stattdessen als Datei.',
  tooLargeDownloadFile: 'Dieses Layout ist zu groß für einen Teilen-Link. Lade es als Datei herunter und schick stattdessen die Datei.',
  linkSent: 'Teilen-Link gesendet.',
  linkSentPlanLeftOut: 'Teilen-Link gesendet. Das Grundrissbild wurde weggelassen, damit der Link kurz bleibt; die Datei enthält es.',
  linkCopied: 'Teilen-Link in die Zwischenablage kopiert.',
  linkCopiedPlanLeftOut:
    'Teilen-Link in die Zwischenablage kopiert. Das Grundrissbild wurde weggelassen, damit der Link kurz bleibt; die Datei enthält es.',
  copyLink: 'Kopiere diesen Teilen-Link:',
  shareAction: 'Teilen',
  shareActionName: 'Diesen Link teilen',
  importFailedBecause: 'Import fehlgeschlagen: {reason}',
  importFailed: 'Das Layout konnte nicht importiert werden. Bitte prüfe das Dateiformat.',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: 'Dein aktuelles Haus ersetzen durch {incoming}?',
  templateLabel: 'Vorlage „{name}“',
  sellBackNote: ' Mit festem Budget wird die Einrichtung zu {rate} % zurückverkauft.',
  sellBackNoteOff: ' Bei ausgeschaltetem festem Budget wird Einrichtung, die beim Ausschalten schon stand, weiter zu {rate} % zurückverkauft; verbucht für die Zeit, wenn es wieder an ist.',
  replaceTitleNamed: 'Dein aktuelles Haus durch „{name}“ ersetzen?',
  replaceTitleNamedFrom: 'Dein aktuelles Haus durch „{name}“ von {time} ersetzen?',
  replaceTitleRestorePoint: 'Dein aktuelles Haus durch den Wiederherstellungspunkt von {time} ersetzen?',
  replaceTitleRecovered: 'Dein aktuelles Haus durch die gerettete Kopie ersetzen?',
  replaceTitleImported: 'Dein aktuelles Haus durch das importierte Haus „{name}“ ersetzen?',
  replaceTitleTemplate: 'Dein aktuelles Haus durch die Vorlage „{template}“ ersetzen?',
  replaceTitleChallenge: 'Dein aktuelles Haus durch die Herausforderung „{challenge}“ ersetzen?',
  replaceBody: 'Mit Rückgängig holst du es zurück, und es bleibt unter Verwalten → Gespeicherte Layouts → Verlauf erhalten.{note}',
  replaceBodyOpening: 'Dein gespeichertes Haus wird noch geöffnet. Es bleibt unter Verwalten → Gespeicherte Layouts → Verlauf erhalten.{note}',
  replaceConfirm: 'Ersetzen',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'Die ersetzten Möbel wurden zu {rate} % zurückverkauft: {amount} abgeschrieben.',
  templateBookedLater: 'Die ersetzten Möbel wurden zu {rate} % zurückverkauft: {amount} verbucht für die Zeit, wenn das feste Budget wieder an ist.',
  challengeFundsNote:
    ' Die Herausforderung bringt eigene Mittel mit, {funds}, und schaltet das feste Budget ein; die Mittel dieses Hauses kehren mit dem Haus zurück.',

  // hooks/use-house-loading.ts
  sharedHouseName: 'das geteilte Haus',
  keptTourCopy: 'Kopie von „{name}“ behalten: Sie wird jetzt hier gespeichert.',
  keptTourCopyAside:
    'Kopie von „{name}“ behalten: Sie wird jetzt hier gespeichert. Dein vorheriges Haus bleibt als gerettete Kopie unter Verwalten → Gespeicherte Layouts → Verlauf erhalten.',

  // hooks/use-layout-persistence.ts
  openingHouseKept:
    'Dein gespeichertes Haus wurde noch geöffnet, daher bleibt eine Kopie davon unter Verwalten → Gespeicherte Layouts → Verlauf erhalten.',
  editsWhileOpening: 'Dein gespeichertes Haus ist fertig geöffnet, daher wurden Änderungen während des Ladens nicht übernommen.',
  noRoomToKeepYours:
    'Kein Platz, um zuerst eine Kopie deines eigenen Hauses zu behalten, daher wurde nichts geändert. Schaffe Platz unter Verwalten → Speicher („Eigenes bauen“ öffnet dein Haus) und öffne den Link dann erneut.',
  copyNotSavedQuota:
    'Speicher voll: Die Kopie konnte nicht gespeichert werden, daher wurde nichts geändert. Schaffe Platz unter Verwalten → Speicher und öffne den Link dann erneut.',
  copyNotSavedBlocked: 'Dieser Browser blockiert den Speicher der Website, daher kann hier keine Kopie behalten werden. Es wurde nichts geändert.',
  copyNotSavedUnknown: 'Die Kopie konnte nicht gespeichert werden, daher wurde nichts geändert. Versuch es gleich noch einmal.',
  copyNotSavedNewer:
    'Eine neuere Version des Editors hat dein Haus gespeichert, daher hat diese es nicht ersetzt. Wähle „Trotzdem hier speichern“, wenn du gefragt wirst (oder beim Speicherstatus), und behalte die Kopie dann erneut.',
  savedHouseUnreadable:
    'Dein gespeichertes Haus konnte nicht geöffnet werden, daher bleibt eine Kopie unter Verwalten → Gespeicherte Layouts → Verlauf erhalten.',
  openedWithoutPlan: 'Das Haus wurde ohne sein Grundrissbild geöffnet. {reason}',
  sharedHouseCrashed: 'Beim geteilten Haus ist ein Fehler aufgetreten und es konnte nicht angezeigt werden, daher ist dein eigenes Haus geöffnet.',
  sharedLinkTooLarge: 'Dieser geteilte Link ist viel größer als jedes Haus, daher wurde er nicht geöffnet. Dein eigenes Haus ist unverändert.',
  shareFailedOwnUnchanged: '{reason} Dein eigenes Haus ist unverändert.',

  // hooks/use-update-prompt.ts
  updateNewer: 'Eine neue Version ist bereit',
  updateStale: 'Dieser Tab läuft mit einer älteren Version',
  updateReload: 'Neu laden',
  updateActionName: 'Neu laden, um die neue Version zu öffnen',
  updateNotSaved: 'Deine letzte Änderung ist noch nicht gespeichert, daher wurde die Seite nicht neu geladen. Prüfe den Speicherstatus und versuch es dann erneut.',
  updateNewerSaved:
    'Ein anderer Tab hat eine neuere Version deines Hauses gespeichert, daher wurde die Seite nicht neu geladen. Wähle „Trotzdem hier speichern“ oder lade zuerst den anderen Tab neu.',
  updateStuck: 'Die neue Version ist nicht gestartet, daher wurde nichts geändert. Versuch „Neu laden“ gleich noch einmal.',
  updateNotNow: 'Mach zuerst fertig, woran du gerade arbeitest, und lade dann neu, um zu aktualisieren.',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'Der AR-Modell-Ersteller konnte nicht geladen werden. Prüfe deine Verbindung und versuch es erneut.',
  arModelFailed: 'Das AR-Modell dieses Hauses konnte nicht erstellt werden.',

  // hooks/use-photo-mode.ts
  photoFailed: 'Das Foto konnte nicht gespeichert werden – das Bild ließ sich nicht kodieren.',
  albumFullTitle: 'Das Album behält {cap} Fotos pro Haus',
  albumFullBody: (p: MessageParams): string =>
    p.count === 1 ? 'Wenn du dieses behältst, wird das älteste Foto entfernt.' : `Wenn du dieses behältst, werden die ${p.count} ältesten Fotos entfernt.`,
  albumFullConfirm: 'Behalten und entfernen',
  albumFullKeepsFirst: 'Das erste Foto des Hauses bleibt immer, für „Vorher / nachher“.',

  // hooks/use-selection-actions.ts
  setStorageFull: 'Das Set konnte nicht gespeichert werden – der Browserspeicher ist voll.',
  setSaved: '„{name}“ unter Möbelsets gespeichert.',

  // hooks/use-room-transfer.ts
  roomCopied: '„{name}“ kopiert: Mit „Raum einfügen“ setzt du ihn auf ein beliebiges Stockwerk.',

  // hooks/use-backup-reminder.ts
  backupFailed: 'Die Sicherungsdatei konnte nicht geschrieben werden. Es wurde keine Sicherung vermerkt.',
  backupLeftOut: (p: MessageParams): string =>
    p.count === 1
      ? '1 gespeichertes Layout konnte nicht gelesen werden und ist nicht in der Sicherung. Es bleibt in diesem Browser.'
      : `${p.count} gespeicherte Layouts konnten nicht gelesen werden und sind nicht in der Sicherung. Sie bleiben in diesem Browser.`,
  backUp: 'Sichern',
  backUpName: 'Alle Häuser in einer Datei sichern',

  // hooks/use-file-drop.ts
  fileStillOpening: 'Eine Datei wird noch geöffnet.',
  fileUnreadable: 'Diese Datei konnte nicht gelesen werden.',

  // hooks/use-three-scene.ts
  engineFailed: 'Die 3D-Engine konnte nicht geladen werden.',
  noWebgl: 'WebGL wird in deiner Umgebung nicht unterstützt. Aktiviere bitte die Hardwarebeschleunigung oder nutze einen anderen Browser.',
  rendererFailed: 'Der WebGL-Renderer konnte nicht gestartet werden.',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: 'Dieser Kauf für {price} bringt dich über dein Budget von {budget}. Trotzdem platzieren?',
  overBudgetRun: 'Diese {count} Teile kosten {price} und bringen dich über dein Budget von {budget}. Trotzdem verlegen?',
  placeAnyway: 'Trotzdem platzieren',
  layAnyway: 'Trotzdem verlegen',
  surpriseReplaceTitle: 'Die Möbel auf diesem Stockwerk durch eine Überraschungseinrichtung ersetzen?',
  surpriseReplaceBody: 'Wände, Treppen und der Garten bleiben. Mit Rückgängig holst du die Möbel zurück.',
  surpriseMe: 'Überrasch mich',
  overBudgetSurprise: 'Diese Überraschung für {price} bringt dich über dein Budget von {budget}. Trotzdem platzieren?',
  surpriseHouseChanged: 'Das Haus hat sich geändert, während du gefragt wurdest, daher wurde nichts ersetzt. Versuch „Überrasch mich“ noch einmal.',

  // lib/saved-by.ts
  newerSaveTitle: 'Dieses Haus wurde zuletzt mit Version {stamp} gespeichert, die neuer ist als diese ({current}).',
  newerSaveBody: 'Wenn du hier speicherst, können Details verloren gehen, die nur die neuere Version kennt.',
  newerSaveBodyReload:
    'Wenn du hier speicherst, können Details verloren gehen, die nur die neuere Version kennt. Eine neuere Version ist bereit: Lade die Seite neu, um sie zu öffnen.',
  saveHereAnyway: 'Trotzdem hier speichern',
  notNow: 'Nicht jetzt',
  newerLibraryNote:
    'Er wurde mit einer neueren Version ({savedBy}) als dieser ({current}) gespeichert, daher fehlen eventuell Details, die nur jene Version kennt.',
};
