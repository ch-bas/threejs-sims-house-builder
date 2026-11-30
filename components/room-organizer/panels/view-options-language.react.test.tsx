// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { setLanguage } from '../lib/i18n';
import { LANGUAGE_KEY } from '../lib/language';
import { ViewOptionsMenu } from './view-options';

// The language picker in View options (#1038).

/** A dictionary loads on demand: under a loaded runner that takes longer than waitFor's 1 s default. */
const DICTIONARY_WAIT = { timeout: 10_000 };

function setup() {
  const store = createEditorViewStore(makeViewSettings());
  render(
    <EditorViewProvider store={store}>
      <ViewOptionsMenu id="menu" anchorRef={createRef<HTMLElement>()} onClose={() => {}} />
    </EditorViewProvider>
  );
}

afterEach(async () => {
  cleanup();
  window.localStorage.clear();
  await act(() => setLanguage('en'));
});

describe('the language picker', () => {
  it('switches the menu live, names each language in its own, and remembers the choice', async () => {
    setup();
    const group = screen.getByRole('radiogroup', { name: 'Language' });
    expect(screen.getByRole('radio', { name: 'English' }).getAttribute('aria-checked')).toBe('true');
    const german = screen.getByRole('radio', { name: 'Deutsch' });
    expect(group.contains(german)).toBe(true);
    expect(german.getAttribute('lang')).toBe('de');

    fireEvent.click(german);
    await waitFor(() => expect(screen.getByRole('switch', { name: /An Wänden einrasten/ })).toBeTruthy(), DICTIONARY_WAIT);
    expect(screen.getByRole('radiogroup', { name: 'Sprache' })).toBeTruthy();
    expect(german.getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('de');
    expect(document.documentElement.lang).toBe('de');

    fireEvent.click(screen.getByRole('radio', { name: 'Türkçe' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: /Duvarlara hizala/ })).toBeTruthy(), DICTIONARY_WAIT);
    expect(screen.getByRole('radiogroup', { name: 'Uzunluk birimleri' })).toBeTruthy();
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('tr');
    // Loads two dictionaries on demand and re-renders the panel twice.
  }, 30_000);

  it('offers French in French, one radio per language (#1048)', async () => {
    setup();
    expect(screen.getAllByRole('radio', { name: /English|Deutsch|Türkçe|Français/ })).toHaveLength(4);
    const french = screen.getByRole('radio', { name: 'Français' });
    expect(french.textContent).toBe('FR');
    expect(french.getAttribute('lang')).toBe('fr');
    fireEvent.click(french);
    await waitFor(() => expect(screen.getByRole('switch', { name: /Aimanter aux murs/ })).toBeTruthy(), DICTIONARY_WAIT);
    expect(screen.getByRole('radiogroup', { name: 'Langue' })).toBeTruthy();
    expect(french.getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
  }, 30_000);
});
