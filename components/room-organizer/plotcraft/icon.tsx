/**
 * PlotCraft icon set — 1.5px stroke, currentColor, rounded caps/joins.
 * Mirrors .claude/skills/plotcraft-design/assets/icons/ with a handful of
 * additions (bed, bath, table, mirror, lock, unlock, copy, target, close,
 * delete-bin, save) authored in the same hand-drawn style. A missing icon is
 * added here in that style; the app ships no icon library (#415).
 */

import type { ReactNode, SVGProps } from 'react';

export type PlotcraftIconName =
  // Catalogue staples (#621)
  | 'washer'
  | 'microwave'
  | 'fan'
  | 'stool'
  // From the kit
  | 'wall'
  | 'window'
  | 'door'
  // Door and window types (#922)
  | 'double-door'
  | 'sliding-door'
  | 'archway'
  | 'tall-window'
  | 'fixed-window'
  // Catalogue II (#1034): doors, windows and the hearth
  | 'french-door'
  | 'glazed-door'
  | 'barn-door'
  | 'pocket-door'
  | 'bifold-door'
  | 'garage-door'
  | 'sidelight-door'
  | 'round-window'
  | 'casement-window'
  | 'arched-window'
  | 'strip-window'
  | 'shutter-window'
  // #621: window styles, exercise gear, the hot tub and the car
  | 'sash-window'
  | 'slider-window'
  | 'treadmill'
  | 'exercise-bike'
  | 'hot-tub'
  | 'car'
  // #1114: flex and multigenerational pieces; #1116: favourites and the eyedropper
  | 'wall-bed'
  | 'grab-rail'
  | 'level-shower'
  | 'stair-lift'
  | 'star'
  | 'star-filled'
  | 'pipette'
  | 'wood-stove'
  | 'column'
  | 'screen'
  | 'floor'
  | 'stairs'
  | 'roof'
  | 'fireplace'
  | 'plant'
  | 'light'
  | 'lamp'
  | 'chair'
  | 'brick'
  | 'build'
  | 'buy'
  | 'live'
  | 'sparkle'
  | 'undo'
  | 'rotate'
  | 'fastfwd'
  | 'magnify'
  | 'demolish'
  | 'plusminus'
  | 'plus'
  | 'chevL'
  | 'chevR'
  | 'arrowL'
  | 'arrowR'
  | 'arrowU'
  | 'arrowD'
  // Local additions (same visual language)
  | 'bed'
  | 'bath'
  | 'table'
  | 'mirror'
  | 'lock'
  | 'unlock'
  | 'copy'
  | 'target'
  | 'close'
  | 'box'
  | 'ruler'
  | 'coin'
  | 'save'
  | 'home'
  | 'panels'
  // Furniture-specific (for distinct catalog tiles)
  | 'sofa'
  | 'armchair'
  | 'bench'
  | 'desk'
  | 'dresser'
  | 'nightstand'
  | 'wardrobe'
  | 'bookshelf'
  | 'cabinet'
  | 'stove'
  | 'fridge'
  | 'sink'
  | 'toilet'
  | 'shower'
  | 'tv'
  | 'computer'
  | 'router'
  | 'wifi'
  | 'cctv'
  | 'painting'
  | 'rug'
  | 'vase'
  | 'tree'
  | 'fence'
  | 'pool'
  | 'person'
  // HUD toggles
  | 'minimap'
  | 'grid'
  | 'sound'
  | 'vibrate'
  | 'vision'
  | 'eye'
  | 'tag'
  | 'magnet'
  | 'warn'
  // The header's Share (#722)
  | 'link'
  // Catalogue II (#1032)
  | 'bunk-bed'
  | 'coat-stand'
  // Drawer panels (#438): the glyphs that were emoji
  | 'check'
  | 'camera'
  | 'download'
  | 'upload'
  | 'folder'
  | 'printer'
  | 'chart'
  | 'dice'
  | 'gear'
  | 'trophy'
  | 'pin'
  | 'clock'
  | 'pause'
  | 'play'
  | 'mountain'
  | 'clipboard'
  | 'phone'
  | 'keyboard'
  | 'arrows-h'
  | 'arrows-v'
  | 'arrow-ne'
  | 'search'
  | 'globe'
  | 'move'
  | 'list'
  | 'sun'
  | 'moon'
  | 'sunrise'
  | 'sunset'
  | 'cloud-sun'
  | 'rain'
  | 'snow'
  | 'palette'
  // Align (#438)
  | 'align-left'
  | 'align-centre-x'
  | 'align-right'
  | 'align-top'
  | 'align-centre-z'
  | 'align-bottom'
  // Shared glyphs given their own (#438)
  | 'dishwasher'
  | 'bbq'
  | 'mailbox'
  | 'kitchen-island';

