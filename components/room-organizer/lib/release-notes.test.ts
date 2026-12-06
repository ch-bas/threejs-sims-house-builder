import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseNotesFor } from '../../../scripts/release-notes.mjs';

const CHANGELOG = `# Changelog

## [Unreleased]

## [1.2.0] - 2026-01-02

**Lead** paragraph.

### Added
- A thing ([#1](https://example.test/1)) <!-- show-me: catalogue -->

### Fixed
- Another thing

## [1.1.0] - 2026-01-01

### Added
- Old
`;

describe('release notes from the changelog', () => {
  it('takes the version section whole, without show-me comments', () => {
    expect(releaseNotesFor(CHANGELOG, '1.2.0')).toBe('**Lead** paragraph.\n\n### Added\n- A thing ([#1](https://example.test/1))\n\n### Fixed\n- Another thing\n');
  });

  it('reads the last section to the end of the file', () => {
    expect(releaseNotesFor(CHANGELOG, '1.1.0')).toBe('### Added\n- Old\n');
  });

  it('refuses a missing or empty section, and never matches a longer version', () => {
    expect(releaseNotesFor(CHANGELOG, '1.3.0')).toBeNull();
    expect(releaseNotesFor(CHANGELOG, 'Unreleased')).toBeNull();
    expect(releaseNotesFor(CHANGELOG, '1.2')).toBeNull();
  });

  it('has a section for the version in package.json', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(releaseNotesFor(readFileSync('CHANGELOG.md', 'utf8'), version)).not.toBeNull();
  });
});
