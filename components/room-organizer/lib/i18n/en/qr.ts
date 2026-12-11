/** QR codes for share links and the AR hand-off (#1177). */
export const qr = {
  // panels/share-qr-entry.tsx
  button: 'QR code',
  buttonHint: 'Show a QR code of this house’s link, to open it on a phone',
  arButton: 'AR on your phone',
  arButtonHint: 'This computer can’t show AR: scan a code to open the house on your phone, ready for AR',
  // panels/share-qr-dialog.tsx
  shareTitle: 'Share with a QR code',
  arTitle: 'View in AR on your phone',
  shareHint: 'Scan the code with a phone camera to open this house.',
  arHint: 'Scan the code with your phone’s camera. The house opens there with View in AR ready to start.',
  preparing: 'Making the code…',
  codeLabel: 'QR code of the link to this house',
  linkLabel: 'Link to this house',
  copyLink: 'Copy link',
  linkCopied: 'Link copied',
  planLeftOut: 'The floor-plan image isn’t in the link.',
  tooLong: 'This house’s link is {length} characters long, too long for a QR code (at most {max}). Share the link or the house file instead.',
  tooLargeForLink: 'This house is too large for a link, so it can’t be a QR code either. Share the house file instead.',
  failed: 'The code couldn’t be made.',
  notLoaded: 'Couldn’t load the QR code maker. Check your connection and try again.',
  // panels/tour-ar-button.tsx: a phone that opened an AR code but can do no AR
  noArHere: 'This browser can’t start AR. Open the link on an iPhone, an iPad or an Android phone with AR.',
};
