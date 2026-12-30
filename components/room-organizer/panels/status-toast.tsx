'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMoveInPlaying } from '../hooks/move-in-reveal-store';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { useMediaQuery } from '../hooks/use-media-query';
import { usePausableTimeout } from '../hooks/use-pausable-timeout';
import { useT } from '../hooks/use-t';
import { noticeActionName, noticeDuration, subscribeNotices, type Notice, type NoticeAction, type NoticeTone } from '../lib/editor-notices';
import {
  COMPACT_OVERLAY_QUERY,
  enqueueKeepingHead,
  enqueueNewestFirst,
  HEADER_HIDDEN_QUERY,
  MAX_QUEUED_NOTICES,
  queueHead,
  replaceInSlot,
  statusToastInSlot,
  toastsHeldBack,
} from '../lib/overlay-queue';
import { isTypingTarget } from '../lib/walk-input';
import { Icon, type PlotcraftIconName } from '../plotcraft/icon';
import { OverlayStackPortal } from './overlay-stack';

/** When each notice was raised; one shown later than this waited in the queue. */
const raisedAt = new WeakMap<Notice, number>();
const ANSWERS_THE_ASKER_MS = 500;

/** The newest few stay visible; older ones drop off the end. */
const MAX_VISIBLE = 3;

const TONES: Record<NoticeTone, { color: string; icon: PlotcraftIconName }> = {
  info: { color: 'var(--pc-sky)', icon: 'target' },
  success: { color: 'var(--pc-confirm-green)', icon: 'sparkle' },
  error: { color: 'var(--pc-warn-amber)', icon: 'warn' },
};

const canTakeFocus = (element: HTMLElement): boolean =>
  element.isConnected && !element.matches(':disabled') && (element.checkVisibility?.() ?? true);

/**
 * Where the keyboard goes when a notice closes under it with nothing to go
 * back to: the control it came from if that can take focus again by now (a
 * button the Undo brought back to life), else the dialog that control sits in
 * (the drawer), else the `[data-focus-home]` control, as a closing dialog
 * does (#638). Under a modal the next step is that modal's business.
 */
function focusFallback(from: HTMLElement | null): HTMLElement | null {
  if (from?.isConnected) {
    if (canTakeFocus(from)) return from;
    const dialog = from.closest<HTMLElement>('[role="dialog"]');
    if (dialog) return canTakeFocus(dialog) ? dialog : null;
  }
  // The closed drawer stays in the document, hidden.
  const modals = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')];
  if (modals.some((modal) => modal.checkVisibility?.() ?? true)) return null;
  const home = document.querySelector<HTMLElement>('[data-focus-home]');
  return home && canTakeFocus(home) ? home : null;
}

/** The notices the host shows, or is about to: the stacked layout paints one a step after it is raised. */
let shownIds: ReadonlySet<number> = new Set();
/** A notice asked to take the keyboard, and the control that gives it up. */
let handOver: { id: number; from: HTMLElement } | null = null;

/**
 * Hand the keyboard to a notice's button ("Undo"), for the edit that raised
 * it under `from`, a control that then went disabled; closing the notice
 * hands focus back there if it can take it again. False when the notice
 * isn't shown (queued on a phone, held back by the move-in reveal): the
 * caller keeps its own fallback.
 */
export function focusNoticeAction(notice: Notice, from: HTMLElement): boolean {
  if (notice.action === undefined) return false;
  const button = document.querySelector<HTMLElement>(`[data-notice-id="${notice.id}"] [data-notice-action]`);
  if (!button && !shownIds.has(notice.id)) return false;
  // Not painted yet: it takes the keyboard as it mounts.
  handOver = { id: notice.id, from };
  button?.focus({ preventScroll: true });
  return true;
}

/**
 * Renders `notify()` messages (#374) — export and share outcomes, failed
 * uploads and imports — as glass chips under the header, instead of blocking
 * `window.alert` dialogs. Mounted once by the orchestrator.
 */
