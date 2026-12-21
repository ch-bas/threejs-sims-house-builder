# Contributing

Thanks for your interest in contributing to the Three.js House Builder! Here's how to get started.

## Getting Started

You need Node.js 22.22.2 or newer on Node 22, 24.15 or newer on Node 24, or Node 26 and later (`.nvmrc` pins 22; on Node 20 the jsdom tests crash).

```bash
git clone https://github.com/ch-bas/threejs-sims-house-builder.git
cd threejs-sims-house-builder
npm install
npm run dev
```

Open `http://localhost:3000` to see the app (Next moves to `http://localhost:3001` when 3000 is taken).

## Development

CI runs these steps on every pull request, in this order, as the `test` check that branch protection on `main` requires:

1. **Install:** `npm ci`
2. **Advisories:** `npm audit --omit=dev --audit-level=high` (a high or critical advisory in a production dependency fails CI)
3. **Type-check:** `npm run typecheck`
4. **Lint:** `npm run lint -- --max-warnings=0` (a warning fails CI)
5. **Test:** `npm run test` (the Vitest unit suite)
6. **Build:** `GITHUB_PAGES=true npm run build` (the static export with the Pages basePath, as deployed)
7. **Content-Security-Policy:** `node scripts/add-csp.mjs` (the build's postbuild step already runs it; it fails on an inline `on*=` handler)

Steps 1 to 5 catch most problems. Run the build as well when you touch `app/`, `scripts/`, `next.config.mjs` or anything that ends up in an inline script: the CSP step fails only there, so an inline handler passes every other check.

`npm run build` makes the static export in `out/`; serve it with `npm start` (`next start` doesn't work on a static export).

The build also writes `out/sw.js`, the offline service worker (`scripts/build-sw.mjs`). If a deployed worker ever misbehaves, set the repository variable `SERVICE_WORKER` to `off` (or `false`, or `0`) (Settings → Secrets and variables → Actions → Variables) and re-run the workflow on `main`: CI passes it to the build as `NEXT_PUBLIC_SERVICE_WORKER`, and that build ships a worker that deletes the app's offline caches, unregisters itself and reloads its pages, even where the page itself can no longer start. Delete the variable to turn offline support back on. Locally: `NEXT_PUBLIC_SERVICE_WORKER=off npm run build`.

The build needs no network access: the fonts are committed under `app/fonts/`, so it works offline once `npm ci` has run.

Before you change a module, read its line in [docs/architecture.md](docs/architecture.md) and the relevant [design notes](docs/design-notes.md). A new module gets a line in `docs/architecture.md` in the same pull request (a unit test checks), and a change that sets a new rule gets a design note. The [wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) covers the [architecture](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Architecture), [rendering](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Rendering), [data safety](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Data-safety) and [testing](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Development-and-testing).

## How to Contribute

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-change`
3. Make your changes
4. Run the checks above: `npm run typecheck`, `npm run lint -- --max-warnings=0` and `npm run test`, and `npm run build` when you touch `app/`, `scripts/`, `next.config.mjs` or inline scripts
5. Commit with a clear message describing what and why
6. Push to your fork and open a Pull Request

## What to Work On

- Check [open issues](https://github.com/ch-bas/threejs-sims-house-builder/issues) for bugs and feature requests
- Issues labeled `good first issue` are a great starting point
- To add a furniture item, follow this checklist. Paths starting with `lib/` or `three/` are relative to [components/room-organizer](components/room-organizer/).
  1. Add the entry to `FURNITURE_CATALOG` in `lib/constants.ts`. Add its mesh builder in `three/builders/` and register it in `three/furniture-builders.ts`.
  2. Add the item to every `lib/i18n/<lang>/catalogue.ts`, keyed by its `type`. The English name must match the catalogue entry exactly. If you use English as a temporary translation elsewhere, mention the affected languages in your PR.
  3. Update the expected entry count in `lib/i18n/names.test.ts`, which also checks names and keys.
  4. Update the furniture total in [README.md](README.md) and the Catalog count in [docs/architecture.md](docs/architecture.md). If you added a category, update both category counts too. `lib/docs-drift.test.ts` checks both totals.
  5. Run `npm run test` from the repository root.

### Labels

`.github/workflows/triage.yml` looks after three labels. An issue that gets `good first issue` receives one comment that says how to take it. An issue carries `in progress` while it is open and assigned to someone: say in a comment that you are taking an issue, and the maintainer assigns it to you. An issue or pull request with `awaiting response` waits for its author: the label comes off when the author comments, and after 14 days without any activity a daily run adds `stale` and a warning, then closes it 7 days later; any activity in those 7 days takes both labels off. These jobs run on issue and comment events with a token that may write, so they never check out code, and they read the event in their scripts through `context.payload`, never through an expression in the script text.

## Guidelines

- Keep PRs focused on a single change
- Follow the existing code style (TypeScript strict, no `any`)
- Pure functions go in `lib/`, Three.js code in `three/`, React hooks in `hooks/`, UI in `panels/`
- Don't add runtime dependencies without discussion — the app is intentionally lightweight
- Test your changes in both 3D and 2D views, and check undo/redo still works

## Reporting Bugs

Use the [Bug Report](https://github.com/ch-bas/threejs-sims-house-builder/issues/new?template=bug_report.md) issue template. Include browser, OS, and steps to reproduce.

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code.
