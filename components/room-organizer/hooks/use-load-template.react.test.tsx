// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { SelectionProvider, type SelectionContextValue } from '../contexts/selection-context';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { answerConfirm, cancelPendingConfirms, currentConfirm } from '../lib/confirm-dialog';
import { setLanguage } from '../lib/i18n';
import { layoutStore } from './use-layout-store';
import { useLoadTemplate } from './use-load-template';
import type { RoomLayout } from '../lib/types';
import type { ReactNode } from 'react';

const notifyRefused = vi.hoisted(() => vi.fn());
vi.mock('../lib/editor-notices', async (original) => ({ ...(await original<object>()), notifyRefused }));

const opened = layoutStore.getState().layout;

/** A house with work in it, so loading over it asks first. */
function builtHouse(extra: Partial<RoomLayout> = {}): RoomLayout {
  return makeLayout({ floors: [makeFloor({ items: [makeItem({ id: 'a', price: 5000 })] })], ...extra });
}

function setup(house: RoomLayout) {
  layoutStore.setState({ layout: house });
  const applyLayout = vi.fn();
  const editor = { actions: { applyLayout }, history: { commitNow: vi.fn() }, playCue: vi.fn() } as unknown as RoomEditorContextValue;
  const selection = { selectOnly: vi.fn() } as unknown as SelectionContextValue;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RoomEditorProvider value={editor}>
      <SelectionProvider value={selection}>{children}</SelectionProvider>
    </RoomEditorProvider>
  );
  return { load: renderHook(() => useLoadTemplate(), { wrapper }).result.current, applyLayout };
}

/** Loads the bedroom, answers the question with "no", and returns its title. */
async function askedTitle(): Promise<string | undefined> {
  const { load, applyLayout } = setup(builtHouse());
  let title: string | undefined;
  await act(async () => {
    const loaded = load('bedroom');
    const question = currentConfirm();
    title = question?.title;
    if (question) answerConfirm(question.id, false);
    expect(await loaded).toBe(false);
  });
  expect(applyLayout).not.toHaveBeenCalled();
  return title;
}

/** Loads the bedroom under a hard budget it doesn't fit, and returns the refusal. */
async function refusedWith(): Promise<unknown> {
  const { load, applyLayout } = setup(builtHouse({ budget: { amount: 100, writeOff: 0 } }));
  await act(async () => {
    expect(await load('bedroom')).toBe(false);
  });
  expect(applyLayout).not.toHaveBeenCalled();
  return notifyRefused.mock.calls[0]?.[0];
}

describe('useLoadTemplate names the template in the current language (#1327)', () => {
  beforeEach(() => notifyRefused.mockClear());
  afterEach(async () => {
    cleanup();
    cancelPendingConfirms();
    layoutStore.setState({ layout: opened });
    await setLanguage('en');
  });

  it('keeps the English question and refusal', async () => {
    expect(await askedTitle()).toBe('Replace your current house with the Bedroom template?');
    expect(await refusedWith()).toMatch(/^Over budget: the Bedroom template costs /);
  });

  it('asks in German with the German name', async () => {
    await setLanguage('de');
    expect(await askedTitle()).toBe('Dein aktuelles Haus durch die Vorlage „Schlafzimmer“ ersetzen?');
  });

  it('refuses in German with the German name', async () => {
    await setLanguage('de');
    expect(await refusedWith()).toMatch(/^Budget überschritten: Vorlage „Schlafzimmer“ kostet /);
  });
});
