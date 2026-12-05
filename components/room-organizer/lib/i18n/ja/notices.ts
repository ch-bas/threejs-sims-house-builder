import type { Translation } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  screenshotFailed: 'スクリーンショットをエクスポートできませんでした — 画像のエンコードに失敗しました。',
  glbFailed: 'GLB のエクスポートに失敗しました。',
  shareFileButton: 'ファイルを共有',
  downloadFileButton: 'ファイルをダウンロード',
  shareFileName: '家をファイルとして共有',
  downloadFileName: '家をファイルとしてダウンロード',
  houseFileSent: '家のファイルを送信しました。',
  tooLargeShareFile: 'このレイアウトは大きすぎて共有リンクに収まりません。代わりにファイルとして共有してください。',
  tooLargeDownloadFile: 'このレイアウトは大きすぎて共有リンクに収まりません。ファイルとしてダウンロードし、それを送ってください。',
  linkSent: '共有リンクを送信しました。',
  linkSentPlanLeftOut: '共有リンクを送信しました。リンクを短くするため間取り図の画像は含めていません。ファイルには含まれます。',
  linkCopied: '共有リンクをクリップボードにコピーしました。',
  linkCopiedPlanLeftOut: '共有リンクをクリップボードにコピーしました。リンクを短くするため間取り図の画像は含めていません。ファイルには含まれます。',
  copyLink: 'この共有リンクをコピーしてください：',
  shareAction: '共有',
  shareActionName: 'このリンクを共有',
  importFailedBecause: '読み込みに失敗しました：{reason}',
  importFailed: 'レイアウトを読み込めませんでした。ファイル形式を確認してください。',

  replaceTitle: '今の家を{incoming}に置き換えますか？',
  templateLabel: 'テンプレート「{name}」',
  sellBackNote: '予算制限がオンのため、家具は {rate}% で売却されます。',
  sellBackNoteOff: '予算制限がオフでも、オフにする前からある家具は {rate}% で売却され、オンに戻すと計上されます。',
  replaceTitleNamed: '今の家を「{name}」に置き換えますか？',
  replaceTitleNamedFrom: '今の家を {time} の「{name}」に置き換えますか？',
  replaceTitleRestorePoint: '今の家を {time} の復元ポイントに置き換えますか？',
  replaceTitleRecovered: '今の家を復元したコピーに置き換えますか？',
  replaceTitleImported: '今の家を読み込んだ「{name}」に置き換えますか？',
  replaceTitleTemplate: '今の家をテンプレート「{template}」に置き換えますか？',
  replaceTitleChallenge: '今の家をチャレンジ「{challenge}」に置き換えますか？',
  replaceBody: '「元に戻す」で今の家に戻せます。また「管理 → 保存したレイアウト → 履歴」にも残ります。{note}',
  replaceBodyOpening: '保存した家はまだ開いている途中です。「管理 → 保存したレイアウト → 履歴」に残ります。{note}',
  replaceConfirm: '置き換える',

  templateSoldBack: '置き換えた家具は {rate}% で売却されました：{amount} を損失として計上しました。',
  templateBookedLater: '置き換えた家具は {rate}% で売却されました：{amount} は予算制限をオンに戻すと計上されます。',
  challengeFundsNote: 'チャレンジには独自の資金 {funds} があり、予算制限がオンになります。この家の資金は、この家を戻すと一緒に戻ります。',

  sharedHouseName: '共有された家',
  keptTourCopy: '「{name}」のコピーを残しました。これからはここに保存されます。',
  keptTourCopyAside:
    '「{name}」のコピーを残しました。これからはここに保存されます。以前の家は復元したコピーとして「管理 → 保存したレイアウト → 履歴」に残っています。',

  openingHouseKept: '保存した家がまだ開いている途中だったため、そのコピーを「管理 → 保存したレイアウト → 履歴」に残しました。',
  editsWhileOpening: '保存した家が開き終わりました。読み込み中に行った変更は保持されていません。',
  noRoomToKeepYours:
    '先にご自分の家のコピーを残す空き容量がないため、何も変更していません。「管理 → ストレージ」で空き容量を作り（「自分の家を建てる」でご自分の家が開きます）、もう一度リンクを開いてください。',
  copyNotSavedQuota: 'ストレージがいっぱいでコピーを保存できなかったため、何も変更していません。「管理 → ストレージ」で空き容量を作り、もう一度リンクを開いてください。',
  copyNotSavedBlocked: 'このブラウザーはサイトのストレージをブロックしているため、ここにコピーを残せません。何も変更していません。',
  copyNotSavedUnknown: 'コピーを保存できなかったため、何も変更していません。しばらくしてからもう一度お試しください。',
  copyNotSavedNewer:
    'エディターの新しいバージョンがあなたの家を保存しているため、このバージョンでは置き換えませんでした。確認が表示されたら（または保存状態の下で）「それでもここに保存」を選び、もう一度コピーを残してください。',
  savedHouseUnreadable: '保存した家を開けなかったため、そのコピーを「管理 → 保存したレイアウト → 履歴」に残しました。',
  openedWithoutPlan: '家は間取り図なしで開きました。{reason}',
  sharedHouseCrashed: '共有された家でエラーが発生して表示できなかったため、ご自分の家を開いています。',
  sharedLinkTooLarge: 'この共有リンクはどの家よりもはるかに大きいため、開きませんでした。ご自分の家は変更されていません。',
  shareFailedOwnUnchanged: '{reason}ご自分の家は変更されていません。',

  updateNewer: '新しいバージョンの準備ができました',
  updateStale: 'このタブは古いバージョンです',
  updateReload: '再読み込み',
  updateActionName: '再読み込みして新しいバージョンを開く',
  updateNotSaved: '最新の変更がまだ保存されていないため、ページを再読み込みしませんでした。保存状態を確認してから、もう一度お試しください。',
  updateNewerSaved:
    '別のタブがあなたの家の新しいバージョンを保存したため、ページを再読み込みしませんでした。「それでもここに保存」を選ぶか、先にそのタブを再読み込みしてください。',
  updateStuck: '新しいバージョンが起動しなかったため、何も変更していません。しばらくしてからもう一度「再読み込み」をお試しください。',
  updateNotNow: '作業を終えてから、再読み込みして更新してください。',

  arMakerNotLoaded: 'AR モデルの作成機能を読み込めませんでした。接続を確認して、もう一度お試しください。',
  arModelFailed: 'この家の AR モデルを作成できませんでした。',

  photoFailed: '写真を保存できませんでした — 画像のエンコードに失敗しました。',
  albumFullTitle: 'アルバムには家ごとに {cap} 枚の写真が残ります',
  albumFullBody: (p): string =>
    Number(p.count) === 1 ? 'この写真を残すと、いちばん古い写真が削除されます。' : `この写真を残すと、古い順に ${p.count} 枚の写真が削除されます。`,
  albumFullConfirm: '残して削除',
  albumFullKeepsFirst: '家の最初の写真は「ビフォー / アフター」のために必ず残ります。',

  setStorageFull: 'セットを保存できませんでした — ブラウザーのストレージがいっぱいです。',
  setSaved: '「{name}」を家具セットに保存しました。',

  roomCopied: '「{name}」をコピーしました。「部屋を貼り付け」でどの階にも置けます。',

  backupFailed: 'バックアップファイルを書き込めませんでした。バックアップ済みとしては記録されていません。',
  backupLeftOut: (p): string =>
    `保存したレイアウト ${p.count} 件を読み込めなかったため、バックアップに含まれていません。このブラウザーには残っています。`,
  backUp: 'バックアップ',
  backUpName: 'すべての家をファイルにバックアップ',

  fileStillOpening: 'まだファイルを開いている途中です。',
  fileUnreadable: 'そのファイルを読み込めませんでした。',

  engineFailed: '3D エンジンを読み込めませんでした。',
  noWebgl: 'お使いの環境は WebGL に対応していません。ハードウェアアクセラレーションを有効にするか、別のブラウザーをお使いください。',
  rendererFailed: 'WebGL レンダラーを初期化できませんでした。',

  overBudgetPurchase: 'この {price} の購入で予算 {budget} を超えます。それでも配置しますか？',
  overBudgetRun: 'これら {count} 個は合計 {price} で、予算 {budget} を超えます。それでも並べますか？',
  placeAnyway: 'それでも配置',
  layAnyway: 'それでも並べる',
  surpriseReplaceTitle: 'この階の家具をおまかせレイアウトに置き換えますか？',
  surpriseReplaceBody: '壁、階段、庭はそのまま残ります。「元に戻す」で家具が戻ります。',
  surpriseMe: 'おまかせ',
  overBudgetSurprise: 'この {price} のおまかせ配置で予算 {budget} を超えます。それでも配置しますか？',
  surpriseHouseChanged: '確認している間に家が変わったため、何も置き換えていません。もう一度「おまかせ」をお試しください。',

  newerSaveTitle: 'この家を最後に保存したのはバージョン {stamp} で、このバージョン（{current}）より新しいものです。',
  newerSaveBody: 'ここで保存すると、新しいバージョンだけが知っている情報が失われることがあります。',
  newerSaveBodyReload:
    'ここで保存すると、新しいバージョンだけが知っている情報が失われることがあります。新しいバージョンの準備ができています。ページを再読み込みすると開きます。',
  saveHereAnyway: 'それでもここに保存',
  notNow: '今はしない',
  newerLibraryNote: 'このバージョン（{current}）より新しいバージョン（{savedBy}）で保存されたため、そのバージョンだけが知っている情報が欠けている可能性があります。',
};
