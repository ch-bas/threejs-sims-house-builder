import { describe, expect, it, vi } from 'vitest';
import { getLanguage } from './i18n';
import { LANGUAGE_KEY, chooseLanguage } from './language';

// A dictionary that can't load (offline before its chunk was cached, #1038).
vi.mock('./i18n', async (original) => ({ ...(await original<typeof import('./i18n')>()), setLanguage: vi.fn(async () => false) }));

describe('a failed dictionary load', () => {
  it('keeps the shown language and remembers nothing', async () => {
    const data = new Map<string, string>();
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) } as Storage;
    expect(await chooseLanguage('de', storage)).toBe(false);
    expect(getLanguage()).toBe('en');
    expect(data.has(LANGUAGE_KEY)).toBe(false);
  });
});
