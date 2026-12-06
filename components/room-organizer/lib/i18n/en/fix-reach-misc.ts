/**
 * Phone and language fixes (#1154): the camera rail's captions, short
 * enough for a 44 px button in every language, and the browser tab's title.
 */
export const fixReachMisc = {
  /** Rail captions (touch-mode-toggle): the buttons' names stay in panelsBView. */
  orbitShort: 'Orbit',
  panShort: 'Pan',
  fitShort: 'Fit',
  /** The tab title in another language; English keeps app/layout.tsx's own title. */
  documentTitle: 'Three.js House Builder',
};