const PATHS: Record<PlotcraftIconName, ReactNode> = {
  wall: (
    <>
      <path d="M3 8l9 -4 9 4v8l-9 4 -9 -4z" />
      <path d="M3 8l9 4l9 -4" />
      <path d="M12 12v8" />
    </>
  ),
  window: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M12 4v16M4 12h16" />
    </>
  ),
  door: (
    <>
      <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17" />
      <path d="M3 21h18" />
      <circle cx="14.5" cy="13" r=".7" fill="currentColor" />
    </>
  ),
  'double-door': (
    <>
      <path d="M4 21V4a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v17" />
      <path d="M12 3v18M2 21h20" />
      <circle cx="10" cy="13" r=".7" fill="currentColor" />
      <circle cx="14" cy="13" r=".7" fill="currentColor" />
    </>
  ),
  'sliding-door': (
    <>
      <path d="M3 21V4h18v17M2 21h20" />
      <path d="M6 6h7v15M11 8h7v13" />
      <path d="M8 13h2M13 13h2" />
    </>
  ),
  archway: (
    <>
      <path d="M5 21V11a7 7 0 0 1 14 0v10" />
      <path d="M8 21V11.5a4 4 0 0 1 8 0V21" />
      <path d="M2 21h20" />
    </>
  ),
  'tall-window': (
    <>
      <rect x="7" y="2" width="10" height="20" rx="1" />
      <path d="M7 7h10" />
    </>
  ),
  'fixed-window': (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M7 15l4-4M12 15l2-2" />
    </>
  ),
  // Catalogue II (#1034)
  'french-door': (
    <>
      <path d="M4 21V4a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v17" />
      <path d="M12 3v18M2 21h20" />
      <rect x="6.5" y="5.5" width="3.5" height="10" rx=".5" />
      <rect x="14" y="5.5" width="3.5" height="10" rx=".5" />
    </>
  ),
  'glazed-door': (
    <>
      <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17" />
      <path d="M3 21h18" />
      <rect x="8.5" y="5.5" width="7" height="9" rx=".5" />
      <path d="M8.5 10h7" />
    </>
  ),
  'barn-door': (
    <>
      <path d="M2 4h20" />
      <path d="M7 6v15M17 6v15M7 6h10M7 21h10" />
      <path d="M7 8l10 11M7 19l10 -11" />
    </>
  ),
  'pocket-door': (
    <>
      <path d="M3 21V4h18v17M2 21h20" />
      <path d="M3 6h7v15" strokeDasharray="2 2" />
      <path d="M8 6h9v15" />
      <path d="M15 12v2" />
    </>
  ),
  'bifold-door': (
    <>
      <path d="M3 21V4h18v17M2 21h20" />
      <path d="M5 6l4 3v11l-4 -3zM9 9l4 -3v11l-4 3" />
    </>
  ),
  'garage-door': (
    <>
      <path d="M3 21V9l9 -5l9 5v12" />
      <path d="M6 21v-9h12v9M6 15h12M6 18h12" />
    </>
  ),
  'sidelight-door': (
    <>
      <path d="M3 21V3h18v18M2 21h20" />
      <path d="M8 3v18M16 3v18" />
      <path d="M5.5 6v9M18.5 6v9" />
      <circle cx="14" cy="13" r=".7" fill="currentColor" />
    </>
  ),
  'round-window': (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="5.5" />
      <path d="M12 6.5v11M6.5 12h11" />
    </>
  ),
  'casement-window': (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M12 4v16" />
      <path d="M4 4l5 8l-5 8M20 4l-5 8l5 8" strokeDasharray="2 2" />
    </>
  ),
  'arched-window': (
    <>
      <path d="M6 21V10a6 6 0 0 1 12 0v11z" />
      <path d="M12 4v17M6 12h12" />
    </>
  ),
  'strip-window': (
    <>
      <rect x="2" y="8" width="20" height="7" rx="1" />
      <path d="M8.5 8v7M15.5 8v7" />
      <path d="M2 19h20" />
    </>
  ),
  'shutter-window': (
    <>
      <rect x="8" y="5" width="8" height="14" rx="1" />
      <path d="M12 5v14M8 12h8" />
      <path d="M3 5h4v14H3zM17 5h4v14h-4z" />
      <path d="M3 9h4M3 13h4M17 9h4M17 13h4" />
    </>
  ),
  'sash-window': (
    <>
      <rect x="6" y="2" width="12" height="20" rx="1" />
      <path d="M6 11.5h12M6 13h12" />
      <path d="M12 2v9.5M12 13v9" />
    </>
  ),
  'slider-window': (
    <>
      <rect x="2" y="6" width="20" height="12" rx="1" />
      <path d="M13 6v12M11 6v12" />
      <path d="M8.5 11v2M15.5 11v2" />
    </>
  ),
  treadmill: (
    <>
      <path d="M3 18h14l4 -3" />
      <path d="M17 18l2 3M3 18v3" />
      <path d="M18 15V5h-4" />
      <circle cx="11" cy="5" r="1.6" />
      <path d="M11 7v5l-2 4M11 12l3 4M9 9h4" />
    </>
  ),
  'exercise-bike': (
    <>
      <circle cx="16.5" cy="15.5" r="3.5" />
      <path d="M5 21h15M7 21l2 -9h4M9 8h4M11 8v4M13 12l3.5 3.5" />
      <path d="M7 6h4l1 2" />
    </>
  ),
  'hot-tub': (
    <>
      <path d="M2 12h20v6a2 2 0 0 1 -2 2H4a2 2 0 0 1 -2 -2z" />
      <path d="M2 15h20" />
      <path d="M8 9c-1 -1.5 1 -2.5 0 -4M12 9c-1 -1.5 1 -2.5 0 -4M16 9c-1 -1.5 1 -2.5 0 -4" />
    </>
  ),
  'wall-bed': (
    <>
      <path d="M4 3h16v18M4 3v18" />
      <path d="M4 14h16M4 17h16" />
      <path d="M6 14v-2h4v2" />
      <path d="M7 17v4M17 17v4" />
    </>
  ),
  'grab-rail': (
    <>
      <path d="M3 4v16" />
      <path d="M3 9h3M3 15h3" />
      <path d="M6 9a3 3 0 0 1 3 -3h9a3 3 0 0 1 0 6H9" />
      <path d="M6 15h12" />
    </>
  ),
  'level-shower': (
    <>
      <path d="M2 21h20" />
      <path d="M17 21V5" />
      <path d="M6 3v4M4 7h4" />
      <path d="M5 10l-1 2M7 10l1 2M6 13v2" />
      <path d="M10 20.5h4" />
    </>
  ),
  'stair-lift': (
    <>
      <path d="M3 21h4v-4h4v-4h4v-4h4" />
      <path d="M4 15l14 -12" />
      <path d="M7 11h4v-4" />
      <path d="M7 11v2h5" />
    </>
  ),
  star: <path d="M12 3l2.7 5.6l6.1 .9l-4.4 4.3l1 6.1l-5.4 -2.9l-5.4 2.9l1 -6.1l-4.4 -4.3l6.1 -.9z" />,
  'star-filled': <path d="M12 3l2.7 5.6l6.1 .9l-4.4 4.3l1 6.1l-5.4 -2.9l-5.4 2.9l1 -6.1l-4.4 -4.3l6.1 -.9z" fill="currentColor" />,
  pipette: (
    <>
      <path d="M14 4l6 6" />
      <path d="M17 7l2.5 -2.5a1.5 1.5 0 0 0 -2 -2L15 5" />
      <path d="M15 6l-10 10l-1 4l4 -1l10 -10" />
    </>
  ),
  car: (
    <>
      <path d="M3 16v-3l2 -5h14l2 5v3z" />
      <path d="M5 13h14M8 8l-1 5M16 8l1 5" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  'wood-stove': (
    <>
      <path d="M14 3v6" />
      <rect x="5" y="9" width="14" height="10" rx="1.5" />
      <path d="M7 19v2M17 19v2" />
      <path d="M9 17c0 -1.5 1 -2.5 1 -4c1 .8 1.5 1.5 1.5 2.5c.7 -.4 1.5 -1.2 1.5 -2.5c1 1 2 2 2 4" />
    </>
  ),
  column: (
    <>
      <path d="M6 3h12M7 5h10M6 21h12M7 19h10" />
      <path d="M9 5v14M15 5v14M12 5v14" />
    </>
  ),
  screen: (
    <>
      <path d="M3 6l5 -2v15l-5 2zM8 4l4 2v15l-4 -2zM12 6l5 -2v15l-5 2zM17 4l4 2v15l-4 -2z" />
    </>
  ),
  floor: (
    <>
      <path d="M3 14l9 -5l9 5l-9 5z" />
      <path d="M7.5 11.5l9 5M16.5 11.5l-9 5" />
    </>
  ),
  stairs: (
    <>
      <path d="M3 20h4v-4h4v-4h4v-4h6" />
      <path d="M3 20v0M21 8v0" />
    </>
  ),
  roof: (
    <>
      <path d="M3 16l9 -10l9 10" />
      <path d="M5.5 16h13" />
    </>
  ),
  fireplace: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M4 9h16" />
      <path d="M9 19c0 -2 1 -3 1 -5c1 1 2 1 2 3c0 1 1 1.5 1 1.5s2 -1 2 -3.5c1 1.5 2 2 2 4" />
    </>
  ),
  plant: (
    <>
      <path d="M12 21v-7" />
      <path d="M12 14c-3 0 -5 -2 -5 -5c3 0 5 2 5 5z" />
      <path d="M12 14c3 0 5 -2 5 -5c-3 0 -5 2 -5 5z" />
      <path d="M12 11c0 -2 1 -4 3 -5" />
    </>
  ),
  light: (
    <>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M9 14a5 5 0 1 1 6 0c-1 1 -1 2 -1 3h-4c0 -1 0 -2 -1 -3z" />
    </>
  ),
  lamp: (
    <>
      <path d="M9 4h6l2 6H7z" />
      <path d="M12 10v8" />
      <path d="M8 20h8" />
    </>
  ),
  chair: (
    <>
      <path d="M6 11V5a1 1 0 0 1 1 -1h10a1 1 0 0 1 1 1v6" />
      <path d="M5 11h14v3H5z" />
      <path d="M7 14v6M17 14v6" />
    </>
  ),
  brick: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1" />
      <path d="M3 10h18M3 14h18M9 5v5M15 10v4M9 14v5" />
    </>
  ),
  build: (
    <>
      <path d="M14 4l6 6l-9 9H5v-6z" />
      <path d="M13 7l4 4" />
    </>
  ),
  buy: (
    <>
      <path d="M5 7h14l-1.5 11H6.5z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </>
  ),
  live: (
    <path d="M12 21c-5 -3 -8 -7 -8 -11a4 4 0 0 1 8 -1a4 4 0 0 1 8 1c0 4 -3 8 -8 11z" />
  ),
  sparkle: (
    <>
      <path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8 -4.6L6 9l4.2 -1.4z" />
      <path d="M19 16l.8 1.8L21 19l-1.2 .6L19 22l-.8 -2.4L17 19l1.2 -.6z" />
    </>
  ),
  undo: (
    <>
      <path d="M4 8h11a5 5 0 0 1 5 5v0a5 5 0 0 1 -5 5h-7" />
      <path d="M4 8l4 -4M4 8l4 4" />
    </>
  ),
  rotate: (
    <>
      <path d="M4 12a8 8 0 1 1 2.4 5.7" />
      <path d="M4 18v-5h5" />
    </>
  ),
  fastfwd: (
    <>
      <path d="M4 6l7 6l-7 6z" />
      <path d="M13 6l7 6l-7 6z" />
    </>
  ),
  magnify: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.3 -4.3" />
      <path d="M9 11h4M11 9v4" />
    </>
  ),
  demolish: (
    <>
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V5h6v3" />
      <path d="M10 12v5M14 12v5" />
    </>
  ),
  plusminus: (
    <>
      <path d="M5 9h6M8 6v6" />
      <path d="M14 15h5" />
    </>
  ),
  plus: <path d="M5 12h14M12 5v14" />,
  chevL: <path d="M14 7l-5 5l5 5" />,
  chevR: <path d="M10 7l5 5l-5 5" />,
  arrowL: <path d="M15 6l-6 6l6 6" />,
  arrowR: <path d="M9 6l6 6l-6 6" />,
  arrowU: <path d="M6 15l6 -6l6 6" />,
  arrowD: <path d="M6 9l6 6l6 -6" />,

  // ---- local additions (same 1.5px stroke language) ----
  bed: (
    <>
      <path d="M3 18v-8a1 1 0 0 1 1 -1h7v6h10v3" />
      <path d="M3 14h18" />
      <path d="M21 18v-2" />
      <circle cx="6.5" cy="11.5" r="1.2" />
    </>
  ),
  bath: (
    <>
      <path d="M3 12h18v3a3 3 0 0 1 -3 3H6a3 3 0 0 1 -3 -3z" />
      <path d="M5 12V7a2 2 0 0 1 4 0v1" />
      <path d="M4 19l-1 2M20 19l1 2" />
    </>
  ),
  table: (
    <>
      <path d="M3 9h18" />
      <path d="M5 9v10M19 9v10" />
      <path d="M3 9l2 -3h14l2 3" />
    </>
  ),
  mirror: (
    <>
      <path d="M12 4v16" />
      <path d="M9 8l-4 4l4 4" />
      <path d="M15 8l4 4l-4 4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15.5" r="1.2" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 0 1 7 -2.6" />
      <circle cx="12" cy="15.5" r="1.2" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="1.5" />
      <path d="M4 16V5a1 1 0 0 1 1 -1h11" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  box: (
    <>
      <path d="M3 7l9 -4l9 4v10l-9 4l-9 -4z" />
      <path d="M3 7l9 4l9 -4M12 11v10" />
    </>
  ),
  ruler: (
    <>
      <path d="M4 15l11 -11l5 5l-11 11z" />
      <path d="M7 12l1.5 1.5M10 9l1.5 1.5M13 6l1.5 1.5" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M10 9h3a1.5 1.5 0 0 1 0 3h-3v3h4" />
    </>
  ),
  save: (
    <>
      <path d="M5 4h11l4 4v11a1 1 0 0 1 -1 1H5a1 1 0 0 1 -1 -1V5a1 1 0 0 1 1 -1z" />
      <path d="M8 4v5h7V4" />
      <rect x="8" y="13" width="8" height="7" />
    </>
  ),
  home: (
    <>
      <path d="M4 11l8 -7l8 7" />
      <path d="M6 10v9h12v-9" />
      <path d="M10 19v-5h4v5" />
    </>
  ),
  panels: (
    <>
      <rect x="3" y="4" width="6" height="16" rx="1.5" />
      <rect x="11" y="4" width="10" height="7" rx="1.5" />
      <rect x="11" y="13" width="10" height="7" rx="1.5" />
    </>
  ),

  // ---- furniture-specific glyphs ----
  sofa: (
    <>
      <path d="M3 14v3M21 14v3" />
      <path d="M4 14a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v3H4z" />
      <path d="M6 12V8a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v4" />
      <path d="M5 17v2M19 17v2" />
    </>
  ),
  armchair: (
    <>
      <path d="M6 14V8a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v6" />
      <path d="M5 14h14v3H5z" />
      <path d="M6 17v2M18 17v2" />
      <path d="M5 14a2 2 0 0 1 -2 -2v-1M19 14a2 2 0 0 0 2 -2v-1" />
    </>
  ),
  bench: (
    <>
      <path d="M3 11h18v3H3z" />
      <path d="M5 14v6M19 14v6" />
      <path d="M3 17h18" />
    </>
  ),
  desk: (
    <>
      <path d="M3 9h18" />
      <path d="M3 9l1 -2h16l1 2" />
      <path d="M5 9v11" />
      <path d="M19 9v11" />
      <path d="M5 13h6" />
      <path d="M5 17h6" />
    </>
  ),
  dresser: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="1" />
      <path d="M4 10h16M4 15h16" />
      <path d="M10 7.5h4M10 12.5h4M10 17.5h4" />
    </>
  ),
  nightstand: (
    <>
      <rect x="6" y="7" width="12" height="13" rx="1" />
      <path d="M6 12h12" />
      <path d="M10 9.5h4M11 15.5h2" />
    </>
  ),
  wardrobe: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1" />
      <path d="M12 3v18" />
      <circle cx="10.5" cy="12" r=".6" fill="currentColor" />
      <circle cx="13.5" cy="12" r=".6" fill="currentColor" />
    </>
  ),
  bookshelf: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <path d="M4 8h16M4 13h16M4 18h16" />
      <path d="M7 4v3M9 4v3M11 4v3M13 4v3" />
      <path d="M7 9v3M9 9v3M14 9v3M16 9v3" />
    </>
  ),
  cabinet: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1" />
      <path d="M12 4v16" />
      <path d="M4 12h16" />
      <circle cx="10.5" cy="8" r=".6" fill="currentColor" />
      <circle cx="13.5" cy="8" r=".6" fill="currentColor" />
      <circle cx="10.5" cy="16" r=".6" fill="currentColor" />
      <circle cx="13.5" cy="16" r=".6" fill="currentColor" />
    </>
  ),
  stove: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M4 12h16" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="16" cy="8" r="1.5" />
      <path d="M7 15h3M14 15h3" />
      <path d="M7 18h10" />
    </>
  ),
  washer: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M4 7h16" />
      <circle cx="12" cy="14" r="4.5" />
      <path d="M7 5h2" />
    </>
  ),
  microwave: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="1.5" />
      <rect x="5.5" y="8.5" width="9" height="7" rx=".5" />
      <path d="M17.5 9h1M17.5 12h1M17.5 15h1" />
    </>
  ),
  fan: (
    <>
      <circle cx="12" cy="12" r="1.6" />
      <path d="M12 10.4c-1-3 0-6 2.5-6.5s2 3-2.5 6.5z" />
      <path d="M13.4 12.8c3.1-.6 5.8 1 5.6 3.5s-3.3 1.4-5.6-3.5z" />
      <path d="M10.6 12.8c-2.1 2.3-5.2 2.9-6.2.6s2.6-2.5 6.2-.6z" />
    </>
  ),
  stool: (
    <>
      <ellipse cx="12" cy="5" rx="5" ry="1.8" />
      <path d="M12 7v12" />
      <path d="M8.5 14h7" />
      <path d="M8 20h8" />
    </>
  ),
  fridge: (
    <>
      <rect x="6" y="3" width="12" height="18" rx="1.5" />
      <path d="M6 9h12" />
      <path d="M9 5.5v2" />
      <path d="M9 12v3" />
    </>
  ),
  sink: (
    <>
      <path d="M3 12h18v3a3 3 0 0 1 -3 3H6a3 3 0 0 1 -3 -3z" />
      <path d="M12 5v5" />
      <path d="M10 5h4" />
      <circle cx="12" cy="14.5" r=".7" fill="currentColor" />
    </>
  ),
  toilet: (
    <>
      <path d="M7 4h10v6H7z" />
      <path d="M6 10h12l-1.5 6h-9z" />
      <path d="M9 16v3M15 16v3" />
      <path d="M9 19h6" />
    </>
  ),
  shower: (
    <>
      <path d="M5 6h14l-2 5H7z" />
      <path d="M12 4v2" />
      <path d="M9 14l-1 2M12 14l-1 2M15 14l-1 2" />
      <path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2" />
    </>
  ),
  tv: (
    <>
      <rect x="3" y="5" width="18" height="11" rx="1.5" />
      <path d="M9 20h6" />
      <path d="M12 16v4" />
      <path d="M7 9h6" />
    </>
  ),
  computer: (
    <>
      <rect x="3" y="4" width="18" height="11" rx="1.5" />
      <path d="M9 20h6" />
      <path d="M10 15v5M14 15v5" />
      <path d="M6 7h5" />
    </>
  ),
  router: (
    <>
      <rect x="3" y="12" width="18" height="6" rx="1.5" />
      <circle cx="7" cy="15" r=".6" fill="currentColor" />
      <circle cx="10" cy="15" r=".6" fill="currentColor" />
      <path d="M8 12V8M14 12V6M18 12V9" />
    </>
  ),
  wifi: (
    <>
      <path d="M4 10a14 14 0 0 1 16 0" />
      <path d="M7 13a9 9 0 0 1 10 0" />
      <path d="M10 16a4 4 0 0 1 4 0" />
      <circle cx="12" cy="19" r=".9" fill="currentColor" />
    </>
  ),
  cctv: (
    <>
      <path d="M3 6h12l3 3v3H3z" />
      <path d="M6 12v3a2 2 0 0 0 2 2h4" />
      <path d="M9 17v3" />
      <circle cx="6" cy="9" r="1" />
    </>
  ),
  painting: (
    <>
      <rect x="4" y="4" width="16" height="14" rx="1" />
      <path d="M6 14l4 -5l3 4l2 -2l3 4" />
      <circle cx="9" cy="8" r="1" />
      <path d="M10 21h4" />
    </>
  ),
  rug: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="3" />
      <path d="M3 10h18M3 14h18" />
      <path d="M7 6v12M17 6v12" />
    </>
  ),
  vase: (
    <>
      <path d="M9 4h6" />
      <path d="M10 4v3a3 3 0 0 0 -3 3v7a3 3 0 0 0 3 3h4a3 3 0 0 0 3 -3v-7a3 3 0 0 0 -3 -3v-3" />
      <path d="M12 11c-1 -1.5 0 -3 1 -3" />
    </>
  ),
  tree: (
    <>
      <path d="M12 21v-5" />
      <path d="M7 13a5 5 0 0 1 3 -8a5 5 0 0 1 7 0a4 4 0 0 1 -2 7" />
      <path d="M7 13a3 3 0 1 0 1 5h7a3 3 0 0 0 2 -5" />
    </>
  ),
  fence: (
    <>
      <path d="M3 10h18M3 14h18" />
      <path d="M5 6v15l1 -1V7zM10 6v15l1 -1V7zM15 6v15l1 -1V7zM20 6v15l-1 -1V7z" />
    </>
  ),
  pool: (
    <>
      <ellipse cx="12" cy="13" rx="9" ry="5" />
      <path d="M5 11c1 -1 2 -1 3 0s2 1 3 0s2 -1 3 0s2 1 3 0s2 -1 2 0" />
      <path d="M5 15c1 -1 2 -1 3 0s2 1 3 0s2 -1 3 0s2 1 3 0s2 -1 2 0" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="6" r="2.4" />
      <path d="M8 21v-6a4 4 0 0 1 8 0v6" />
      <path d="M10 21v-4M14 21v-4" />
    </>
  ),
  minimap: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <rect x="13" y="13" width="6" height="6" rx="1" />
      <path d="M7 7l4 4M7 11l2-2" />
    </>
  ),
  grid: (
    <>
      <path d="M3 3h18v18H3z" />
      <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
    </>
  ),
  sound: (
    <>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a4 4 0 0 1 0 7" />
      <path d="M18 5a8 8 0 0 1 0 14" />
    </>
  ),
  vibrate: (
    <>
      <rect x="8" y="4" width="8" height="16" rx="1.5" />
      <path d="M5 8v8M19 8v8M2.5 10v4M21.5 10v4" />
    </>
  ),
  vision: (
    <>
      <path d="M5 4l8 7l-8 7z" />
      <path d="M13 11h6M13 7l5 -1M13 15l5 1" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12s3.5 -6.5 9.5 -6.5s9.5 6.5 9.5 6.5s-3.5 6.5 -9.5 6.5s-9.5 -6.5 -9.5 -6.5z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  tag: (
    <>
      <path d="M3 12V4a1 1 0 0 1 1 -1h8l9 9l-9 9z" />
      <circle cx="8" cy="8" r="1.5" />
    </>
  ),
  magnet: (
    <>
      <path d="M6 4v8a6 6 0 0 0 12 0V4" />
      <path d="M6 4h3v8a3 3 0 0 0 6 0V4h3" />
      <path d="M6 8h3M15 8h3" />
    </>
  ),
  warn: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 17v.5" />
    </>
  ),
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.66 0l3 -3a4 4 0 0 0 -5.66 -5.66l-1 1" />
      <path d="M14 10a4 4 0 0 0 -5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1 -1" />
    </>
  ),
  // Catalogue II (#1032)
  'bunk-bed': (
    <>
      <path d="M4 3v18M20 3v18" />
      <path d="M4 9h16M4 17h16" />
      <path d="M8 9v-2.5h4v2.5M8 17v-2.5h4v2.5" />
    </>
  ),
  'coat-stand': (
    <>
      <path d="M12 4v15" />
      <path d="M8 21l4 -2l4 2" />
      <path d="M12 6l-3.5 2.5M12 6l3.5 2.5" />
      <circle cx="12" cy="3.5" r="1" />
    </>
  ),
  // ---- drawer panels (#438) ----
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  camera: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="1.5" />
      <path d="M8 7l1.5 -3h5L16 7" />
      <circle cx="12" cy="13.5" r="3.5" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11" />
      <path d="M7 10l5 5l5 -5" />
      <path d="M4 20h16" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V5" />
      <path d="M7 10l5 -5l5 5" />
      <path d="M4 20h16" />
    </>
  ),
  folder: (
    <path d="M3 7a1 1 0 0 1 1 -1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1 -1 1H4a1 1 0 0 1 -1 -1z" />
  ),
  printer: (
    <>
      <path d="M7 9V4h10v5" />
      <path d="M7 17H4.5a1.5 1.5 0 0 1 -1.5 -1.5v-5a1.5 1.5 0 0 1 1.5 -1.5h15a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1 -1.5 1.5H17" />
      <path d="M7 14h10v7H7z" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 20v-6M12 20V6M17 20v-10" />
    </>
  ),
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <circle cx="8.5" cy="8.5" r=".9" fill="currentColor" />
      <circle cx="15.5" cy="8.5" r=".9" fill="currentColor" />
      <circle cx="12" cy="12" r=".9" fill="currentColor" />
      <circle cx="8.5" cy="15.5" r=".9" fill="currentColor" />
      <circle cx="15.5" cy="15.5" r=".9" fill="currentColor" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="2.5" />
      <circle cx="12" cy="12" r="6" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2 -2.2M16.2 7.8l2.2 -2.2" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1 -8 0z" />
      <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1 -3 4" />
      <path d="M12 13v4M9.5 17h5M8 20h8" />
    </>
  ),
  pin: (
    <>
      <path d="M9 3h6l-1 6l3 3v2H7v-2l3 -3z" />
      <path d="M12 14v7" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  pause: <path d="M9 6v12M15 6v12" />,
  play: <path d="M7 5l11 7l-11 7z" />,
  mountain: (
    <>
      <path d="M3 19l6 -10l4 6l2 -3l6 7z" />
      <path d="M7.3 12l1.7 1l1.6 -1" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="5" width="14" height="16" rx="1.5" />
      <path d="M9 3h6v3H9z" />
      <path d="M9 11h6M9 15h4" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="1.5" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" />
    </>
  ),
  'arrows-h': (
    <>
      <path d="M4 12h16" />
      <path d="M7 9l-3 3l3 3M17 9l3 3l-3 3" />
    </>
  ),
  'arrows-v': (
    <>
      <path d="M12 4v16" />
      <path d="M9 7l3 -3l3 3M9 17l3 3l3 -3" />
    </>
  ),
  'arrow-ne': (
    <>
      <path d="M7 17L17 7" />
      <path d="M9 7h8v8" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.3 -4.3" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1 -3.5 8.5c-2.3 -2.4 -3.5 -5.2 -3.5 -8.5s1.2 -6.1 3.5 -8.5z" />
    </>
  ),
  move: (
    <>
      <path d="M12 3v18M3 12h18" />
      <path d="M9 6l3 -3l3 3M9 18l3 3l3 -3M6 9l-3 3l3 3M18 9l3 3l-3 3" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="5" cy="6" r=".8" fill="currentColor" />
      <circle cx="5" cy="12" r=".8" fill="currentColor" />
      <circle cx="5" cy="18" r=".8" fill="currentColor" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4 -1.4M17.3 6.7l1.4 -1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  sunrise: (
    <>
      <path d="M3 18h18M7 18a5 5 0 0 1 10 0" />
      <path d="M12 3v6M9.5 5.5L12 3l2.5 2.5" />
      <path d="M4.5 13l1.5 1M19.5 13l-1.5 1" />
    </>
  ),
  sunset: (
    <>
      <path d="M3 18h18M7 18a5 5 0 0 1 10 0" />
      <path d="M12 3v6M9.5 6.5L12 9l2.5 -2.5" />
      <path d="M4.5 13l1.5 1M19.5 13l-1.5 1" />
    </>
  ),
  'cloud-sun': (
    <>
      <circle cx="8" cy="8" r="2.5" />
      <path d="M8 3v1M3 8h1M4.5 4.5l.7 .7M11.5 4.5l-.7 .7" />
      <path d="M8 20h9a3.5 3.5 0 0 0 0 -7a5 5 0 0 0 -9.4 1.4A2.8 2.8 0 0 0 8 20z" />
    </>
  ),
  rain: (
    <>
      <path d="M7 14h10a3.5 3.5 0 0 0 0 -7a5 5 0 0 0 -9.4 1.4A2.8 2.8 0 0 0 7 14z" />
      <path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3" />
    </>
  ),
  snow: (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6 -9" />
      <path d="M10 4.5l2 1.5l2 -1.5M10 19.5l2 -1.5l2 1.5" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8 -.8 1.8 -1.7c0 -1.2 -1 -1.6 -1 -2.6c0 -.9 .7 -1.7 1.7 -1.7H17a4 4 0 0 0 4 -4c0 -4.4 -4 -8 -9 -8z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7" r="1" />
      <circle cx="14.5" cy="7" r="1" />
    </>
  ),
  'align-left': (
    <>
      <path d="M4 4v16" />
      <rect x="7" y="6" width="12" height="4" rx="1" />
      <rect x="7" y="14" width="8" height="4" rx="1" />
    </>
  ),
  'align-centre-x': (
    <>
      <path d="M12 3v18" />
      <rect x="5" y="6" width="14" height="4" rx="1" />
      <rect x="7" y="14" width="10" height="4" rx="1" />
    </>
  ),
  'align-right': (
    <>
      <path d="M20 4v16" />
      <rect x="5" y="6" width="12" height="4" rx="1" />
      <rect x="9" y="14" width="8" height="4" rx="1" />
    </>
  ),
  'align-top': (
    <>
      <path d="M4 4h16" />
      <rect x="6" y="7" width="4" height="12" rx="1" />
      <rect x="14" y="7" width="4" height="8" rx="1" />
    </>
  ),
  'align-centre-z': (
    <>
      <path d="M3 12h18" />
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="7" width="4" height="10" rx="1" />
    </>
  ),
  'align-bottom': (
    <>
      <path d="M4 20h16" />
      <rect x="6" y="5" width="4" height="12" rx="1" />
      <rect x="14" y="9" width="4" height="8" rx="1" />
    </>
  ),
  dishwasher: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M4 7h16M7 5h2" />
      <path d="M7 11h10" />
      <path d="M8.5 13.5v4.5M12 13.5v4.5M15.5 13.5v4.5" />
    </>
  ),
  bbq: (
    <>
      <path d="M4 10h16a8 6 0 0 1 -16 0z" />
      <path d="M9 15.5l-2 5.5M15 15.5l2 5.5M12 16v5" />
      <path d="M9 3c-.8 1 .8 2 0 3.5M13 3c-.8 1 .8 2 0 3.5" />
    </>
  ),
  mailbox: (
    <>
      <path d="M7 6h10a4 4 0 0 1 4 4v5H3v-5a4 4 0 0 1 4 -4z" />
      <path d="M7 6a4 4 0 0 1 4 4v5" />
      <path d="M15 11V3h3v2h-3" />
      <path d="M8 15v6" />
    </>
  ),
  'kitchen-island': (
    <>
      <path d="M3 8h18" />
      <path d="M4 8v7h16V8" />
      <path d="M4 11.5h16" />
      <path d="M8 18v3M16 18v3M6.5 18h3M14.5 18h3" />
    </>
  ),
};

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: PlotcraftIconName;
  size?: number;
}

