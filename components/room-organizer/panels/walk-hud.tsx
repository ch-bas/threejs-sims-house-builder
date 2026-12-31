'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useViewSettings } from '../contexts';
import { useAppleKeys } from '../hooks/use-apple-keys';
import { useLayoutStore } from '../hooks/use-layout-store';
import { useMediaQuery } from '../hooks/use-media-query';
import { useT } from '../hooks/use-t';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { t as translate } from '../lib/i18n';
import { floorLabel } from '../lib/i18n/names';
import { formatChord, learnKeyboardLayout, walkKeysName } from '../lib/keymap';
import { isNightHour } from '../lib/solar';
import { readStick } from '../lib/walk-input';
import { Icon } from '../plotcraft/icon';
import { capsTracking } from '../plotcraft/type-floor';

export interface WalkHudProps {
  /** Pointer lock is engaged: the keys walk and the mouse looks. */
  locked: boolean;
  /** The browser refused pointer lock; the next click asks again (#351). */
  lockRefused: boolean;
  /** The seat in reach, while standing (#463b). */
  seatName: string | null;
  /** The lamp or TV in reach while standing, and whether it is on (#910). */
  lamp?: { name: string; on: boolean; kind?: 'lamp' | 'tv' | 'switch' } | null;
  seated: boolean;
  floorName: string;
  /** PgUp / PgDn have somewhere to go (#446). */
  multiFloor: boolean;
  /** A storey above / below the walker's, for the touch floor buttons (#688). */
  canFloorUp: boolean;
  canFloorDown: boolean;
  /** The touch stick: x right, y forward, each in [−1, 1]; full throw sprints (#688). */
  onStick(x: number, y: number, sprint: boolean): void;
  onToggleSit(): void;
  onExit(): void;
  /** What PgUp / PgDn and `[` / `]` do, for the touch buttons (#688). */
  onChangeFloor(delta: number): void;
  onAdvanceTime(deltaHours: number): void;
}

/**
 * The walkthrough HUD (#454, #446, #463): what to do right now, in the
 * walker's own words. Before the pointer is locked it says how to start
 * and that a second Esc leaves; once locked, the walking keys; a seat in
 * reach gets an `E` prompt under the reticle; the floor and the clock sit
 * at the top. On a touch screen there is no lock: a drag looks around, a
 * stick walks, and buttons sit, stand and leave.
 */
export function WalkHud(props: WalkHudProps): JSX.Element {
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  return touch ? <TouchWalkHud {...props} /> : <DesktopWalkHud {...props} />;
}

/** What `E` does now, in words: stand, switch the lamp or TV in reach (#910), or sit. */
function interactPrompt({ seatName, seated, lamp }: Pick<WalkHudProps, 'seatName' | 'seated' | 'lamp'>): string | null {
  if (seated) return translate('panelsBWalk.standUp');
  // By what it is, not its catalogue name ("TV Stand", "Floor Lamp"): the TV, the lamp.
  if (lamp) {
    if (lamp.kind === 'tv') return translate(lamp.on ? 'panelsBWalk.switchOffTv' : 'panelsBWalk.switchOnTv');
    // A wall switch (#1112) switches its lights, all together.
    if (lamp.kind === 'switch') return translate(lamp.on ? 'electrical.switchOffLights' : 'electrical.switchOnLights');
    return translate(lamp.on ? 'panelsBWalk.switchOffLamp' : 'panelsBWalk.switchOnLamp');
  }
  return seatName ? translate('panelsBWalk.sitOn', { seat: seatName }) : null;
}

