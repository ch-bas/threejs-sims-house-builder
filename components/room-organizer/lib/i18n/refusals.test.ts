import { afterEach, describe, expect, it } from 'vitest';
import { budgetBlockedReason } from '../budget';
import { describeCollision } from '../collision-reason';
import { dropRefusal } from '../file-drop';
import { GROUND_REFUSAL_MESSAGES } from '../grounds';
import { ENTRANCE_PROBLEM_LABELS } from '../street';
import { setLanguage } from './index';
import type { FurnitureItem } from '../types';

const sofa = { id: 'sofa-1', type: 'sofa', name: 'Sofa' } as FurnitureItem;

describe('refusals in German and Turkish (#1040)', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  it('keeps English as it was', () => {
    expect(describeCollision({ kind: 'item', id: 'sofa-1' }, [sofa])).toBe('It overlaps the Sofa.');
    expect(budgetBlockedReason(500, 120)).toBe('Over budget: $120 left');
    expect(dropRefusal([{ name: 'a.png', type: 'image/png' }], null, 'open')).toBe('“a.png” isn’t a house file. Open a .json house or backup.');
  });

  it('says them in German', async () => {
    await setLanguage('de');
    expect(describeCollision({ kind: 'item', id: 'sofa-1' }, [sofa])).toBe('Es überschneidet sich mit „Sofa“.');
    expect(describeCollision({ kind: 'stairwell' }, [])).toBe('Es steht über dem Treppenloch.');
    expect(budgetBlockedReason(500, 120)).toBe('Budget überschritten: noch $120 übrig');
    expect(GROUND_REFUSAL_MESSAGES['on-surface']).toBe('Das überschneidet sich mit einer anderen Gartenfläche.');
    expect(dropRefusal([{ name: 'a.json', type: 'application/json' }, { name: 'b.json', type: 'application/json' }], null)).toBe(
      'Leg immer nur eine Datei ab.'
    );
  });

  it('says them in Turkish', async () => {
    await setLanguage('tr');
    expect(describeCollision({ kind: 'item', id: 'sofa-1' }, [sofa])).toBe('“Sofa” eşyasıyla çakışıyor.');
    expect(ENTRANCE_PROBLEM_LABELS['too-low']).toBe('Sokak seviyesindeki kat giriş sahanlığı için çok alçak.');
    expect(budgetBlockedReason(500, 120)).toBe('Bütçe aşıldı: kalan $120');
  });
});
