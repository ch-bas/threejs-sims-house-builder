// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from './i18n';
import { chooseLanguage, resetLanguageChoiceForTests } from './language';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(async () => {
  resetLanguageChoiceForTests();
  await setLanguage('en');
  document.head.innerHTML = '';
});

describe('the tab title (#1159)', () => {
  it('stays in the shown language when the page writes its own title back', async () => {
    document.head.innerHTML = '<title>Three.js Sims-like House Builder</title>';
    expect(await chooseLanguage('de', memoryStorage())).toBe(true);
    expect(document.title).toBe('Three.js Hausplaner');
    // React commits the head's <title> after the boot set it (Next's metadata, on hydration).
    const text = document.querySelector('title')?.firstChild as Text;
    text.data = 'Three.js Sims-like House Builder';
    await flush();
    expect(document.title).toBe('Three.js Hausplaner');
    expect(await chooseLanguage('en', memoryStorage())).toBe(true);
    expect(document.title).toBe('Three.js Sims-like House Builder');
    (document.querySelector('title')?.firstChild as Text).data = 'Three.js Sims-like House Builder';
    await flush();
    expect(document.title).toBe('Three.js Sims-like House Builder');
  });
});