export function StatusToastHost(): JSX.Element | null {
  const [notices, setNotices] = useState<readonly Notice[]>([]);
  // Phones and short screens: one notice at a time in the shared slot under
  // the top pills, the rest queued. Wherever the header stats are hidden the
  // notices join the overlay stack, under the save-failed notice (#385).
  const compact = useMediaQuery(COMPACT_OVERLAY_QUERY);
  const stacked = useMediaQuery(HEADER_HIDDEN_QUERY);
  const compactRef = useRef(compact);
  compactRef.current = compact;
  // The move-in reveal (#1030) owns the screen: a notice's action (Undo…)
  // would edit the house under it, so those notices go as it starts, and
  // none is taken while it plays.
  const revealing = useMoveInPlaying();
  const revealingRef = useRef(revealing);
  revealingRef.current = revealing;
  useEffect(() => {
    if (!revealing) return;
    setNotices((current) => {
      const kept = current.filter((notice) => notice.action === undefined);
      return kept.length === current.length ? current : kept;
    });
  }, [revealing]);

  const dismiss = useCallback((id: number) => {
    setNotices((current) => current.filter((notice) => notice.id !== id));
  }, []);

  useEffect(
    () =>
      subscribeNotices((notice) => {
        if (revealingRef.current && notice.action !== undefined) return;
        raisedAt.set(notice, Date.now());
        // A single slot never drops the notice on screen (the oldest).
        setNotices((current) =>
          compactRef.current
            ? (replaceInSlot(current, notice) ?? enqueueKeepingHead(current, notice, MAX_QUEUED_NOTICES))
            : enqueueNewestFirst(current, notice, MAX_VISIBLE)
        );
      }),
    []
  );

  // Achievements wait while a timed notice holds the single slot. A notice
  // that stays until dismissed (a link to copy by hand) is more like an alert:
  // achievements show under it rather than queue behind it indefinitely.
  const head = queueHead(notices);
  const holdsSlot = compact && head !== undefined && noticeDuration(head) !== null;
  useEffect(() => {
    statusToastInSlot.set(holdsSlot);
    return () => statusToastInSlot.set(false);
  }, [holdsSlot]);

  // Before the clearing effect lands: never paint an action under the reveal.
  const hidden = revealing && notices.some((notice) => notice.action !== undefined);
  const shown = hidden ? [] : !stacked ? notices : compact ? (head ? [head] : []) : notices.slice(0, MAX_VISIBLE);
  useLayoutEffect(() => {
    shownIds = new Set(shown.map((notice) => notice.id));
  });
  useLayoutEffect(
    () => () => {
      shownIds = new Set();
    },
    []
  );

  if (shown.length === 0) return null;

  if (stacked) {
    return (
      <OverlayStackPortal slot="toast">
        {shown.map((notice) => (
          <StatusToast key={notice.id} notice={notice} onDismiss={dismiss} />
        ))}
      </OverlayStackPortal>
    );
  }

  return (
    <div
      className="pc-status-toasts"
      style={{
        position: 'absolute',
        top: 148,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 45,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        width: 'max-content',
        maxWidth: 'calc(100vw - 32px)',
        pointerEvents: 'none',
      }}
    >
      {shown.map((notice) => (
        <StatusToast key={notice.id} notice={notice} onDismiss={dismiss} />
      ))}
    </div>
  );
}

