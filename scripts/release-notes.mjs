#!/usr/bin/env node
// The GitHub release's body: the version's section of CHANGELOG.md, so a
// release page lists every change however the work was grouped into pull
// requests. GitHub's generated list of merged PRs is appended under it by the
// release step. Usage: node scripts/release-notes.mjs <version> [CHANGELOG.md]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The body of `## [version]` in a Keep a Changelog file, up to the next `## `
 * heading, without the What's new "show me" comments; null when the version
 * has no section or the section is empty.
 */
export function releaseNotesFor(changelog, version) {
  const lines = changelog.replace(/\r\n?/g, '\n').split('\n');
  const heading = new RegExp(`^## \\[?${escapeRegExp(version)}\\]?(\\s|$)`);
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));
  const body = (end === -1 ? rest : rest.slice(0, end))
    .map((line) => line.replace(/\s*<!--\s*show-me:[^>]*-->/g, '').trimEnd())
    .join('\n')
    .trim();
  return body === '' ? null : `${body}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [version, file = 'CHANGELOG.md'] = process.argv.slice(2);
  if (!version) {
    console.error('Usage: node scripts/release-notes.mjs <version> [CHANGELOG.md]');
    process.exit(2);
  }
  const notes = releaseNotesFor(readFileSync(file, 'utf8'), version);
  if (notes === null) {
    console.error(`${file} has no section for ${version}: add one before releasing.`);
    process.exit(1);
  }
  process.stdout.write(notes);
}
