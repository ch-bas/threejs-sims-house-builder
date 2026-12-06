/** Words shared across the interface (#1038). */
export const common = {
  language: 'Language',
  close: 'Close',
  cancel: 'Cancel',
  ok: 'OK',
  /** A label before its value or text: "Items:" (full-width "：" in Chinese). */
  labelled: '{label}:',
  /** A label and its value in one string (an aria-label, a title): "Build Tools: Seating". */
  labelledValue: '{label}: {value}',
  /** The tab title in another language; English keeps app/layout.tsx's own title (#1154). */
  documentTitle: 'Three.js House Builder',
} as const;