function DesktopWalkHud({ locked, lockRefused, seatName, lamp = null, seated, floorName, multiFloor }: WalkHudProps): JSX.Element {
  const t = useT();
  const mac = useAppleKeys();
  const prompt = interactPrompt({ seatName, seated, lamp });
  // The walk keys as this keyboard labels them (ZQSD on AZERTY), once the
  // browser says; until then (or never, outside Chromium) as the language
  // names them (lib/keymap).
  const [, setLayoutKnown] = useState(false);
  useEffect(() => {
    let live = true;
    void learnKeyboardLayout().then(() => {
      if (live) setLayoutKnown(true);
    });
    return () => {
      live = false;
    };
  }, []);
  const walkKeys = walkKeysName();
  return (
    <>
      <StatusBar floorName={floorName} />
      {locked && <Reticle prompt={prompt} promptKey="E" />}
      <div
        className="pointer-events-none absolute bottom-4 left-1/2"
        style={{ transform: 'translateX(-50%)' }}
        role="status"
      >
        <HintChip>
          <Icon name="live" size={14} />
          {lockRefused ? (
            <span>{t('panelsBWalk.clickAgainToLook')}</span>
          ) : !locked ? (
            <>
              <Hint label={t('panelsBWalk.hintLookAround')}>{t('panelsBWalk.keyClick')}</Hint>
              <Dot />
              <Hint label={t('panelsBWalk.hintExitAgain')}>Esc</Hint>
            </>
          ) : (
            <>
              <Hint label={t('panelsBWalk.hintWalk')}>{walkKeys}</Hint>
              <Dot />
              <Hint label={t('panelsBWalk.hintSprint')}>{formatChord(['Shift'], mac)}</Hint>
              {multiFloor && (
                <>
                  <Dot />
                  <Hint label={t('panelsBWalk.hintFloor')}>
                    {formatChord(['PageUp'], mac)}/{formatChord(['PageDown'], mac)}
                  </Hint>
                </>
              )}
              <Dot />
              <Hint label={t('panelsBWalk.hintTime')}>[ ]</Hint>
              <Dot />
              <Hint label={t('panelsBWalk.hintRelease')}>Esc</Hint>
            </>
          )}
        </HintChip>
      </div>
    </>
  );
}

function TouchWalkHud({ seatName, lamp = null, seated, floorName, multiFloor, canFloorUp, canFloorDown, onStick, onToggleSit, onExit, onChangeFloor, onAdvanceTime }: WalkHudProps): JSX.Element {
  const t = useT();
  const prompt = interactPrompt({ seatName, seated, lamp });
  // The lamp in reach is offered instead of a seat, never with one.
  const switching = !seated && lamp !== null;
  return (
    <>
      <StatusBar floorName={floorName} hint={t('panelsBWalk.dragToLook')} onExit={onExit} onAdvanceTime={onAdvanceTime} />
      <Reticle prompt={null} promptKey="" />
      <Stick onStick={onStick} />
      {multiFloor && (
        <div
          role="group"
          aria-label={t('panelsBWalk.floorGroup')}
          className="pc-walk-floors absolute"
          style={{
            left: `calc(16px + ${STICK_SIZE + 12}px + env(safe-area-inset-left, 0px))`,
            zIndex: 26,
            height: STICK_SIZE,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <RoundButton label={t('panelsBWalk.floorUp')} icon="arrowU" disabled={!canFloorUp} onPress={() => onChangeFloor(1)} />
          <RoundButton label={t('panelsBWalk.floorDown')} icon="arrowD" disabled={!canFloorDown} onPress={() => onChangeFloor(-1)} />
        </div>
      )}
      {prompt !== null && (
        <button
          type="button"
          onClick={onToggleSit}
          className="pc-glass pc-glass--dark absolute"
          aria-label={prompt}
          style={{
            ...ACTION_POSITION,
            right: 'calc(16px + env(safe-area-inset-right, 0px))',
            zIndex: 26,
            minWidth: 88,
            height: 48,
            padding: '0 16px',
            borderRadius: 24,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 700,
            fontSize: 12,
            letterSpacing: capsTracking(0.04),
            textTransform: 'uppercase',
            color: 'var(--pc-cyan-glow)',
            border: '1.5px solid var(--pc-cyan-glow)',
          }}
        >
          <Icon name={seated ? 'arrowU' : switching ? (lamp.kind === 'tv' ? 'tv' : 'lamp') : 'sofa'} size={16} />
          {seated ? t('panelsBWalk.stand') : switching ? (lamp.on ? t('panelsBWalk.switchOff') : t('panelsBWalk.switchOn')) : t('panelsBWalk.sit')}
        </button>
      )}
    </>
  );
}

/**
 * Just above the mode panel, wherever it ends (`--pc-mode-top`, measured on
 * the painted panel: the HUD box reaches near the top of a tablet, #672). The
 * stick has no such anchor: it takes the free bottom-left corner, or rides
 * above a phone's full-width mode bar (`.pc-walk-stick`, globals.css).
 */
const ACTION_POSITION: CSSProperties = {
  bottom: 'calc(100% - var(--pc-mode-top, 100%) + 16px)',
};

const STICK_SIZE = 116;
const KNOB_SIZE = 48;

/** A 44px round glass button of the touch walk HUD (#688). A held key presses it once. */
function RoundButton({ label, icon, disabled = false, onPress }: { label: string; icon: 'arrowU' | 'arrowD'; disabled?: boolean; onPress(): void }): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onPress}
      onKeyDown={(event) => {
        if (event.repeat) event.preventDefault();
      }}
      className="pc-glass pc-glass--dark"
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--pc-cyan-glow)',
        border: '1.5px solid var(--pc-cyan-glow)',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

