import { readdirSync, readFileSync } from 'node:fs';
import { countOrigin, siteOrigin } from './scripts/add-csp.mjs';
import { translatedWhatsNew, whatsNewFromFile } from './scripts/whats-new.mjs';

const isGitHubPages = process.env.GITHUB_PAGES === 'true';
// The app's version, stamped into the bundle: what's new is told against
// the last version this browser opened (#931), and a save records the
// version that wrote it, so an older build won't save over it (#933).
const { version, homepage } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
// The "What's new" card's lines, from the changelog at build time (#931):
// read only by the lazily loaded card, so they ride in its chunk.
const readChangelog = () => readFileSync(new URL('./CHANGELOG.md', import.meta.url), 'utf8');
const whatsNew = JSON.stringify(whatsNewFromFile(readChangelog, version));
// The same lines in other languages (#1047), from docs/changelog/<lang>.md:
// a second string, read only by a chunk the card loads in another language.
const changelogs = new URL('./docs/changelog/', import.meta.url);
const whatsNewTranslated = JSON.stringify(
  translatedWhatsNew(readChangelog, () => readdirSync(changelogs), (name) => readFileSync(new URL(name, changelogs), 'utf8'), version)
);

// The anonymous visit count (#1037) counts only on the host this build is
// for: the one the CSP names (scripts/add-csp.mjs), so never on localhost.
// Empty without a site code (NEXT_PUBLIC_GOATCOUNTER), which also means no
// counter at all.
const countHost = countOrigin(process.env) ? new URL(siteOrigin(process.env, homepage) ?? homepage).hostname : '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  images: { unoptimized: true },
  // Every viewport corner holds a HUD panel, so the dev-tools badge always
  // lands on a control (bottom-left: the mode buttons on mobile, #300).
  devIndicators: false,
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
    NEXT_PUBLIC_WHATS_NEW: whatsNew,
    NEXT_PUBLIC_WHATS_NEW_TRANSLATED: whatsNewTranslated,
    NEXT_PUBLIC_GOATCOUNTER_HOST: countHost,
    // Runtime-check hooks (#1029, #1030): always a literal, so a normal build drops them.
    NEXT_PUBLIC_CAREER_FIXTURES: process.env.NEXT_PUBLIC_CAREER_FIXTURES === '1' ? '1' : '',
  },
  // `npm run lint` is the lint gate (CI runs it with --max-warnings=0
  // before the build); Next's own pass during `next build` only ran it a
  // second time (#447).
  eslint: { ignoreDuringBuilds: true },
  // Reproducible builds (#594): Next's default buildId is random, so two
  // builds of the same commit differed in the HTML, the RSC payload, the
  // _next/<buildId>/ folder and therefore every CSP hash. CI names the build
  // after the commit; a local build is always 'dev'. Module and chunk ids
  // are already webpack's content-derived 'deterministic' ids in production,
  // but Next's entry modules hash their absolute path, so only builds from
  // the same checkout directory (the CI runner's) match byte for byte.
  generateBuildId: () => process.env.GITHUB_SHA || 'dev',
  ...(isGitHubPages && {
    basePath: '/threejs-sims-house-builder',
    assetPrefix: '/threejs-sims-house-builder/',
  }),
};

export default nextConfig;