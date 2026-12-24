import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

const savedLayouts = (count: number): string => plural(count, { one: '{count} gespeichertes Layout', other: '{count} gespeicherte Layouts' });
const restorePoints = (count: number): string => plural(count, { one: '{count} Wiederherstellungspunkt', other: '{count} Wiederherstellungspunkte' });
const keptVersions = (count: number): string => plural(count, { one: '{count} behaltene Version', other: '{count} behaltene Versionen' });
const recoveryCopies = (count: number): string => plural(count, { one: '{count} gerettete Kopie', other: '{count} gerettete Kopien' });
const receivedHouses = (count: number): string => plural(count, { one: '{count} empfangenes Haus', other: '{count} empfangene Häuser' });
const customSets = (count: number): string => plural(count, { one: '{count} eigenes Set', other: '{count} eigene Sets' });
const parts = (count: number): string => plural(count, { one: '{count} Teil', other: '{count} Teile' });
const wasWere = (count: number): string => (count === 1 ? 'wurde' : 'wurden');

export const storage: Translation<typeof en> = {
  // lib/backup-file.ts
  countSavedLayouts: (p) => savedLayouts(n(p)),
  countRestorePoints: (p) => restorePoints(n(p)),
  countKeptVersions: (p) => keptVersions(n(p)),
  countRecoveryCopies: (p) => recoveryCopies(n(p)),
  countReceivedHouses: (p) => receivedHouses(n(p)),
  countCustomSets: (p) => customSets(n(p)),
  countSettings: (p) => plural(n(p), { one: '{count} Einstellung', other: '{count} Einstellungen' }),
  contentsHouse: 'ein Haus',
  contentsOnlySettings: 'nur Einstellungen',
  contentsUnreadable: (p) => `${String(p.held)}; ${parts(n(p))} nicht lesbar`,
  restoreTitle: 'Aus „{file}“ wiederherstellen?',
  restoreBody:
    'Sie enthält: {contents}. Beim Wiederherstellen kommt nur dazu, was diesem Browser fehlt; deine Häuser, Sets und Einstellungen werden nie ersetzt oder gelöscht, und das offene Haus bleibt, wie es ist. Ältere Wiederherstellungspunkte können Platz machen müssen.',
  restoreConfirm: 'Wiederherstellen',

  // lib/backup.ts
  planImagesNotInBackup:
    'Die Sicherung wurde heruntergeladen, aber ein Grundrissbild konnte nicht aus dem Speicher dieses Browsers gelesen werden: Die Datei nennt es, enthält es aber nicht. Lade neu und sichere noch einmal; bis dahin zählt diese Sicherung nicht.',
  backupNotJson: 'Diese Datei ist keine Sicherung – sie ist kein JSON.',
  backupNotOurs: 'Diese Datei ist keine Sicherung aus diesem Editor. Um ein einzelnes Haus zu öffnen, nutze Importieren unter Layout-Aktionen.',
  backupNewerVersion: 'Diese Sicherung stammt aus einer neueren Version des Editors. Lade neu, um zu aktualisieren, und versuch es dann noch einmal.',
  failedReceivedHouses: 'empfangene Häuser',
  failedCustomSets: 'eigene Sets',
  failedSavedLayout: 'gespeichertes Layout „{name}“',
  failedRecoveryCopy: 'eine gerettete Kopie',
  failedSetting: 'eine Einstellung',
  quotedName: '„{name}“',
  skippedReceived: (p) => `${receivedHouses(n(p))} (${String(p.names)}): die Pinnwand ist voll`,
  skippedCustomSets: (p) => `${customSets(n(p))}: kein Platz mehr für Sets`,
  skippedCareer: 'deine Architekten-Karriere: Ersetzen behält die dieses Browsers',
  skippedModeHouse: 'das Haus des anderen Modus: Ersetzen behält das dieses Browsers',
  skippedRestorePoints: (p) => `${restorePoints(n(p))}: kein Platz neben deinen`,
  skippedKeptVersions: (p) => `${keptVersions(n(p))}: kein Platz neben deinen`,
  skippedRecoveryCopies: (p) => `${recoveryCopies(n(p))}: kein Platz neben deinen`,
  restoreAdded: 'Hinzugefügt: {list}.',
  restoreNothingNew: 'Nichts Neues hinzuzufügen – dieser Browser hat schon alles aus der Sicherung.',
  restoreNothingAdded: 'Es wurde nichts hinzugefügt.',
  restoreNotAdded: 'Nicht hinzugefügt: {list}.',
  restoreDidntFit: 'Passte nicht in den Browserspeicher: {list}.',
  restoreInvalid: (p) => `${parts(n(p))} der Datei ${n(p) === 1 ? 'konnte' : 'konnten'} nicht gelesen werden und ${wasWere(n(p))} ausgelassen.`,
  restoreDropped: (p) =>
    `Um Platz zu schaffen, ${n(p) === 1 ? 'wurde' : 'wurden'} ${plural(n(p), { one: '{count} älterer Wiederherstellungspunkt', other: '{count} ältere Wiederherstellungspunkte' })} entfernt; sonst wurde hier nichts ersetzt oder gelöscht.`,
  restoreNothingReplaced: 'Hier wurde nichts ersetzt oder gelöscht.',
  // lib/backup-file.ts: Ersetzen und Zurücklegen (#707)
  planLibraryAdded: (p) => `${savedLayouts(n(p))} hinzugefügt`,
  planLibraryReplaced: (p) => `${savedLayouts(n(p))} überschrieben`,
  planLibraryDeleted: (p) => `${savedLayouts(n(p))} gelöscht`,
  planLibraryUnlisted: (p) =>
    plural(n(p), { one: '{count} nicht auflistbares gespeichertes Layout gelöscht', other: '{count} nicht auflistbare gespeicherte Layouts gelöscht' }),
  planReceived: 'empfangene Häuser: {before} → {after}',
  planCustomSets: 'eigene Sets: {before} → {after}',
  planSettings: (p) => plural(n(p), { one: '{count} Einstellung geändert', other: '{count} Einstellungen geändert' }),
  planOnlyIndex: 'die Liste der gespeicherten Layouts neu geschrieben',
  replaceTitle: 'Durch „{file}“ ersetzen?',
  replaceBody:
    'Gespeicherte Layouts, empfangene Häuser, eigene Sets und Einstellungen in diesem Browser entsprechen danach der Sicherung: {changes}. Das offene Haus bleibt, wie es ist; Wiederherstellungspunkte, behaltene Versionen und gerettete Kopien bleiben erhalten. Zuerst wird eine Sicherheitskopie von allem angelegt, was ersetzt oder gelöscht wird; „Ersetzen rückgängig“ unter Speicher & Sicherung legt es zurück.',
  replaceConfirm: 'Ersetzen',
  replaceNothing: 'Dieser Browser entspricht „{file}“ bereits: Es gibt nichts zu ersetzen.',
  replaceDone: 'Ersetzt: {changes}. „Ersetzen rückgängig“ unter Speicher & Sicherung legt zurück, was vorher hier war.',
  replaceDoneNoUndo: 'Ersetzt: {changes}.',
  replaceChanged: 'Nichts wurde ersetzt: Der Speicher dieses Browsers hat sich nach der Frage geändert. Versuch es noch einmal.',
  replaceNoVault: 'Nichts wurde ersetzt: Dieser Browser konnte vorher keine Sicherheitskopie anlegen. Nutze stattdessen Wiederherstellen, um Fehlendes hinzuzufügen.',
  replaceQuota:
    'Nichts wurde ersetzt: Die Sicherung passt nicht in den Browserspeicher, und Ersetzen löscht nie Wiederherstellungspunkte, um Platz zu machen. Lösche einige unter Speicher & Sicherung oder nutze Wiederherstellen, um Fehlendes hinzuzufügen.',
  replaceAutosaveRoom: 'Nichts wurde ersetzt: Für das automatische Speichern bliebe kein Platz, und das Haus, das du bearbeitest, würde nicht mehr gespeichert.',
  replaceBlocked: 'Nichts wurde ersetzt: Dieser Browser blockiert den Speicher der Website.',
  replaceUnknown: 'Nichts wurde ersetzt: Der Browserspeicher hat einen Schreibvorgang abgelehnt.',
  replaceNotRestored:
    'Der Browserspeicher hat mittendrin einen Schreibvorgang abgelehnt, und nicht alles konnte sofort zurückgelegt werden. „Ersetzen rückgängig“ unter Speicher & Sicherung legt zurück, was vorher hier war.',
  putBackTitle: 'Das Ersetzen von {age} rückgängig machen?',
  putBackAgainTitle: 'Das Zurücklegen von {age} rückgängig machen?',
  putBackBody: 'Dieser Browser kehrt zu dem zurück, was er vorher hatte: {changes}. Zuerst wird eine Sicherheitskopie des jetzigen Stands angelegt.',
  putBackConfirm: 'Zurücklegen',
  putBackNothing: 'Dieser Browser enthält bereits, was die Sicherheitskopie enthält: Es gibt nichts zurückzulegen.',
  putBackDone: 'Zurückgelegt: {changes}.',
  putBackUnreadable: 'Die Sicherheitskopie ist nicht lesbar, deshalb wurde nichts zurückgelegt.',

  // lib/backup-reminder.ts
  reminderNever: 'Deine Häuser gibt es nur in diesem Browser. Eine Sicherungsdatei behält eine Kopie, falls er seine Daten löscht.',
  reminderLast: 'Deine letzte Sicherung: {age}. Sichere, um deine neuesten Änderungen zu behalten.',
  reminderHomeScreen: '„Zum Home-Bildschirm“ schützt deine Häuser davor, gelöscht zu werden.',

  // lib/library.ts
  libraryRemedy: (p) => {
    const ways = [
      p.kept ? 'heb das Behalten einer Version im Verlauf auf' : null,
      p.layouts ? 'lösch ein paar gespeicherte Layouts' : null,
      p.image ? 'entfern das Grundrissbild' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} oder ${ways[ways.length - 1]}` : ways[0];
    return listed
      ? `${listed.charAt(0).toUpperCase()}${listed.slice(1)} und versuch es noch einmal.`
      : 'Schaff etwas Platz unter Speicher & Sicherung und versuch es noch einmal.';
  },
  librarySaveAutosaveRoom:
    'Diese Kopie wurde nicht gespeichert: Sie ließe keinen Platz für das automatische Speichern, und das Haus, das du bearbeitest, würde nicht mehr gespeichert. {remedy}',
  librarySaveQuota: 'Das Layout konnte nicht gespeichert werden – der Browserspeicher ist voll. {remedy}',
  librarySaveBlocked: 'Das Layout konnte nicht gespeichert werden – dieser Browser blockiert den Speicher für Websites.',
  librarySaveUnknown: 'Das Layout konnte nicht gespeichert werden – der Browserspeicher hat es abgelehnt.',

  // lib/persistence.ts
  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const capped = [
      items > 0 ? plural(items, { one: '{count} Objekt', other: '{count} Objekte' }) : null,
      walls > 0 ? plural(walls, { one: '{count} Wand', other: '{count} Wände' }) : null,
      zones > 0 ? plural(zones, { one: '{count} Zone', other: '{count} Zonen' }) : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} und ${capped[capped.length - 1]}` : capped[0];
    return `Dieses Haus hatte mehr, als der Editor auf einem Stockwerk behält, deshalb ${items + walls + zones === 1 ? 'wurde' : 'wurden'} ${what} ausgelassen.`;
  },
  trimmedPorchDoors: (p) =>
    n(p) === 1 ? 'Eine zweite Tür des Eingangsbereichs wurde ausgelassen.' : `${n(p)} zusätzliche Türen des Eingangsbereichs wurden ausgelassen.`,
  trimmedWalls: (p) =>
    n(p) === 1
      ? 'Eine Wand ohne Länge oder eine zweite Rückwand des Eingangsbereichs wurde ausgelassen.'
      : `${n(p)} Wände ohne Länge oder Wiederholungen der Rückwand des Eingangsbereichs wurden ausgelassen.`,
  trimmedOriginalKept: 'Das Original liegt unter Verwalten → Gespeicherte Layouts → Verlauf.',
  keptVersionEvicted: 'Eine behaltene Version, „{label}“, wurde entfernt, damit dein Haus gespeichert werden konnte.',
  keptVersionsUnreadableEvicted: 'Unlesbare behaltene Versionen wurden entfernt, damit dein Haus gespeichert werden konnte.',
  downloadWithoutPlanImage:
    'Die Datei nennt ihr Grundrissbild, enthält es aber nicht: Das Bild konnte nicht aus dem Speicher dieses Browsers gelesen werden. Das Haus selbst ist vollständig.',

  // lib/version-history.ts
  keepMissing: 'Dieser Wiederherstellungspunkt ist weg: Er wurde gelöscht, um Platz zu schaffen.',
  keepUnreadable: 'Dieser Wiederherstellungspunkt ist nicht lesbar und kann deshalb nicht behalten werden.',
  keepFull: 'Es werden schon {limit} Versionen behalten. Hör zuerst auf, eine davon zu behalten.',
  keepTooBig: 'Neben den anderen ist kein Platz, um diese Version zu behalten. Hör zuerst auf, eine davon zu behalten.',
  keepAutosaveRoom: 'Wenn du diese Version behältst, bleibt deinem Haus kein Platz zum Speichern. Schaff zuerst etwas Platz unter Speicher & Sicherung.',
  keepStorage: 'Diese Version konnte nicht behalten werden: Der Browserspeicher ist voll oder blockiert.',
  keepAlready: 'Diese Version wird schon behalten.',

  // lib/storage-meter.ts
  tenantMain: 'Offenes Haus',
  tenantLibrary: 'Gespeicherte Layouts',
  tenantRestorePoints: 'Wiederherstellungspunkte',
  tenantKeptVersions: 'Behaltene Versionen',
  tenantRecovery: 'Gerettete Kopien',
  tenantPasteboard: 'Empfangene Häuser',
  tenantCustomSets: 'Eigene Sets',
  tenantSettings: 'Einstellungen',
  tenantOther: 'Andere Websites unter dieser Adresse',
  tenantAlbum: 'Fotoalbum',
  albumPhotos: (p) => plural(n(p), { one: '{count} Foto', other: '{count} Fotos' }, 'de'),
  albumApart: 'In der Datenbank dieses Browsers gespeichert, außerhalb des Speichers oben. Sicherungen enthalten keine Fotos.',
  sweptBlobs: (p) => plural(n(p), { one: 'Aus der Datenbank entfernt: {count} unbenutztes Bild oder Modell', other: 'Aus der Datenbank entfernt: {count} unbenutzte Bilder und Modelle' }, 'de'),

  // lib/plan-image-ref.ts
  planImageGone:
    'Das Grundrissbild ist nicht mehr im Speicher dieses Browsers (der Browser hat es vielleicht gelöscht). Stell eine Sicherung wieder her, die es enthält, oder lade es erneut hoch.',
  planImageUnreadable:
    'Das Grundrissbild konnte gerade nicht aus dem Speicher dieses Browsers gelesen werden. Es bleibt mit dem Haus gespeichert: Lade neu, um es noch einmal zu versuchen.',

  // lib/share.ts
  shareTooLarge: 'Dieser Link ist viel größer als jedes Haus und wurde deshalb nicht geöffnet.',
  shareNewerVersion: 'Dieser Link stammt aus einer neueren Version der App und kann hier nicht geöffnet werden. Lade die Seite neu, um die neueste Version zu bekommen.',
  shareUnreadable: 'Dieser Link ist kaputt oder unvollständig – vielleicht wurde er beim Kopieren abgeschnitten.',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'Die Datei wurde ohne ihr Grundrissbild gespeichert, weil es nicht aus dem Speicher dieses Browsers gelesen werden konnte. Lade neu und exportiere noch einmal.',

  // lib/blueprint.ts
  blueprintFailed: 'Der Bauplan konnte nicht gezeichnet werden. Schließ ein paar Tabs und versuch es noch einmal.',

  // lib/custom-sets.ts
  customSetDescription: (p) => `${plural(n(p), { one: '{count} Objekt', other: '{count} Objekte' })} · gespeichertes Set`,

  // lib/view-options.ts
  soundEnable: 'Töne einschalten',
  soundAddAmbience: 'Atmosphäre dazu: Regen, Schritte, Vögel und Türen in ERKUNDEN',
  soundMute: 'Töne und Atmosphäre stumm',
  fileTooLarge: 'Diese Datei ist {size} MB groß, weit mehr als jedes Haus-Layout (die Grenze liegt bei {limit} MB), deshalb wurde sie nicht geöffnet.',
  fileNotLayout: 'Ungültige Layout-Datei: Der Aufbau passt nicht zum erwarteten Schema.',
};
