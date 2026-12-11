import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: 'QR コード',
  buttonHint: 'この家のリンクを QR コードで表示し、スマートフォンで開きます',
  arButton: 'スマートフォンで AR',
  arButtonHint: 'このコンピューターでは AR を表示できません。コードを読み取ると、スマートフォンで家が AR の準備ができた状態で開きます',
  shareTitle: 'QR コードで共有',
  arTitle: 'スマートフォンの AR で見る',
  shareHint: 'スマートフォンのカメラでコードを読み取ると、この家が開きます。',
  arHint: 'スマートフォンのカメラでコードを読み取ってください。家が開き、「AR で見る」をすぐに始められます。',
  preparing: 'コードを作成しています…',
  codeLabel: 'この家へのリンクの QR コード',
  linkLabel: 'この家へのリンク',
  copyLink: 'リンクをコピー',
  linkCopied: 'リンクをコピーしました',
  planLeftOut: '間取り図の画像はリンクに含まれていません。',
  tooLong: 'この家のリンクは {length} 文字あり、QR コードには長すぎます（最大 {max} 文字）。代わりにリンクか家のファイルを共有してください。',
  tooLargeForLink: 'この家はリンクにするには大きすぎるため、QR コードにもできません。代わりに家のファイルを共有してください。',
  failed: 'コードを作成できませんでした。',
  notLoaded: 'QR コード作成ツールを読み込めませんでした。接続を確認して、もう一度お試しください。',
  noArHere: 'このブラウザーでは AR を開始できません。iPhone、iPad、または AR 対応の Android スマートフォンでリンクを開いてください。',
};
