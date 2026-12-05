// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FirstRunCards, type FirstRunCardsProps } from './first-run-cards';

const state = vi.hoisted(() => ({ asked: false, whatsNew: 'closed' as 'closed' | 'update' | 'asked' }));

vi.mock('./welcome-banner', () => ({ WelcomeBanner: () => <div data-testid="welcome" /> }));
vi.mock('./first-steps-card', () => ({ FirstStepsCard: () => <div data-testid="first-steps" /> }));
vi.mock('./whats-new-card', () => ({ WhatsNewCard: () => <div data-testid="whats-new" /> }));
vi.mock('../hooks/use-first-steps', () => ({ useFirstStepsAsked: () => state.asked }));
vi.mock('../hooks/use-whats-new', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/use-whats-new')>()),
  useWhatsNewState: () => state.whatsNew,
}));

function shown(props: Partial<FirstRunCardsProps> = {}): string[] {
  const { container, unmount } = render(
    <FirstRunCards
      tourPhase="none"
      ready
      exploring={false}
      photo={false}
      placeCatalogItem={vi.fn(() => '')}
      onShareLink={vi.fn(async () => {})}
      onSelectedWallChange={vi.fn()}
      {...props}
    />
  );
  const ids = [...container.querySelectorAll('[data-testid]')].map((element) => element.getAttribute('data-testid') ?? '');
  unmount();
  return ids;
}

describe('FirstRunCards', () => {
  beforeEach(() => {
    state.asked = false;
    state.whatsNew = 'closed';
  });

  it('greets a first visit with the welcome and Getting started', () => {
    expect(shown()).toEqual(['welcome', 'first-steps']);
  });

  it('shows nothing in a tour', () => {
    state.asked = true;
    state.whatsNew = 'asked';
    expect(shown({ tourPhase: 'touring' })).toEqual([]);
  });

  it('a kept copy gets Getting started and What\'s new only when Help asked', () => {
    expect(shown({ tourPhase: 'kept' })).toEqual([]);
    state.asked = true;
    state.whatsNew = 'asked';
    expect(shown({ tourPhase: 'kept' })).toEqual(['first-steps', 'whats-new']);
  });

  it("What's new waits out EXPLORE and photo mode", () => {
    state.whatsNew = 'update';
    expect(shown()).toContain('whats-new');
    expect(shown({ exploring: true })).not.toContain('whats-new');
    expect(shown({ photo: true })).not.toContain('whats-new');
  });
});
