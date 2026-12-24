import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

// 日本語には複数形がないため、どれも `other` だけです。
const savedLayouts = (count: number): string => plural(count, { other: '保存したレイアウト {count} 件' });
const restorePoints = (count: number): string => plural(count, { other: '復元ポイント {count} 件' });
const keptVersions = (count: number): string => plural(count, { other: '残した版 {count} 件' });
const recoveryCopies = (count: number): string => plural(count, { other: '復元したコピー {count} 件' });
const receivedHouses = (count: number): string => plural(count, { other: '受け取った家 {count} 件' });
const customSets = (count: number): string => plural(count, { other: 'カスタムセット {count} 件' });
const parts = (count: number): string => plural(count, { other: '{count} 件の項目' });

export const storage: Translation<typeof en> = {
  countSavedLayouts: (p) => savedLayouts(n(p)),
  countRestorePoints: (p) => restorePoints(n(p)),
  countKeptVersions: (p) => keptVersions(n(p)),
  countRecoveryCopies: (p) => recoveryCopies(n(p)),
  countReceivedHouses: (p) => receivedHouses(n(p)),
  countCustomSets: (p) => customSets(n(p)),
  countSettings: (p) => plural(n(p), { other: '設定 {count} 件' }),
  contentsHouse: '家 1 軒',
  contentsOnlySettings: '設定のみ',
  contentsUnreadable: (p) => `${String(p.held)}（ほかに読み込めない項目が ${n(p)} 件）`,
  restoreTitle: '「{file}」から復元しますか？',
  restoreBody:
    '{contents}が含まれています。復元では、このブラウザーにないものを追加するだけで、家、セット、設定を置き換えたり削除したりすることはありません。開いている家もそのままです。空き容量を作るため、古い復元ポイントが削除されることがあります。',
  restoreConfirm: '復元',

  planImagesNotInBackup:
    'バックアップはダウンロードされましたが、間取り図の画像をこのブラウザーのストレージから読み込めなかったため、ファイルには画像の名前だけが記録され、画像そのものは含まれていません。再読み込みしてもう一度バックアップしてください。それまでは、このバックアップはバックアップ済みとして扱われません。',
  backupNotJson: 'このファイルはバックアップではありません — JSON ではありません。',
  backupNotOurs: 'このファイルはこのエディターで作成したバックアップではありません。家を 1 軒だけ開くには、「レイアウト操作」の「読み込み」を使ってください。',
  backupNewerVersion: 'このバックアップはエディターの新しいバージョンで作成されています。再読み込みして更新してから、もう一度お試しください。',
  failedReceivedHouses: '受け取った家',
  failedCustomSets: 'カスタムセット',
  failedSavedLayout: '保存したレイアウト「{name}」',
  failedRecoveryCopy: '復元したコピー 1 件',
  failedSetting: '設定 1 件',
  quotedName: '「{name}」',
  skippedReceived: (p) => `${receivedHouses(n(p))}（${String(p.names)}）：受け取り箱がいっぱいです`,
  skippedCustomSets: (p) => `${customSets(n(p))}：セットがいっぱいです`,
  skippedCareer: '建築家キャリア：置き換えてもこのブラウザーのキャリアが残ります',
  skippedModeHouse: 'もう一方のモードの家：置き換えてもこのブラウザーの家が残ります',
  skippedRestorePoints: (p) => `${restorePoints(n(p))}：既存のものと並べて置く空き容量がありません`,
  skippedKeptVersions: (p) => `${keptVersions(n(p))}：既存のものと並べて置く空き容量がありません`,
  skippedRecoveryCopies: (p) => `${recoveryCopies(n(p))}：既存のものと並べて置く空き容量がありません`,
  restoreAdded: '{list}を追加しました。',
  restoreNothingNew: '追加するものはありません — このブラウザーにはバックアップの内容がすべてそろっています。',
  restoreNothingAdded: '何も追加されませんでした。',
  restoreNotAdded: '追加されなかったもの：{list}。',
  restoreDidntFit: 'ブラウザーのストレージに収まらなかったもの：{list}。',
  restoreInvalid: (p) => `ファイルのうち ${parts(n(p))}を読み込めなかったため、除外しました。`,
  restoreDropped: (p) =>
    `空き容量を作るため、古い${plural(n(p), { other: '復元ポイント {count} 件' })}を削除しました。それ以外は何も置き換えたり削除したりしていません。`,
  restoreNothingReplaced: 'ここでは何も置き換えたり削除したりしていません。',
  // lib/backup-file.ts：置き換えとその取り消し (#707)
  planLibraryAdded: (p) => `${savedLayouts(n(p))}を追加`,
  planLibraryReplaced: (p) => `${savedLayouts(n(p))}を上書き`,
  planLibraryDeleted: (p) => `${savedLayouts(n(p))}を削除`,
  planLibraryUnlisted: (p) => `一覧に出せない保存したレイアウト ${n(p)} 件を削除`,
  planReceived: '受け取った家：{before} → {after}',
  planCustomSets: 'カスタムセット：{before} → {after}',
  planSettings: (p) => `設定 ${n(p)} 件を変更`,
  planOnlyIndex: '保存したレイアウトの一覧を書き直し',
  replaceTitle: '「{file}」で置き換えますか？',
  replaceBody:
    'このブラウザーの保存したレイアウト、受け取った家、カスタムセット、設定がバックアップと同じになります：{changes}。開いている家はそのままで、復元ポイント、残した版、復元したコピーも残ります。置き換えや削除の対象はすべて、先に安全用のコピーを取ります。「ストレージとバックアップ」の「置き換えを取り消す」で元に戻せます。',
  replaceConfirm: '置き換える',
  replaceNothing: 'このブラウザーはすでに「{file}」と同じです。置き換えるものはありません。',
  replaceDone: '置き換えました：{changes}。「ストレージとバックアップ」の「置き換えを取り消す」で元に戻せます。',
  replaceDoneNoUndo: '置き換えました：{changes}。',
  replaceChanged: '何も置き換えていません。確認のあとでこのブラウザーのストレージが変わりました。もう一度お試しください。',
  replaceNoVault: '何も置き換えていません。このブラウザーでは先に安全用のコピーを保存できませんでした。代わりに「復元」で足りないものを追加してください。',
  replaceQuota:
    '何も置き換えていません。バックアップがブラウザーのストレージに収まりません。置き換えでは、空きを作るために復元ポイントを削除することはありません。「ストレージとバックアップ」でいくつか削除するか、「復元」で足りないものを追加してください。',
  replaceAutosaveRoom: '何も置き換えていません。自動保存の空きがなくなり、編集中の家が保存されなくなります。',
  replaceBlocked: '何も置き換えていません。このブラウザーはサイトのストレージをブロックしています。',
  replaceUnknown: '何も置き換えていません。ブラウザーのストレージが書き込みを拒否しました。',
  replaceNotRestored:
    'ブラウザーのストレージが途中で書き込みを拒否し、すべてをすぐには戻せませんでした。「ストレージとバックアップ」の「置き換えを取り消す」で元に戻せます。',
  putBackTitle: '{age}の置き換えを取り消しますか？',
  putBackAgainTitle: '{age}の取り消しを元に戻しますか？',
  putBackBody: 'このブラウザーを前の状態に戻します：{changes}。先に今の状態の安全用コピーを取ります。',
  putBackConfirm: '元に戻す',
  putBackNothing: 'このブラウザーはすでに安全用コピーと同じ内容です。戻すものはありません。',
  putBackDone: '元に戻しました：{changes}。',
  putBackUnreadable: '安全用のコピーを読み取れないため、何も戻していません。',

  reminderNever: 'あなたの家はこのブラウザーの中にしかありません。ブラウザーがデータを消去しても、バックアップファイルがあればコピーが残ります。',
  reminderLast: '最後のバックアップは{age}です。最新の変更を残すにはバックアップしてください。',
  reminderHomeScreen: '「ホーム画面に追加」すると、家が消去されるのを防げます。',

  libraryRemedy: (p) => {
    const ways = [
      p.kept ? '「履歴」で残した版を「固定解除」する' : null,
      p.layouts ? '保存したレイアウトをいくつか削除する' : null,
      p.image ? '間取り図の画像を外す' : null,
    ].filter((way): way is string => way !== null);
    return ways.length > 0
      ? `${ways.join('か、')}などして空き容量を作り、もう一度お試しください。`
      : '「ストレージとバックアップ」で空き容量を作り、もう一度お試しください。';
  },
  librarySaveAutosaveRoom:
    'このコピーは保存されませんでした。保存すると自動保存の空き容量がなくなり、編集中の家が保存されなくなるためです。{remedy}',
  librarySaveQuota: 'レイアウトを保存できませんでした — ブラウザーのストレージがいっぱいです。{remedy}',
  librarySaveBlocked: 'レイアウトを保存できませんでした — このブラウザーはサイトのストレージをブロックしています。',
  librarySaveUnknown: 'レイアウトを保存できませんでした — ブラウザーのストレージに拒否されました。',

  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const capped = [
      items > 0 ? `アイテム ${items} 個` : null,
      walls > 0 ? `壁 ${walls} 枚` : null,
      zones > 0 ? `ゾーン ${zones} 個` : null,
    ].filter((part): part is string => part !== null);
    return `この家には、エディターが 1 つの階に保持できる数を超える要素があったため、${capped.join('、')}を除外しました。`;
  },
  trimmedPorchDoors: (p) =>
    n(p) === 1 ? '2 つ目のポーチのドアを除外しました。' : `余分なポーチのドア ${n(p)} 個を除外しました。`,
  trimmedWalls: (p) =>
    n(p) === 1
      ? '長さのない壁、または 2 つ目のポーチの奥の壁を除外しました。'
      : `長さのない壁、またはポーチの奥の壁と重複する壁 ${n(p)} 枚を除外しました。`,
  trimmedOriginalKept: '元の家は「管理 → 保存したレイアウト → 履歴」に残っています。',
  keptVersionEvicted: '家を保存するため、残した版「{label}」を削除しました。',
  keptVersionsUnreadableEvicted: '家を保存するため、読み込めない残した版を削除しました。',
  downloadWithoutPlanImage:
    'このファイルには間取り図の画像の名前だけが記録され、画像そのものは含まれていません。このブラウザーのストレージから画像を読み込めなかったためです。家そのものはすべて含まれています。',

  keepMissing: 'その復元ポイントはもうありません。空き容量を作るために削除されました。',
  keepUnreadable: 'その復元ポイントは読み込めないため、残せません。',
  keepFull: 'すでに {limit} 件の版を残しています。先にどれかを残すのをやめてください。',
  keepTooBig: 'この版をほかの版と並べて残す空き容量がありません。先にどれかを残すのをやめてください。',
  keepAutosaveRoom: 'この版を残すと、家を保存する空き容量がなくなります。先に「ストレージとバックアップ」で空き容量を作ってください。',
  keepStorage: 'この版を残せませんでした。ブラウザーのストレージがいっぱいか、ブロックされています。',
  keepAlready: 'この版はすでに残しています。',

  tenantMain: '開いている家',
  tenantLibrary: '保存したレイアウト',
  tenantRestorePoints: '復元ポイント',
  tenantKeptVersions: '残した版',
  tenantRecovery: '復元したコピー',
  tenantPasteboard: '受け取った家',
  tenantCustomSets: 'カスタムセット',
  tenantSettings: '設定',
  tenantOther: '同じアドレスのほかのサイト',
  tenantAlbum: 'フォトアルバム',
  albumPhotos: (p) => plural(n(p), { other: '{count} 枚の写真' }, 'ja'),
  albumApart: 'このブラウザのデータベースに、上の容量とは別に保存されます。バックアップに写真は含まれません。',
  sweptBlobs: (p) => plural(n(p), { other: 'データベースから削除: 未使用の画像とモデル {count} 件' }, 'ja'),

  planImageGone:
    '間取り図の画像はもうこのブラウザーのストレージにありません（ブラウザーが消去した可能性があります）。画像を含むバックアップから復元するか、もう一度アップロードしてください。',
  planImageUnreadable:
    '今は間取り図の画像をこのブラウザーのストレージから読み込めませんでした。画像は家と一緒に保存されたままです。再読み込みしてもう一度お試しください。',

  shareTooLarge: 'このリンクはどの家よりもはるかに大きいため、開きませんでした。',
  shareNewerVersion: 'このリンクはアプリの新しいバージョンで作成されたため、ここでは開けません。ページを再読み込みして最新バージョンにしてください。',
  shareUnreadable: 'このリンクは壊れているか不完全です — コピーしたときに途中で切れた可能性があります。',

  exportWithoutPlanImage:
    'このブラウザーのストレージから間取り図の画像を読み込めなかったため、ファイルは画像なしで保存されました。再読み込みしてもう一度エクスポートしてください。',

  blueprintFailed: '設計図を描けませんでした。いくつかのタブを閉じて、もう一度お試しください。',

  customSetDescription: (p) => `${plural(n(p), { other: 'アイテム {count} 個' })} · 保存したセット`,

  soundEnable: 'サウンドを有効にする',
  soundAddAmbience: '環境音を追加：探索中の雨、足音、鳥の声、ドアの音',
  soundMute: 'サウンドと環境音をミュート',
  fileTooLarge: 'このファイルは {size} MB あり、どの家のレイアウトよりもはるかに大きいため（上限は {limit} MB）、開きませんでした。',
  fileNotLayout: '無効なレイアウトファイルです。構造が想定されたスキーマと一致しません。',
};
