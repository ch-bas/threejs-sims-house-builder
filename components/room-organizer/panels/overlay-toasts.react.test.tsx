// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finishMoveIn, mountMoveInDriverForTests, playMoveIn, resetMoveInRevealForTests } from '../hooks/use-move-in-reveal';
import { notify, notifyWithUndo, UNDO_STALE_MESSAGE } from '../lib/editor-notices';
import { AchievementToast } from './achievement-toast';
import { focusNoticeAction, StatusToastHost } from './status-toast';
import type { Achievement } from '../lib/achievements';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// A matchMedia whose answer the test controls: "compact" matches every
// small-screen query the overlays ask about.
let compact = true;
const mediaListeners = new Set<() => void>();
function setCompact(next: boolean): void {
  compact = next;
  act(() => {
    for (const listener of [...mediaListeners]) listener();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  compact = true;
  window.matchMedia = ((query: string) => ({
    media: query,
    get matches() {
      return compact;
    },
    addEventListener: (_: string, listener: () => void) => mediaListeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => mediaListeners.delete(listener),
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  mediaListeners.clear();
  vi.useRealTimers();
});

const achievement = (id: string): Achievement => ({
  id,
  name: `Achievement ${id}`,
  description: `Did ${id}`,
  icon: 'sparkle',
  isMet: () => true,
});

function Harness({ initial }: { initial: readonly Achievement[] }) {
  const [pending, setPending] = useState(initial);
  return (
    <>
      <StatusToastHost />
      <AchievementToast pending={pending} onDismiss={() => setPending([])} />
    </>
  );
}

const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const shown = (text: string) => screen.queryAllByText(text, { exact: false }).length > 0;

describe('compact status notices', () => {
  it('never drops the notice on screen when the queue overflows', () => {
    render(<StatusToastHost />);
    act(() => {
      for (let i = 1; i <= 8; i++) notify(`Notice ${i}`);
    });
    expect(shown('Notice 1')).toBe(true);
    expect(shown('Notice 2')).toBe(false);
    // Notice 1 runs out; the newest waiting ones survived the overflow.
    advance(4000);
    expect(shown('Notice 1')).toBe(false);
    expect(shown('Notice 4')).toBe(true);
  });
});

describe('status notices with an action (#651)', () => {
  it('run the action once from its button and close', () => {
    render(<StatusToastHost />);
    const run = vi.fn();
    act(() => {
      notify('Removed Sofa', 'info', { action: { label: 'Undo', run } });
    });
    const undo = screen.getByRole('button', { name: /^Undo/ });
    act(() => {
      undo.click();
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(shown('Removed Sofa')).toBe(false);
  });

  it('wait while the pointer or the focus is on them', () => {
    compact = false;
    render(<StatusToastHost />);
    act(() => {
      notify('Removed Bed', 'info', { action: { label: 'Undo', run: vi.fn() } });
    });
    const toast = screen.getByRole('status');
    act(() => {
      toast.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    });
    advance(20_000);
    expect(shown('Removed Bed')).toBe(true);
    act(() => {
      toast.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
      screen.getByRole('button', { name: /^Undo/ }).focus();
    });
    advance(20_000);
    expect(shown('Removed Bed')).toBe(true);
    act(() => {
      screen.getByRole('button', { name: /^Undo/ }).blur();
    });
    advance(7000);
    expect(shown('Removed Bed')).toBe(false);
  });

  it('without an action show no extra button', () => {
    render(<StatusToastHost />);
    act(() => {
      notify('Exported');
    });
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Dismiss']);
  });
});

describe('compact removal notices (#704)', () => {
  /** A house that moves on with every removal, as the store does. */
  function removals() {
    let state = 0;
    const undo = vi.fn();
    return {
      undo,
      remove(name: string) {
        state += 1;
        act(() => {
          notifyWithUndo(`Removed ${name}`, { current: () => state, undo });
        });
      },
    };
  }

  it('shows only the newest Undo, the one that works', () => {
    render(<StatusToastHost />);
    const house = removals();
    house.remove('Sofa');
    house.remove('Bed');
    house.remove('Lamp');
    expect(shown('Removed Sofa')).toBe(false);
    expect(shown('Removed Bed')).toBe(false);
    expect(shown('Removed Lamp')).toBe(true);
    act(() => {
      screen.getByRole('button', { name: /^Undo/ }).click();
    });
    expect(house.undo).toHaveBeenCalledTimes(1);
    expect(shown(UNDO_STALE_MESSAGE)).toBe(false);
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });

  it('gives the newest Undo its full time', () => {
    render(<StatusToastHost />);
    const house = removals();
    house.remove('Sofa');
    advance(6000);
    house.remove('Bed');
    advance(6000);
    expect(shown('Removed Bed')).toBe(true);
    advance(1000);
    expect(shown('Removed Bed')).toBe(false);
  });

  it('leaves other notices in the queue, in order', () => {
    render(<StatusToastHost />);
    const house = removals();
    act(() => {
      notify('Exported');
    });
    house.remove('Sofa');
    house.remove('Bed');
    expect(shown('Exported')).toBe(true);
    advance(4000);
    expect(shown('Removed Sofa')).toBe(false);
    expect(shown('Removed Bed')).toBe(true);
  });

  it('keeps every notice on a wide screen, where each has its own place', () => {
    compact = false;
    render(<StatusToastHost />);
    const house = removals();
    house.remove('Sofa');
    house.remove('Bed');
    expect(shown('Removed Sofa')).toBe(true);
    expect(shown('Removed Bed')).toBe(true);
  });
});

describe('a notice that stays until its action works (#685)', () => {
  const setup = (run: () => Promise<boolean>) => {
    render(<StatusToastHost />);
    act(() => {
      notify('Copy this share link:', 'info', {
        copyText: 'https://example.test/#layout=x',
        action: { label: 'Share', name: 'Share this link', keepOpen: true, run },
      });
    });
    return screen.getByRole('button', { name: 'Share this link' });
  };

  it('keeps the link when the action fails, and can run again', async () => {
    const run = vi.fn(() => Promise.resolve(false));
    const button = setup(run);
    await act(async () => {
      button.click();
      await Promise.resolve();
    });
    expect(shown('Copy this share link')).toBe(true);
    await act(async () => {
      button.click();
      await Promise.resolve();
    });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('ignores a second tap while running, and closes on success', async () => {
    let finish!: (done: boolean) => void;
    const run = vi.fn(() => new Promise<boolean>((done) => (finish = done)));
    const button = setup(run);
    act(() => {
      button.click();
      button.click();
    });
    expect(run).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish(true);
      await Promise.resolve();
    });
    expect(shown('Copy this share link')).toBe(false);
  });
});

describe('notice focus (#704)', () => {
  function Opener() {
    return <button type="button">Opener</button>;
  }

  it.each([
    ['Undo', /^Undo/],
    ['Dismiss', /^Dismiss$/],
  ])('goes back where it came from after %s closes the notice', (_label, name) => {
    render(
      <>
        <Opener />
        <StatusToastHost />
      </>
    );
    act(() => {
      notify('Removed Sofa', 'info', { action: { label: 'Undo', run: vi.fn() } });
    });
    const opener = screen.getByRole('button', { name: 'Opener' });
    act(() => {
      opener.focus();
    });
    act(() => {
      screen.getByRole('button', { name }).focus();
    });
    act(() => {
      screen.getByRole('button', { name }).click();
    });
    expect(shown('Removed Sofa')).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});

/**
 * A notice closed by a key with nowhere to hand focus back to: it came from
 * <body>, or from a control that is gone or disabled by now.
 */
describe('a notice closed by keyboard with nothing to go back to', () => {
  /** A click made by Enter or Space counts no presses; the mouse counts one. */
  const press = (button: HTMLElement, how: 'keyboard' | 'mouse'): void => {
    act(() => {
      fireEvent.click(button, { detail: how === 'keyboard' ? 0 : 1 });
    });
  };
  const settle = () => act(async () => {});
  const raise = (run: () => void = vi.fn()): HTMLElement => {
    act(() => {
      notify('Removed Sofa', 'info', { action: { label: 'Undo', run } });
    });
    return screen.getByRole('button', { name: /^Undo/ });
  };

  function Page({ modal = false }: { modal?: boolean }) {
    return (
      <>
        <button type="button" data-focus-home="">
          Panels
        </button>
        {modal && <div role="dialog" aria-modal="true" aria-label="Question" />}
        <StatusToastHost />
      </>
    );
  }

  it.each([
    ['Undo', /^Undo/],
    ['Dismiss', /^Dismiss$/],
  ])('%s, focused from the page and pressed by key, hands focus to the home control', async (_label, name) => {
    render(<Page />);
    raise();
    expect(document.activeElement).toBe(document.body);
    const button = screen.getByRole('button', { name });
    act(() => button.focus());
    press(button, 'keyboard');
    await settle();
    expect(shown('Removed Sofa')).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Panels' }));
  });

  it('a click moves focus nowhere', async () => {
    render(<Page />);
    const undo = raise();
    act(() => undo.focus());
    press(undo, 'mouse');
    await settle();
    expect(shown('Removed Sofa')).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves the next step to an open modal', async () => {
    render(<Page modal />);
    const undo = raise();
    act(() => undo.focus());
    press(undo, 'keyboard');
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('never takes focus back from where the closing step put it', async () => {
    render(
      <>
        <Page />
        <button type="button">Elsewhere</button>
      </>
    );
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    const undo = raise(() => elsewhere.focus());
    act(() => undo.focus());
    press(undo, 'keyboard');
    await settle();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('never takes focus back from where it went just after', async () => {
    render(
      <>
        <Page />
        <button type="button">Elsewhere</button>
      </>
    );
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    const undo = raise(() => queueMicrotask(() => elsewhere.focus()));
    act(() => undo.focus());
    press(undo, 'keyboard');
    await settle();
    expect(document.activeElement).toBe(elsewhere);
  });

  /** The drawer: a dialog whose button asked, then went disabled under the edit. */
  function Drawer({ onUndo }: { onUndo?: (enable: () => void) => void }) {
    const [spent, setSpent] = useState(false);
    return (
      <>
        <button type="button" data-focus-home="">
          Panels
        </button>
        {/* Ahead of the drawer, as in the editor: the notice goes before the button comes back. */}
        <StatusToastHost />
        <div role="dialog" tabIndex={-1} aria-label="Side panels">
          <button
            type="button"
            disabled={spent}
            onClick={() => notify('Removed Sofa', 'info', { action: { label: 'Undo', run: () => onUndo?.(() => setSpent(false)) } })}
          >
            Clear
          </button>
          <button type="button" onClick={() => setSpent(true)}>
            Spend
          </button>
        </div>
      </>
    );
  }
  const openDrawer = (onUndo?: (enable: () => void) => void): HTMLElement => {
    render(<Drawer {...(onUndo ? { onUndo } : {})} />);
    const clear = screen.getByRole('button', { name: 'Clear' });
    act(() => clear.focus());
    act(() => clear.click());
    act(() => screen.getByRole('button', { name: /^Undo/ }).focus());
    act(() => screen.getByRole('button', { name: 'Spend' }).click());
    expect(clear).toHaveProperty('disabled', true);
    return clear;
  };

  it('goes back to the button it came from when the Undo enables it again', async () => {
    const clear = openDrawer((enable) => enable());
    press(screen.getByRole('button', { name: /^Undo/ }), 'keyboard');
    await settle();
    expect(clear).toHaveProperty('disabled', false);
    expect(document.activeElement).toBe(clear);
  });

  it('stays in the dialog of a button that is still disabled', async () => {
    openDrawer();
    press(screen.getByRole('button', { name: /^Dismiss$/ }), 'keyboard');
    await settle();
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Side panels' }));
  });

  it('a click leaves a disabled opener alone', async () => {
    openDrawer();
    press(screen.getByRole('button', { name: /^Dismiss$/ }), 'mouse');
    await settle();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('focusNoticeAction', () => {
  const history = { current: () => 1, undo: vi.fn() };
  const giver = (): HTMLButtonElement => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    button.focus();
    return button;
  };
  /** What each `focusNoticeAction` of an `Asker` answered. */
  const answers: boolean[] = [];
  afterEach(() => {
    document.body.querySelectorAll(':scope > button').forEach((button) => button.remove());
    answers.length = 0;
  });

  it('hands the keyboard to the button of the notice asked for, among several', () => {
    compact = false;
    const from = giver();
    render(<StatusToastHost />);
    let first!: ReturnType<typeof notifyWithUndo>;
    let second!: ReturnType<typeof notifyWithUndo>;
    act(() => {
      first = notifyWithUndo('Removed Sofa', history);
      second = notifyWithUndo('Removed Lamp', history);
    });
    expect(focusNoticeAction(first, from)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo: Removed Sofa' }));
    expect(focusNoticeAction(second, from)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo: Removed Lamp' }));
  });

  it('says no, and moves nothing, for a notice that is not shown', () => {
    const from = giver();
    render(<StatusToastHost />);
    let plain!: ReturnType<typeof notify>;
    let queued!: ReturnType<typeof notifyWithUndo>;
    act(() => {
      plain = notify('Saved', 'info');
      // A phone shows one notice at a time: this one waits behind it.
      queued = notifyWithUndo('Removed Sofa', history);
    });
    expect(shown('Removed Sofa')).toBe(false);
    expect(focusNoticeAction(queued, from)).toBe(false);
    expect(focusNoticeAction(plain, from)).toBe(false);
    expect(document.activeElement).toBe(from);
    // Its turn comes later: it must not take the keyboard then.
    advance(4500);
    expect(shown('Removed Sofa')).toBe(true);
    expect(document.activeElement).toBe(from);
  });

  /** Asks in the step that raises the notice, as an edit's own effect does: the stacked layout paints it a step later. */
  function Asker({ wander = false, drop = false }: { wander?: boolean; drop?: boolean }) {
    const [spent, setSpent] = useState(false);
    const ref = useRef<HTMLButtonElement>(null);
    const owed = useRef<ReturnType<typeof notifyWithUndo> | null>(null);
    useEffect(() => {
      const notice = owed.current;
      if (!notice || !ref.current) return;
      owed.current = null;
      // A browser may have taken focus off the disabled button already.
      if (drop) ref.current.blur();
      answers.push(focusNoticeAction(notice, ref.current));
      if (wander) screen.getByRole('button', { name: 'Elsewhere' }).focus();
    });
    return (
      <>
        <button
          ref={ref}
          type="button"
          disabled={spent}
          onClick={() => {
            owed.current = notifyWithUndo('Removed Sofa', { current: () => 1, undo: () => setSpent(false) });
            setSpent(true);
          }}
        >
          Clear
        </button>
        <button type="button">Elsewhere</button>
      </>
    );
  }

  it.each([
    ['stacked, where it is painted a step later', true],
    ['in a row under the header', false],
  ])('a notice raised in the same step takes the keyboard (%s), and its Undo gives it back', async (_where, stacked) => {
    compact = stacked;
    render(
      <>
        <Asker />
        <StatusToastHost />
      </>
    );
    const clear = screen.getByRole<HTMLButtonElement>('button', { name: 'Clear' });
    act(() => clear.focus());
    act(() => clear.click());
    expect(clear.disabled).toBe(true);
    expect(answers).toEqual([true]);
    const undo = screen.getByRole('button', { name: 'Undo: Removed Sofa' });
    expect(document.activeElement).toBe(undo);
    act(() => {
      fireEvent.click(undo, { detail: 0 });
    });
    await act(async () => {});
    expect(clear.disabled).toBe(false);
    expect(document.activeElement).toBe(clear);
  });

  it('its Undo gives the keyboard back to the giver even when focus had already left it', async () => {
    compact = false;
    render(
      <>
        <Asker drop />
        <StatusToastHost />
      </>
    );
    const clear = screen.getByRole<HTMLButtonElement>('button', { name: 'Clear' });
    act(() => clear.focus());
    act(() => clear.click());
    const undo = screen.getByRole('button', { name: 'Undo: Removed Sofa' });
    expect(document.activeElement).toBe(undo);
    act(() => {
      fireEvent.click(undo, { detail: 0 });
    });
    await act(async () => {});
    expect(document.activeElement).toBe(clear);
  });

  it('a notice painted a step later leaves focus where it has gone meanwhile', () => {
    render(
      <>
        <Asker wander />
        <StatusToastHost />
      </>
    );
    const clear = screen.getByRole<HTMLButtonElement>('button', { name: 'Clear' });
    act(() => clear.focus());
    act(() => clear.click());
    expect(shown('Removed Sofa')).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' }));
  });
});

describe('compact achievements', () => {
  it('resume after a status notice instead of replaying in full', () => {
    render(<Harness initial={[achievement('a'), achievement('b')]} />);
    expect(shown('Achievement a')).toBe(true);
    advance(2000);
    act(() => {
      notify('Exported');
    });
    expect(shown('Achievement a')).toBe(false);
    advance(4000); // the notice's own lifetime
    expect(shown('Exported')).toBe(false);
    expect(shown('Achievement a')).toBe(true);
    // 3500ms in all: 1500ms were left.
    advance(1499);
    expect(shown('Achievement a')).toBe(true);
    advance(1);
    expect(shown('Achievement a')).toBe(false);
    expect(shown('Achievement b')).toBe(true);
  });

  it('do not replay after a rotation across the breakpoint', () => {
    render(<Harness initial={[achievement('a'), achievement('b')]} />);
    advance(3500);
    expect(shown('Achievement b')).toBe(true);
    setCompact(false);
    // The desktop placement carries on with what is left, not what was seen.
    expect(shown('Achievement a')).toBe(false);
    expect(shown('Achievement b')).toBe(true);
    setCompact(true);
    expect(shown('Achievement a')).toBe(false);
    expect(shown('Achievement b')).toBe(true);
    // Its countdown carried over too: it ends on time, and the queue clears.
    advance(3500);
    expect(shown('Achievement b')).toBe(false);
  });

  it('show around a notice that stays until dismissed', () => {
    render(<Harness initial={[achievement('a')]} />);
    act(() => {
      notify('Copy this share link:', 'info', { copyText: 'https://example.test/#layout=x' });
    });
    expect(shown('Copy this share link')).toBe(true);
    expect(shown('Achievement a')).toBe(true);
    advance(3500);
    expect(shown('Achievement a')).toBe(false);
    expect(shown('Copy this share link')).toBe(true);
  });
});

describe('compact achievements and the dock tray', () => {
  it('wait, paused, while the ⋯ tray is open', async () => {
    const panel = document.createElement('div');
    panel.className = 'pc-mode-panel';
    panel.setAttribute('data-more-open', '');
    document.body.appendChild(panel);
    try {
      render(<Harness initial={[achievement('a')]} />);
      expect(shown('Achievement a')).toBe(false);
      advance(10_000);
      await act(async () => {
        panel.removeAttribute('data-more-open');
        await Promise.resolve(); // MutationObserver callbacks are microtasks
      });
      expect(shown('Achievement a')).toBe(true);
      advance(3500);
      expect(shown('Achievement a')).toBe(false);
    } finally {
      panel.remove();
    }
  });
});

describe('desktop achievements (#461)', () => {
  beforeEach(() => {
    compact = false;
  });

  it('play one at a time above the mode panel, each with its own timer', () => {
    render(<Harness initial={[achievement('a'), achievement('b')]} />);
    expect(shown('Achievement a')).toBe(true);
    expect(shown('Achievement b')).toBe(false);
    expect(shown('1 more')).toBe(true);
    const host = screen.getByRole('status').parentElement;
    expect(host?.style.bottom).toContain('--pc-mode-top');
    advance(4499);
    expect(shown('Achievement a')).toBe(true);
    advance(1);
    expect(shown('Achievement a')).toBe(false);
    expect(shown('Achievement b')).toBe(true);
    advance(4500);
    expect(shown('Achievement b')).toBe(false);
  });

  it('a new unlock queues behind the one on screen without restarting its countdown', () => {
    function Growing() {
      const [pending, setPending] = useState<readonly Achievement[]>([achievement('a')]);
      return (
        <>
          <button type="button" onClick={() => setPending((list) => [...list, achievement('c')])}>
            unlock
          </button>
          <AchievementToast pending={pending} onDismiss={() => setPending([])} />
        </>
      );
    }
    render(<Growing />);
    advance(3000);
    act(() => {
      screen.getByText('unlock').click();
    });
    advance(1500);
    expect(shown('Achievement a')).toBe(false);
    expect(shown('Achievement c')).toBe(true);
  });

  it('hold their countdown while hovered', () => {
    render(<Harness initial={[achievement('a')]} />);
    const host = screen.getByRole('status').parentElement!;
    act(() => {
      host.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    });
    advance(10_000);
    expect(shown('Achievement a')).toBe(true);
    act(() => {
      host.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
    });
    advance(4500);
    expect(shown('Achievement a')).toBe(false);
  });
});

describe('the link to copy by hand (#632)', () => {
  it('takes focus, selected, and Escape puts it away and hands focus back', () => {
    compact = false;
    const asker = document.createElement('button');
    document.body.appendChild(asker);
    asker.focus();
    render(<StatusToastHost />);
    act(() => {
      notify('Copy this share link:', 'info', { copyText: 'https://example.test/#x' });
    });
    advance(1);
    const field = screen.getByRole('textbox', { name: 'Link to copy' });
    expect(document.activeElement).toBe(field);
    expect(field.closest('[data-focus-companion]')).not.toBeNull();
    act(() => {
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(shown('Copy this share link:')).toBe(false);
    expect(document.activeElement).toBe(asker);
    asker.remove();
  });

  it('a notice closing under the focus hands it back', () => {
    compact = false;
    const row = document.createElement('button');
    document.body.appendChild(row);
    row.focus();
    render(<StatusToastHost />);
    act(() => {
      notify('Removed Sofa', 'info', { action: { label: 'Undo', run: vi.fn() } });
    });
    const undo = screen.getByRole('button', { name: /^Undo/ });
    act(() => undo.focus());
    act(() => undo.click());
    expect(document.activeElement).toBe(row);
    row.remove();
  });

  it('a notice timing out with focus elsewhere hands nothing back', () => {
    compact = false;
    const row = document.createElement('button');
    document.body.appendChild(row);
    row.focus();
    render(<StatusToastHost />);
    act(() => {
      notify('Removed Sofa', 'info', { action: { label: 'Undo', run: vi.fn() } });
    });
    const undo = screen.getByRole('button', { name: /^Undo/ });
    act(() => undo.focus());
    act(() => undo.blur());
    advance(20_000);
    expect(shown('Removed Sofa')).toBe(false);
    expect(document.activeElement).toBe(document.body);
    row.remove();
  });

  it('never refocuses a text field on touch', () => {
    // "compact" answers every query here, the coarse pointer included.
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    render(<StatusToastHost />);
    act(() => {
      notify('Removed Sofa', 'info', { action: { label: 'Undo', run: vi.fn() } });
    });
    const undo = screen.getByRole('button', { name: /^Undo/ });
    act(() => undo.focus());
    act(() => undo.click());
    expect(document.activeElement).not.toBe(field);
    field.remove();
  });

  it('a copy notice that waited in the queue does not steal focus when its turn comes', () => {
    const row = document.createElement('button');
    document.body.appendChild(row);
    render(<StatusToastHost />);
    act(() => {
      notify('First', 'info');
      notify('Copy this share link:', 'info', { copyText: 'https://example.test/#x' });
    });
    row.focus();
    advance(20_000);
    advance(1);
    expect(screen.getByRole('textbox', { name: 'Link to copy' })).toBeTruthy();
    expect(document.activeElement).toBe(row);
    row.remove();
  });

  it('a notice with nothing to act on stays out of the Tab cycle', () => {
    compact = false;
    render(<StatusToastHost />);
    act(() => {
      notify('Saved', 'info');
    });
    expect(screen.getByRole('status').hasAttribute('data-focus-companion')).toBe(false);
  });
});

describe('notices under the move-in reveal (#1030, round 2 review)', () => {
  const COMMISSION = {
    id: 'c-1', seed: 1, level: 1, householdKey: 'solo', residents: [{ id: 'r0', nameKey: 'ada', age: 30, traits: [] }],
    lot: { kind: 'starter', width: 6, depth: 5, floors: 1 }, budget: 3000, fee: 500, wishes: [], quick: true,
  } as const;
  const RESULT = { stars: 2, score: 60, wishes: [], findings: [], events: [], leftover: 0 } as const;

  it.each([
    ['phones (the overlay stack)', true],
    ['desktop', false],
  ])('drops a notice with an Undo as the reveal starts, on %s, and takes none while it plays', (_where, small) => {
    resetMoveInRevealForTests();
    const unmountDriver = mountMoveInDriverForTests();
    try {
      setCompact(small);
      const undo = vi.fn();
      render(<StatusToastHost />);
      act(() => {
        notify('Removed the sofa', 'info', { action: { label: 'Undo', run: undo } });
      });
      expect(screen.queryByRole('button', { name: /Undo/ })).not.toBeNull();
      act(() => {
        playMoveIn({ commission: COMMISSION, result: RESULT });
      });
      expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
      act(() => {
        notify('Moved', 'info', { action: { label: 'Undo', run: undo } });
        notify('A plain notice');
      });
      expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
      expect(shown('A plain notice')).toBe(true);
      act(() => finishMoveIn());
      // The dropped Undo doesn't come back after the reveal.
      expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
      expect(undo).not.toHaveBeenCalled();
    } finally {
      unmountDriver();
      resetMoveInRevealForTests();
    }
  });
});
