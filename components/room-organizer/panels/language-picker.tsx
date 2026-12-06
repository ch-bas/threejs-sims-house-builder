'use client';

import { useCallback, useId } from 'react';
import { onRovingKeyDown } from '../hooks/roving-keys';
import { useRefusal } from '../hooks/use-refusal';
import { useLanguage, useT } from '../hooks/use-t';
import { LANG_NAMES, LANGS, htmlLang, type Lang } from '../lib/i18n';
import { chooseLanguage } from '../lib/language';
import { InlineIcon } from '../plotcraft/icon';
import { smallText } from '../plotcraft/type-floor';

/** "EN", "DE", "TR", "FR", "中文", "JA", "ID", "ES", "PT", "HI": the radios' short names; each says its full name in its own language. */
const LANG_SHORT: Readonly<Record<Lang, string>> = { en: 'EN', de: 'DE', tr: 'TR', fr: 'FR', zh: '中文', ja: 'JA', id: 'ID', es: 'ES', pt: 'PT', hi: 'HI' };

/** Radios per row: all in one up to six, else two even rows (the menu is 248 px wide). */
const RADIO_COLUMNS = LANGS.length <= 6 ? LANGS.length : Math.ceil(LANGS.length / 2);

/**
 * Show and remember a language (#1038): stored on this browser, never in the
 * house; a share-link tour shows it at once and remembers it after
 * (lib/language). A dictionary that can't load (offline) leaves the language
 * as it was and says so.
 */
function useChooseLanguage(): { shown: Lang; choose(lang: Lang): void } {
  const t = useT();
  const shown = useLanguage();
  const refuse = useRefusal();
  const choose = useCallback(
    (lang: Lang) => {
      if (lang === shown) return;
      void chooseLanguage(lang).then((ok) => {
        if (!ok) refuse(t('settings.languageUnavailable', { name: LANG_NAMES[lang] }));
      });
    },
    [shown, refuse, t]
  );
  return { shown, choose };
}

/**
 * Small radios in a row of their own (two past six), each named in its own language:
 * one tab stop, the arrows move and choose (hooks/roving-keys).
 */
export function LanguageRadios(): JSX.Element {
  const t = useT();
  const { shown, choose } = useChooseLanguage();
  return (
    <div
      role="radiogroup"
      aria-label={t('settings.language')}
      className="pc-glass--inset pc-language-radios"
      style={{ display: 'grid', gridTemplateColumns: `repeat(${RADIO_COLUMNS}, 1fr)`, gap: 3 }}
    >
      {LANGS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          lang={htmlLang(option)}
          aria-checked={option === shown}
          aria-label={LANG_NAMES[option]}
          title={t('settings.languageTitle', { name: LANG_NAMES[option] })}
          tabIndex={option === shown ? 0 : -1}
          onClick={() => choose(option)}
          onKeyDown={(event) => onRovingKeyDown(event, (index) => {
            const next = LANGS[index];
            if (next) choose(next);
          })}
          className={`pc-tile${option === shown ? ' pc-tile--active' : ''}`}
          style={{ padding: '6px 2px', borderRadius: 8, cursor: 'pointer', fontSize: 11, minWidth: 0 }}
        >
          {LANG_SHORT[option]}
        </button>
      ))}
    </div>
  );
}

/**
 * A labelled select with every language in its own name (the start chooser
 * and the house menu): plain to find, one control on a phone.
 */
export function LanguageSelect({ compact = false }: { compact?: boolean }): JSX.Element {
  const t = useT();
  const id = useId();
  const { shown, choose } = useChooseLanguage();
  return (
    <div className="pc-language-select" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <label htmlFor={id} className="pc-hud-header" style={{ fontSize: compact ? smallText(9) : 10, opacity: 0.85, whiteSpace: 'nowrap' }}>
        <InlineIcon name="globe" />
        {t('settings.language')}
      </label>
      <select
        id={id}
        value={shown}
        onChange={(event) => {
          const next = LANGS.find((lang) => lang === event.target.value);
          if (next) choose(next);
        }}
        className="pc-tile"
        style={{
          flex: 1,
          minWidth: 0,
          padding: '6px 8px',
          borderRadius: 10,
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 700,
          fontSize: 13,
          color: 'var(--pc-paper)',
          cursor: 'pointer',
        }}
      >
        {LANGS.map((option) => (
          <option key={option} value={option} lang={htmlLang(option)} style={{ color: '#111', background: '#fff' }}>
            {LANG_NAMES[option]}
          </option>
        ))}
      </select>
    </div>
  );
}