function StatusToast({
  notice,
  onDismiss,
}: {
  notice: Notice;
  onDismiss(id: number): void;
}): JSX.Element {
  const t = useT();
  const tone = TONES[notice.tone];
  const duration = noticeDuration(notice);

  // Paused while the overlay stack holds toasts back to clear the item
  // sheet, so a notice never expires unseen.
  const heldBack = useSyncExternalStore(toastsHeldBack.subscribe, toastsHeldBack.get, () => false);
  // A notice with a button waits while the pointer or the focus is on it,
  // so it never closes under the hand reaching for "Undo" (#651).
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const engaged = notice.action !== undefined && (hovered || focused);
  usePausableTimeout(notice.id, !heldBack && !engaged, duration, () => onDismiss(notice.id));

  // The link to copy by hand is the whole point of this notice: focus lands on
  // it, selected, even from inside the drawer; Escape puts it away and focus
  // goes back to the control that asked (#632).
  const toastRef = useRef<HTMLDivElement>(null);
  const copyFieldRef = useRef<HTMLInputElement>(null);
  // Any other notice closing under the focus (Undo, Dismiss) hands it back to
  // where it came from, not to <body> (#638).
  const focusCameFrom = useRef<HTMLElement | null>(null);
  // With nowhere to go back to (focus came from <body>, or the opener is gone
  // or disabled), a key that closed the notice sends focus to a stable place.
  // A click must not move focus anywhere, as in #638.
  const closedByKey = useRef(false);
  // Asked to take the keyboard before it was painted (`focusNoticeAction`):
  // unless focus has found a place of its own since.
  const actionRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (handOver?.id !== notice.id) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !active.matches(':disabled')) handOver = null;
    else actionRef.current?.focus({ preventScroll: true });
  }, [notice.id]);
  // A layout effect runs while the notice is still in the document, so it can
  // tell whether focus is really inside. A text field stays put on touch: its
  // keyboard would pop up.
  useLayoutEffect(() => {
    const toast = toastRef.current;
    return () => {
      const from = focusCameFrom.current;
      if (!toast?.contains(document.activeElement)) return;
      if (from && canTakeFocus(from)) {
        if (isTypingTarget(from) && window.matchMedia('(pointer: coarse)').matches) return;
        from.focus({ preventScroll: true });
        return;
      }
      if (!closedByKey.current) return;
      // Once the step that closed it has landed: its Undo may be enabling
      // the very button the focus came from. Never from where focus has gone.
      queueMicrotask(() => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        focusFallback(from)?.focus({ preventScroll: true });
      });
    };
  }, []);
  // One that waited in the queue has no asker left to answer: Tab reaches it.
  const [justAsked] = useState(() => Date.now() - (raisedAt.get(notice) ?? 0) < ANSWERS_THE_ASKER_MS);
  useDialogFocus(notice.copyText !== undefined && justAsked, toastRef, {
    initialFocusRef: copyFieldRef,
    onEscape: () => onDismiss(notice.id),
    takeFocus: true,
  });

  const running = useRef(false);
  const act = (action: NoticeAction): void => {
    if (!action.keepOpen) {
      // Close first: the action may raise a notice of its own.
      onDismiss(notice.id);
      action.run();
      return;
    }
    // Stays until it worked, so focus stays too: the unmount hands it back.
    if (running.current) return;
    running.current = true;
    void action.run().then((done) => {
      running.current = false;
      if (done) onDismiss(notice.id);
    });
  };

  return (
    <div
      ref={toastRef}
      data-focus-companion={notice.action !== undefined || notice.copyText !== undefined ? '' : undefined}
      data-notice-slot={notice.slot}
      data-notice-id={notice.id}
      className="pc-glass pc-glass--dark pc-status-toast"
      role={notice.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={(event) => {
        setFocused(true);
        // A hand-over names its giver: a disabled button may have lost focus already.
        const from = handOver?.id === notice.id ? handOver.from : event.relatedTarget;
        if (handOver?.id === notice.id) handOver = null;
        if (from instanceof HTMLElement && !event.currentTarget.contains(from)) focusCameFrom.current = from;
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      style={{
        pointerEvents: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: '7px 10px 7px 12px',
        borderRadius: 16,
        maxWidth: '100%',
        fontFamily: 'var(--pc-font-display)',
        fontWeight: 600,
        fontSize: 12,
        color: 'var(--pc-paper)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Icon name={tone.icon} size={14} style={{ color: tone.color, flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0 }}>{notice.message}</span>
        {notice.action !== undefined && (
          <button
            type="button"
            // Several notices can each offer "Undo": say which one (#651).
            ref={actionRef}
            aria-label={noticeActionName(notice)}
            data-notice-action=""
            onClick={(event) => {
              // A click made by Enter or Space counts no presses.
              closedByKey.current = event.detail === 0;
              if (notice.action) act(notice.action);
            }}
            style={{
              flexShrink: 0,
              height: 22,
              padding: '0 10px',
              borderRadius: 999,
              border: '1px solid rgba(255, 255, 255, 0.45)',
              background: 'rgba(255, 255, 255, 0.12)',
              color: 'var(--pc-paper)',
              fontFamily: 'var(--pc-font-display)',
              fontWeight: 700,
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            {notice.action.label}
          </button>
        )}
        <button
          type="button"
          aria-label={t('panelsBView.dismiss')}
          title={t('panelsBView.dismiss')}
          onClick={(event) => {
            closedByKey.current = event.detail === 0;
            onDismiss(notice.id);
          }}
          style={{
            display: 'inline-flex',
            flexShrink: 0,
            border: 'none',
            background: 'transparent',
            color: 'var(--pc-paper-soft)',
            padding: 2,
            cursor: 'pointer',
          }}
        >
          <Icon name="close" size={12} />
        </button>
      </div>
      {notice.copyText !== undefined && (
        <input
          ref={copyFieldRef}
          readOnly
          aria-label={t('panelsBView.linkToCopy')}
          value={notice.copyText}
          onFocus={(event) => event.target.select()}
          style={{
            width: 320,
            maxWidth: '100%',
            height: 24,
            padding: '0 8px',
            borderRadius: 999,
            border: '1px solid rgba(255, 255, 255, 0.45)',
            background: 'rgba(0, 0, 0, 0.25)',
            color: 'var(--pc-paper)',
            fontFamily: 'var(--pc-font-body)',
            fontSize: 11,
          }}
        />
      )}
    </div>
  );
}
