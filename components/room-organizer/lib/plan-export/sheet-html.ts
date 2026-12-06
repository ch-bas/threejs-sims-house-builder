/**
 * The printable document the estimate, the shopping list and the cut-outs
 * share (#1105, #1127, #1126): a plain page with the app's print styles,
 * written into a popup by the caller. Every text that reaches it goes
 * through `escapeHtml` at the call site.
 */

import { escapeHtml } from '../html-escape';
import { getLanguage, htmlLang as languageTag } from '../i18n';
import { PAGE_MARGIN_MM, type PaperSize, type PrintOrientation } from './print-scale';

export interface SheetDocument {
  title: string;
  /** Body HTML, already escaped. */
  body: string;
  paper?: PaperSize;
  orientation?: PrintOrientation;
  /** Extra CSS for this sheet. */
  css?: string;
}

/** The document's language outside English, as the plan print does (#1047). */
function langAttribute(): string {
  const lang = getLanguage();
  return lang === 'en' ? '' : ` lang="${languageTag(lang)}"`;
}

export function sheetDocument({ title, body, paper = 'A4', orientation = 'portrait', css = '' }: SheetDocument): string {
  return `<!doctype html>
<html${langAttribute()}>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root { color-scheme: light; }
      @page { size: ${paper} ${orientation}; margin: ${PAGE_MARGIN_MM}mm; }
      body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1a1a1a; font-size: 9pt; }
      h1 { font-size: 14pt; margin: 0 0 2mm; }
      h2 { font-size: 11pt; margin: 5mm 0 1.5mm; break-after: avoid; }
      p { margin: 0 0 2mm; }
      .note { color: #555; }
      table { border-collapse: collapse; width: 100%; table-layout: fixed; }
      th, td { border-bottom: 0.2mm solid #bbb; padding: 1mm 2mm; text-align: left; overflow-wrap: anywhere; vertical-align: top; }
      th { border-bottom: 0.3mm solid #444; color: #666; font-weight: 600; }
      thead { display: table-row-group; }
      tr { break-inside: avoid; }
      .n { text-align: right; font-variant-numeric: tabular-nums; }
      tr.total td { border-bottom: 0; border-top: 0.3mm solid #444; font-weight: 600; }
      @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      ${css}
    </style>
  </head>
  <body>
    ${body}
  </body>
</html>`;
}
