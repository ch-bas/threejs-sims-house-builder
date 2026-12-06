/**
 * The popup the print and blueprint routes write into (#230, #589). It must
 * open synchronously inside the click, because browsers allow
 * `window.open()` only during the user gesture; the code that fills it may
 * load afterwards.
 */

import { notify } from '../editor-notices';
import { t } from '../i18n';

/**
 * Which sheet a print popup is for: each has its own whole-sentence messages
 * (#1040, #1047). The estimate, the shopping list and the cut-outs: #1105,
 * #1127, #1126.
 */
export type PrintSheetKind = 'plan' | 'blueprint' | 'estimate' | 'shopping' | 'cutouts';

/** The sheet's name in console messages, which stay English. */
const CONSOLE_NAME: Readonly<Record<PrintSheetKind, string>> = {
  plan: 'the plan',
  blueprint: 'the blueprint',
  estimate: 'the estimate',
  shopping: 'the shopping list',
  cutouts: 'the cut-outs',
};

/** Pop-ups are blocked: the notice for `kind`, in the current language. */
function blockedMessage(kind: PrintSheetKind): string {
  switch (kind) {
    case 'plan':
      return t('plan.popupBlockedPlan');
    case 'blueprint':
      return t('plan.popupBlockedBlueprint');
    case 'estimate':
      return t('takeoff.popupBlockedEstimate');
    case 'shopping':
      return t('takeoff.popupBlockedShopping');
    case 'cutouts':
      return t('takeoff.popupBlockedCutouts');
  }
}

/** The fill threw. */
function printFailedMessage(kind: PrintSheetKind): string {
  switch (kind) {
    case 'plan':
      return t('plan.printFailedPlan');
    case 'blueprint':
      return t('plan.printFailedBlueprint');
    case 'estimate':
      return t('takeoff.printFailedEstimate');
    case 'shopping':
      return t('takeoff.printFailedShopping');
    case 'cutouts':
      return t('takeoff.printFailedCutouts');
  }
}

/** The code that fills it didn't load. */
function loadFailedMessage(kind: PrintSheetKind): string {
  switch (kind) {
    case 'plan':
      return t('plan.printLoadFailedPlan');
    case 'blueprint':
      return t('plan.printLoadFailedBlueprint');
    case 'estimate':
      return t('takeoff.loadFailedEstimate');
    case 'shopping':
      return t('takeoff.loadFailedShopping');
    case 'cutouts':
      return t('takeoff.loadFailedCutouts');
  }
}

/**
 * Open an empty popup for a print sheet, or say pop-ups are blocked and
 * return null. `kind` is the sheet: the plan or the blueprint.
 */
export function openPrintPopup(kind: PrintSheetKind): Window | null {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    notify(blockedMessage(kind), 'error');
    return null;
  }
  // The popup only needs the opener's handle on it, not the reverse (#455).
  printWindow.opener = null;
  return printWindow;
}

/**
 * Close a popup whose content could not be produced, so no blank tab is
 * left behind (#619), and say why.
 */
export function abandonPrintPopup(printWindow: Window, message: string): void {
  printWindow.close();
  notify(message, 'error');
}

/**
 * Print a popup the opener has just written, once its document has loaded
 * (images included), after a short beat for layout. The opener drives it
 * rather than an inline `<body onload>`: an about:blank popup inherits the
 * opener's Content-Security-Policy, which blocks inline handlers (#445).
 * Called after `document.close()`, because `document.open()` erases the
 * window's event listeners.
 */
export function printWhenLoaded(printWindow: Window): void {
  const print = (): void => {
    printWindow.setTimeout(() => printWindow.print(), 200);
  };
  if (printWindow.document.readyState === 'complete') print();
  else printWindow.addEventListener('load', print, { once: true });
}

/** What fills a print popup, once its code has loaded. */
export type PrintPopupFill = (printWindow: Window) => void | Promise<void>;

/**
 * Open the popup inside the click, then load the code that fills it (#589):
 * the exporters aren't part of the editor's first load. A load that fails
 * (a dropped connection, a redeploy) and a fill that throws each close the
 * popup and say which went wrong.
 */
export function printInPopup(kind: PrintSheetKind, load: () => Promise<PrintPopupFill>): void {
  const printWindow = openPrintPopup(kind);
  const what = CONSOLE_NAME[kind];
  if (!printWindow) return;
  void load().then(
    async (fill) => {
      try {
        await fill(printWindow);
      } catch (error) {
        console.error(`Printing ${what} failed`, error);
        abandonPrintPopup(printWindow, printFailedMessage(kind));
      }
    },
    (error: unknown) => {
      console.error(`Loading the code to print ${what} failed`, error);
      abandonPrintPopup(printWindow, loadFailedMessage(kind));
    }
  );
}
