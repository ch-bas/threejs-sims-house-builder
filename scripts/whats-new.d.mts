export const MAX_ITEMS: number;

export const MAX_LINE: number;

export function shortLine(bullet: string): string;

export function pickIndices(bullets: readonly string[]): number[];

export function pickBullets(bullets: readonly string[]): string[];

export function bulletHints(bullet: string): string[];

export function whatsNewFor(changelog: string, version: string): { version: string; items: string[]; hints?: string[][] } | null;

export function whatsNewFromFile(readText: () => string, version: string): { version: string; items: string[]; hints?: string[][] } | null;

export function translatedWhatsNewFor(changelog: string, translated: string, version: string): { version: string; items: string[] } | null;

export function changelogLanguage(fileName: string): string | null;

export function translatedWhatsNew(
  readChangelog: () => string,
  listFiles: () => readonly string[],
  readFile: (name: string) => string,
  version: string
): Record<string, { version: string; items: string[] }>;
