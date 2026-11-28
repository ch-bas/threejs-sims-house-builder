/** Labels drawn on the 2D plan and over the 3D scene (#1040). */
export const plan = {
  // canvas-2d/render.ts
  nameThisRoom: 'Name this room',
  /** unit: the price-per-area unit, e.g. "$/m²". */
  densityLegend: '{unit} density',
  // canvas-2d/stairs-symbol.ts
  openBelow: 'open below',
  // lib/plan-export/print-scale.ts: the print scale, in the options and the title block
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Not to scale — exceeds {paper} at 1:{denominator}, shrunk to fit',
  orientationPortrait: 'portrait',
  orientationLandscape: 'landscape',
  // lib/plan-export/print-popup.ts (sheet: the plan or the blueprint)
  popupBlockedPlan: 'Pop-ups are blocked — allow pop-ups for this site to print the plan.',
  popupBlockedBlueprint: 'Pop-ups are blocked — allow pop-ups for this site to print the blueprint.',
  printFailedPlan: 'Couldn’t print the plan. Close some tabs and try again.',
  printFailedBlueprint: 'Couldn’t print the blueprint. Close some tabs and try again.',
  printLoadFailedPlan: 'Couldn’t load what printing the plan needs. Check your connection and try again.',
  printLoadFailedBlueprint: 'Couldn’t load what printing the blueprint needs. Check your connection and try again.',
} as const;