export function Icon({ name, size = 24, ...props }: IconProps): JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {PATHS[name]}
    </svg>
  );
}

/**
 * An icon set in a line of text, where the drawer panels had an emoji (#438):
 * one em tall (never under 14px, so small text can't thin it out), on the text's baseline, in the text's colour (so it keeps the
 * text's contrast in every state), with a gap before the label. Decorative:
 * the label next to it carries the name.
 */
export function InlineIcon({ name, size, style, gap = true, ...props }: Omit<IconProps, 'size'> & { size?: number | undefined; gap?: boolean }): JSX.Element {
  return (
    <Icon
      name={name}
      size={size ?? 16}
      style={{
        display: 'inline-block',
        flexShrink: 0,
        verticalAlign: '-0.2em',
        width: size === undefined ? 'max(14px, 1.15em)' : size,
        height: size === undefined ? 'max(14px, 1.15em)' : size,
        ...(gap ? { marginInlineEnd: '0.35em' } : {}),
        ...style,
      }}
      {...props}
    />
  );
}

/**
 * Map a furniture catalog `type` (and an optional category fallback) to a
 * PlotCraft icon. Shared by the catalog tiles, the item-edit popover, and
 * the in-world hover tooltip so the same item always reads as the same glyph.
 */
const STYLE_TO_ICON: Record<string, PlotcraftIconName> = {
  double: 'double-door', sliding: 'sliding-door', arch: 'archway', tall: 'tall-window', fixed: 'fixed-window',
  // Catalogue II (#1034)
  french: 'french-door', glazed: 'glazed-door', barn: 'barn-door', pocket: 'pocket-door', bifold: 'bifold-door',
  garage: 'garage-door', sidelights: 'sidelight-door',
  round: 'round-window', casement: 'casement-window', arched: 'arched-window', strip: 'strip-window', shuttered: 'shutter-window',
  // #621
  sash: 'sash-window', slider: 'slider-window',
};

