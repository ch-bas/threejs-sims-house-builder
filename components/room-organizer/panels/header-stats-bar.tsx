'use client';

import { useSaveStatus, type SaveStatus, type SaveStatusStore } from '../hooks/use-layout-persistence';
import { HeaderStats, type HeaderStatsProps } from './header-stats';

export type HeaderStatsBarProps = { saveStatus: SaveStatusStore } & Omit<HeaderStatsProps, keyof SaveStatus>;

/** Top centre: the live stats, boxed between the title badge and the top-right pills. */
export function HeaderStatsBar(props: HeaderStatsBarProps): JSX.Element {
  return (
    <div
      className="pc-header-stats"
      style={{
        position: 'absolute',
        top: 16,
        // Boxed between the widest title badge + sidebar toggle and the
        // top-right pills, so it wraps instead of sliding under them (#299).
        left: 398,
        right: 303,
        zIndex: 30,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      {/* Covers the 2D plan's top edge on a desktop window (#381). */}
      <div
        className="pc-glass pc-glass--dark"
        data-plan-occluder=""
        style={{ padding: '8px 12px', pointerEvents: 'auto' }}
      >
        <SaveStatusHeaderStats {...props} />
      </div>
    </div>
  );
}

// The save status's only subscriber, so a flip re-renders the header, not
// the editor (#3).
function SaveStatusHeaderStats({ saveStatus, ...props }: HeaderStatsBarProps): JSX.Element {
  return <HeaderStats {...props} {...useSaveStatus(saveStatus)} />;
}
