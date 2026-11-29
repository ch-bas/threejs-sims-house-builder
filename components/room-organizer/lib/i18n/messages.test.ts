import { afterEach, describe, expect, it } from 'vitest';
import { makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { ACHIEVEMENTS } from '../achievements';
import { describeGroupTurn, describeHistoryStep, describePlacement } from '../announce';
import { CHALLENGES, goalLabel, zoneHint } from '../challenges';
import { lockedMessage, removedMessage } from '../editor-notices';
import { FIRST_STEPS, firstStepTips } from '../first-steps';
import { describeLayoutChange } from '../history-label';
import { listAnd, listOr, listPlain } from '../message-lists';
import { NEED_LACK_LABELS } from '../npc-needs';
import { moreStarsHint, ROOM_TYPE_LABELS, roomScoreLine } from '../room-score';
import { NEED_BAR_LABELS, walkerActivity } from '../walker-card-text';
import { setLanguage } from './index';

// The editor, game and plan messages (#1040) in German and Turkish: read
// when shown, so a language switch changes them without a reload.

describe('editor, game and plan messages in German and Turkish (#1040)', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  const sofa = makeItem({ id: 'sofa', name: 'Sofa', type: 'sofa', position: { x: 0, z: 0 } });
  const house = makeLayout({ floors: [{ id: 'ground', name: 'Ground', floorColor: '#fff', items: [sofa] }] });
  const moved = { ...house, floors: [{ ...house.floors[0]!, items: [{ ...sofa, position: { x: 1, z: 0 } }] }] };

  it('says undo steps, notices and status lines in German', async () => {
    await setLanguage('de');
    expect(describeLayoutChange(house, moved)).toBe('„Sofa“ verschieben');
    expect(removedMessage(['Sofa', 'Bett'], 'Erdgeschoss')).toBe('2 Objekte entfernt (Erdgeschoss)');
    expect(lockedMessage('Sofa', true)).toBe('„Sofa“ ist gesperrt. Tippe auf Entsperren, um es zu verschieben oder zu drehen.');
    expect(describeHistoryStep('undo', 'x')).toBe('Rückgängig gemacht: x.');
    expect(describeGroupTurn(3, 90, 1)).toBe('3 Objekte um 90° gedreht; 1 gesperrtes blieb stehen.');
    expect(describePlacement({ ...sofa, position: { x: 50, z: 0 } }, house)).toContain('im Garten');
  });

  it('says undo steps and notices in Turkish, with no suffix on a name', async () => {
    await setLanguage('tr');
    expect(describeLayoutChange(house, moved)).toBe('“Kanepe” eşyasını taşıma');
    expect(removedMessage(['Sofa'])).toBe('“Sofa” kaldırıldı');
    expect(lockedMessage(2, false)).toBe('Bu 2 eşya kilitli. Taşımak ya da döndürmek için U’ya ya da Kilidi aç’a basın.');
  });

  it('names achievements, briefs, goals and first steps in the language shown', async () => {
    const first = ACHIEVEMENTS[0]!;
    const starter = CHALLENGES[0]!;
    expect(first.name).toBe('First Steps');
    await setLanguage('de');
    expect(first.name).toBe('Erste Schritte');
    expect(starter.name).toBe('Erstes Zuhause');
    expect(goalLabel({ kind: 'room', type: 'kitchen', count: 1, minStars: 3 })).toBe('Eine Küche mit 3★ oder mehr');
    expect(goalLabel({ kind: 'floors', count: 2 })).toBe('2 Etagen');
    expect(FIRST_STEPS[0]!.title).toBe('Zeichne einen Raum');
    expect(firstStepTips('door', false).map((tip) => tip.title)).toEqual(['Aus dem Katalog ziehen', 'Am Raster ausrichten']);
    await setLanguage('tr');
    expect(first.description).toBe('İlk mobilyanızı yerleştirdiniz.');
    expect(goalLabel({ kind: 'room', type: 'bedroom', count: 2, minStars: 3 })).toBe('3★ veya üzeri 2 yatak odası');
    expect(zoneHint()).toBe('Puanlamak için her odanın etrafına bir bölge çizin.');
  });

  it('keeps a brief house’s saved name English', async () => {
    await setLanguage('de');
    expect(CHALLENGES[0]!.savedName).toBe('Starter home');
  });

  it('labels rooms, scores and walkers in the language shown', async () => {
    await setLanguage('de');
    expect(ROOM_TYPE_LABELS.kitchen).toBe('Küche');
    expect(roomScoreLine({ type: 'kitchen', stars: 2 })).toBe('Küche · ★★☆☆☆');
    expect(moreStarsHint(['lamp'], 'metric')).toBe('Für mehr Sterne: eine Lampe für die Nacht');
    expect(NEED_BAR_LABELS.hunger).toBe('Essen');
    await setLanguage('tr');
    expect(walkerActivity({ asleep: true, using: null, seeking: null, seated: false })).toBe('Uyuyor');
    expect(NEED_LACK_LABELS.hygiene).toBe('yıkanacak yer yok');
  });

  it('joins lists as each language does, English without a serial comma', async () => {
    expect(listAnd(['Sofa', 'Lamp', 'Desk'])).toBe('Sofa, Lamp and Desk');
    expect(listOr(['a', 'b', 'c'])).toBe('a, b or c');
    expect(listPlain(['a', 'b'])).toBe('a, b');
    await setLanguage('de');
    expect(listAnd(['Sofa', 'Lampe', 'Tisch'])).toBe('Sofa, Lampe und Tisch');
    await setLanguage('tr');
    expect(listAnd(['Kanepe', 'Lamba'])).toBe('Kanepe ve Lamba');
  });
});