const TYPE_TO_ICON: Record<string, PlotcraftIconName> = {
  // seating
  chair: 'chair', 'dining-chair': 'chair', armchair: 'armchair',
  sofa: 'sofa', bench: 'bench', 'bar-stool': 'stool',
  // tables
  table: 'table', 'dining-table': 'table', 'coffee-table': 'table',
  'side-table': 'table', desk: 'desk',
  // bedroom
  bed: 'bed', dresser: 'dresser', nightstand: 'nightstand', wardrobe: 'wardrobe',
  // storage
  bookshelf: 'bookshelf', cabinet: 'cabinet',
  // kitchen
  stove: 'stove', fridge: 'fridge', dishwasher: 'dishwasher',
  'kitchen-sink': 'sink', counter: 'table', microwave: 'microwave',
  // bathroom
  toilet: 'toilet', bathtub: 'bath', shower: 'shower', 'bathroom-sink': 'sink', washer: 'washer',
  // electronics
  tv: 'tv', computer: 'computer', lamp: 'lamp', 'floor-lamp': 'light', 'ceiling-fan': 'fan',
  router: 'router', wifi: 'wifi', cctv: 'cctv', 'security-camera': 'vision',
  // decor
  plant: 'plant', flowerpot: 'vase', vase: 'vase',
  painting: 'painting', mirror: 'mirror', rug: 'rug',
  curtains: 'window', 'pendant-light': 'light', 'wall-shelf': 'box',
  'wall-clock': 'target', candles: 'sparkle', books: 'box',
  // outdoor
  tree: 'tree', 'pine-tree': 'tree', bush: 'plant', hedge: 'fence',
  flowerbed: 'plant', tulips: 'plant', sunflower: 'sparkle', 'rose-bush': 'plant',
  fence: 'fence', pool: 'pool', pond: 'pool',
  bbq: 'bbq', mailbox: 'mailbox', birdbath: 'bath',
  lamppost: 'light', 'stepping-stone': 'floor',
  'garden-bench': 'bench', 'picnic-table': 'table',
  // people
  person: 'person', pet: 'live',
  // structure
  door: 'door', window: 'window', stairs: 'stairs',
  // Catalogue II (#1031)
  'office-chair': 'chair', 'rocking-chair': 'chair', recliner: 'armchair', loveseat: 'sofa',
  'corner-sofa': 'sofa', 'chaise-longue': 'sofa', ottoman: 'stool', 'bean-bag': 'armchair',
  'high-chair': 'chair', 'dining-bench': 'bench',
  'round-dining-table': 'table', 'bistro-table': 'table', 'console-table': 'table',
  'farmhouse-table': 'table', 'glass-coffee-table': 'table', 'bar-table': 'table',
  // Catalogue II (#1032): bedroom and storage
  'single-bed': 'bed', 'bunk-bed': 'bunk-bed', cot: 'bed', 'day-bed': 'sofa',
  'vanity-table': 'mirror', 'chest-of-drawers': 'dresser', 'blanket-box': 'box',
  'coat-stand': 'coat-stand', 'shoe-cabinet': 'cabinet', sideboard: 'dresser',
  'display-cabinet': 'cabinet', 'filing-cabinet': 'nightstand', 'cube-shelving': 'grid',
  'ladder-shelf': 'bookshelf', 'wine-rack': 'grid', 'toy-box': 'box',
  // Catalogue II (#1033): kitchen, bathroom and utility
  'kitchen-island': 'kitchen-island', 'cooker-hood': 'fan', 'wall-cupboard': 'cabinet', 'oven-tower': 'microwave',
  'american-fridge': 'fridge', 'corner-counter': 'table', 'double-vanity': 'sink', 'freestanding-bath': 'bath',
  'corner-shower': 'shower', 'towel-rail': 'panels', 'mirror-cabinet': 'mirror', 'tumble-dryer': 'washer',
  'laundry-basket': 'box', radiator: 'panels', boiler: 'fireplace', 'ironing-board': 'table',
  // Catalogue II (#1035)
  chandelier: 'light', 'wall-light': 'lamp', 'arc-floor-lamp': 'lamp',
  'upright-piano': 'sound', aquarium: 'pool', 'hifi-speakers': 'sound',
  cactus: 'plant', 'indoor-palm': 'plant',
  'sun-lounger': 'bench', parasol: 'roof', hammock: 'bench', 'swing-set': 'live',
  trampoline: 'target', 'garden-shed': 'home', 'vegetable-patch': 'plant', 'fire-pit': 'fireplace',
  // Catalogue II (#1034)
  fireplace: 'fireplace', 'wood-stove': 'wood-stove', column: 'column', 'room-divider': 'screen',
  // #621
  treadmill: 'treadmill', 'exercise-bike': 'exercise-bike', 'hot-tub': 'hot-tub', car: 'car',
  // The electrical layer (#1112)
  socket: 'target', 'double-socket': 'target', 'light-switch': 'panels', 'ceiling-light': 'light',
  // #1114
  'wall-bed': 'wall-bed', 'grab-rail': 'grab-rail', 'level-access-shower': 'level-shower', 'stair-lift': 'stair-lift',
  // #1123: the pet's things
  'pet-bed': 'bed', 'pet-bowl': 'live', 'cat-tree': 'live', 'pet-flap': 'door',
  // #1121: seasonal pieces
  'spring-flowers': 'plant', 'string-lights': 'sparkle', pumpkin: 'target', wreath: 'plant', snowman: 'snow',
};

