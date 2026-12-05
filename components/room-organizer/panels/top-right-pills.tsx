'use client';

import { useRef } from 'react';
import { useEdgeVar } from '../hooks/use-edge-var';
import { FloorPill } from './floor-pill';
import { WallDisplayPill } from './wall-display-pill';

/**
 * Top right: the floor pill and the wall display. Its bottom edge is
 * published as `--pc-top-pills-bottom`, so the top-centre chips sit below
 * the pills however they wrap (#308).
 */
export function TopRightPills(): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useEdgeVar(ref, '--pc-top-pills-bottom', 'bottom');
  return (
    <div
      ref={ref}
      className="pc-top-right"
      data-scene-occluder=""
      style={{
        position: 'absolute',
        top: 16,
        right: 16,
        zIndex: 30,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: 8,
      }}
    >
      <FloorPill />
      <WallDisplayPill />
    </div>
  );
}
