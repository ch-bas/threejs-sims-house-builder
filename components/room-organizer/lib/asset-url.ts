/**
 * A static asset's URL with no doubled slashes in its path (#1201). On
 * GitHub Pages the export's assetPrefix ends with a slash, and Next joins
 * it to `/_next/static/media/…` for a static image import, giving
 * `/threejs-sims-house-builder//_next/…`: the browser fetches it, but the
 * service worker's precache names `/threejs-sims-house-builder/_next/…`,
 * so offline the image is missing. A scheme's `//` is kept.
 */
export function withSingleSlashes(url: string): string {
  const scheme = /^[a-z][a-z0-9+.-]*:\/\//i.exec(url)?.[0] ?? '';
  return scheme + url.slice(scheme.length).replace(/\/{2,}/g, '/');
}