/**
 * One glyph per catalogue category (#438), the only table: the drawer's
 * category rail, Statistics, the HUD build tools and the fallback for an
 * item type without a glyph of its own all read it.
 */
const CATEGORY_TO_ICON: Record<string, PlotcraftIconName> = {
  seating: 'chair', tables: 'table', bedroom: 'bed', storage: 'bookshelf', kitchen: 'stove', bathroom: 'bath',
  electronics: 'tv', security: 'cctv', decor: 'plant', outdoor: 'tree', people: 'person', structure: 'stairs',
};

/** A catalogue category's glyph; an unknown (or inherited) key gets the box. */
export function iconForCategory(category: string): PlotcraftIconName {
  return (Object.hasOwn(CATEGORY_TO_ICON, category) ? CATEGORY_TO_ICON[category] : undefined) ?? 'box';
}

export function iconForItem(type: string, category?: string, openingStyle?: string): PlotcraftIconName {
  // A door or window type has its own glyph (#922).
  if (openingStyle !== undefined && Object.hasOwn(STYLE_TO_ICON, openingStyle) && (type === 'door' || type === 'window')) {
    const styled = STYLE_TO_ICON[openingStyle];
    if (styled) return styled;
  }
  // Own-property lookups only: `type` comes from saved/imported layouts, so a
  // crafted "constructor"/"toString" would otherwise resolve an inherited
  // Object.prototype member and render a blank glyph instead of the fallback (#122).
  return (
    (Object.hasOwn(TYPE_TO_ICON, type) ? TYPE_TO_ICON[type] : undefined) ??
    (category !== undefined ? iconForCategory(category) : 'box')
  );
}