/** A thumb stick: drag the knob, the walker walks that way, harder for a fuller throw; at the rim it sprints (#688). */
function Stick({ onStick }: { onStick(x: number, y: number, sprint: boolean): void }): JSX.Element {
  const t = useT();
  const [knob, setKnob] = useState({ x: 0, y: 0, sprint: false });
  const pointerRef = useRef<number | null>(null);
  // The last reading's sprint, read before React re-renders between moves.
  const sprintRef = useRef(false);
  const reach = (STICK_SIZE - KNOB_SIZE) / 2;

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const reading = readStick(event.clientX - (rect.left + rect.width / 2), event.clientY - (rect.top + rect.height / 2), reach, sprintRef.current);
    sprintRef.current = reading.sprint;
    setKnob({ x: reading.knobX, y: reading.knobY, sprint: reading.sprint });
    onStick(reading.x, reading.y, reading.sprint);
  };
  const release = () => {
    pointerRef.current = null;
    sprintRef.current = false;
    setKnob({ x: 0, y: 0, sprint: false });
    onStick(0, 0, false);
  };

  return (
    <div
      data-walk-stick=""
      role="group"
      aria-label={t('panelsBWalk.stickLabel')}
      data-sprint={knob.sprint ? '' : undefined}
      className="pc-glass pc-glass--dark pc-walk-stick absolute"
      onPointerDown={(event) => {
        if (pointerRef.current !== null) return;
        pointerRef.current = event.pointerId;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        move(event);
      }}
      onPointerMove={(event) => {
        if (event.pointerId === pointerRef.current) move(event);
      }}
      onPointerUp={(event) => {
        if (event.pointerId === pointerRef.current) release();
      }}
      onPointerCancel={(event) => {
        if (event.pointerId === pointerRef.current) release();
      }}
      style={{
        left: 'calc(16px + env(safe-area-inset-left, 0px))',
        zIndex: 26,
        width: STICK_SIZE,
        height: STICK_SIZE,
        borderRadius: '50%',
        touchAction: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        aria-hidden
        style={{
          width: KNOB_SIZE,
          height: KNOB_SIZE,
          borderRadius: '50%',
          // Filled at the rim: the walker sprints.
          background: knob.sprint ? 'rgba(127, 243, 255, 0.55)' : 'rgba(127, 243, 255, 0.22)',
          border: '1.5px solid var(--pc-cyan-glow)',
          boxShadow: 'var(--pc-halo-cyan-soft)',
          transform: `translate(${knob.x}px, ${knob.y}px)`,
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}

/** Floor and clock, top centre; on touch also the look hint, a way out, and the clock moves on an hour a tap (#688). */
function StatusBar({ floorName, hint, onExit, onAdvanceTime }: { floorName: string; hint?: string; onExit?(): void; onAdvanceTime?(deltaHours: number): void }): JSX.Element {
  const t = useT();
  const { timeOfDay } = useViewSettings('timeOfDay');
  const sunSite = useLayoutStore((state) => state.layout.sunSite ?? null);
  const hours = Math.floor(timeOfDay);
  const minutes = Math.floor((timeOfDay - hours) * 60);
  const clock = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  // The true sun's elevation with a site (#1106), the clock without.
  const night = isNightHour(timeOfDay, sunSite);
  return (
    <div
      className="pc-top-chip pc-walk-status absolute left-1/2"
      style={{ top: 104, transform: 'translateX(-50%)', zIndex: 31, pointerEvents: 'none' }}
    >
      <HintChip>
        <Icon name="stairs" size={14} />
        <span style={{ color: 'var(--pc-paper)' }}>{floorLabel({ name: floorName })}</span>
        <Dot />
        {onAdvanceTime ? (
          <button
            type="button"
            onClick={() => onAdvanceTime(1)}
            onKeyDown={(event) => {
              if (event.repeat) event.preventDefault();
            }}
            aria-label={t('panelsBWalk.clockLater', { clock })}
            className="pc-walk-clock"
            style={{
              pointerEvents: 'auto',
              height: 32,
              padding: '0 10px',
              borderRadius: 16,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.18)',
              color: 'var(--pc-cyan-glow)',
              font: 'inherit',
            }}
          >
            <SunMoon night={night} />
            <span style={{ color: 'var(--pc-paper)', fontVariantNumeric: 'tabular-nums' }}>{clock}</span>
            <Icon name="fastfwd" size={12} />
          </button>
        ) : (
          <>
            <SunMoon night={night} />
            <span style={{ color: 'var(--pc-paper)', fontVariantNumeric: 'tabular-nums' }}>
              <span className="sr-only">{t('panelsBWalk.timePrefix')}</span>
              {clock}
            </span>
          </>
        )}
        {hint && (
          <>
            <Dot />
            <span className="pc-walk-hint">{hint}</span>
          </>
        )}
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            aria-label={t('panelsBWalk.leaveWalkthrough')}
            className="pc-walk-exit"
            style={{
              pointerEvents: 'auto',
              marginLeft: 2,
              marginRight: -6,
              width: 32,
              height: 32,
              borderRadius: 16,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.18)',
              color: 'var(--pc-paper)',
            }}
          >
            <Icon name="close" size={14} />
          </button>
        )}
      </HintChip>
    </div>
  );
}

