import { describe, expect, it } from 'vitest';
import { readTranslatedWhatsNew, translatedFor } from './whats-new-translated';

describe('the translated What’s new lines (#1047)', () => {
  const english = { version: '1.39.0', items: ['A What’s new card'] };

  it('reads the stamped object by language and drops what isn’t a card', () => {
    const raw = JSON.stringify({ de: { version: '1.39.0', items: ['Eine Karte', 7] }, tr: { version: 3 }, fr: { version: '1.39.0', items: [] } });
    expect(readTranslatedWhatsNew(raw)).toEqual({ de: { version: '1.39.0', items: ['Eine Karte'] } });
    expect(readTranslatedWhatsNew(undefined)).toEqual({});
    expect(readTranslatedWhatsNew('not json')).toEqual({});
    expect(readTranslatedWhatsNew('[1]')).toEqual({});
  });

  it('shows a translation only of the English lines’ version', () => {
    const cards = readTranslatedWhatsNew(JSON.stringify({ de: { version: '1.39.0', items: ['Eine Karte'] }, tr: { version: '1.38.0', items: ['Eski'] } }));
    expect(translatedFor(cards, 'de', english)?.items).toEqual(['Eine Karte']);
    expect(translatedFor(cards, 'tr', english)).toBeNull();
    expect(translatedFor(cards, 'ja', english)).toBeNull();
    expect(translatedFor(cards, 'constructor', english)).toBeNull();
    expect(translatedFor(cards, 'de', null)).toBeNull();
  });

  it('keeps the English lines’ "Show me" hints (#931): the lines are the same picks', () => {
    const cards = readTranslatedWhatsNew(JSON.stringify({ de: { version: '1.39.0', items: ['Eine Karte'] } }));
    expect(translatedFor(cards, 'de', { ...english, hints: [['#931']] })).toEqual({ version: '1.39.0', items: ['Eine Karte'], hints: [['#931']] });
    expect(translatedFor(cards, 'de', { version: '1.39.0', items: ['a', 'b'], hints: [['#1'], []] })).toEqual({ version: '1.39.0', items: ['Eine Karte'] });
  });
});