function Reticle({ prompt, promptKey }: { prompt: string | null; promptKey: string }): JSX.Element {
  const active = prompt !== null;
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2"
      style={{ transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
    >
      <div
        aria-hidden
        style={{
          height: active ? 18 : 10,
          width: active ? 18 : 10,
          borderRadius: 999,
          background: active ? 'transparent' : 'var(--pc-cyan-glow)',
          border: active ? '2px solid var(--pc-cyan-glow)' : 'none',
          boxShadow: 'var(--pc-halo-cyan)',
          transition: 'width 120ms ease, height 120ms ease',
        }}
      />
      {active && (
        <div style={{ position: 'absolute', top: 30, whiteSpace: 'nowrap' }} role="status">
          <HintChip>
            <Hint label={prompt}>{promptKey}</Hint>
          </HintChip>
        </div>
      )}
    </div>
  );
}

function HintChip({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div
      className="pc-glass pc-glass--dark"
      style={{
        padding: '6px 12px',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        borderRadius: 999,
        fontFamily: 'var(--pc-font-display)',
        fontWeight: 600,
        fontSize: 11,
        letterSpacing: capsTracking(0.02),
        whiteSpace: 'nowrap',
        color: 'var(--pc-cyan-glow)',
      }}
    >
      {children}
    </div>
  );
}

/** A key cap and what it does. */
function Hint({ children, label }: { children: ReactNode; label: string }): JSX.Element {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <kbd
        style={{
          minWidth: 18,
          height: 18,
          padding: '0 5px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 5,
          border: '1px solid rgba(127, 243, 255, 0.45)',
          background: 'rgba(127, 243, 255, 0.08)',
          color: 'var(--pc-paper)',
          fontFamily: 'inherit',
          fontSize: 10,
          fontWeight: 700,
        }}
      >
        {children}
      </kbd>
      <span>{label}</span>
    </span>
  );
}

function Dot(): JSX.Element {
  return (
    <span aria-hidden style={{ opacity: 0.5 }}>
      ·
    </span>
  );
}

function SunMoon({ night }: { night: boolean }): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width={14}
      height={14}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {night ? (
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      ) : (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
    </svg>
  );
}
