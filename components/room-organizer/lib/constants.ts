import type { CatalogItem, CategoryMeta, FloorLayout, RoofSpec, RoofStyle, RoomLayout } from './types';

// Defined beside the error screens' light helpers (#584).
export { STORAGE_KEY } from './saved-house';
export const AUTOSAVE_DEBOUNCE_MS = 1500;
export const GRID_SIZE_METERS = 0.5;
export const DEFAULT_BUDGET = 25_000;

export const CURRENCY_SYMBOL = '$';

export const MAX_FLOORS = 4;

/**
 * Camera vision-cone fallbacks for an item that carries `hasVisionCone` but no
 * explicit range or field of view (the schema allows both to be absent). The
 * 3D cone, the 2D plan and the vector exports must agree on them (#401).
 */
export const DEFAULT_VISION_RANGE_M = 7;
export const DEFAULT_VISION_FOV_DEG = 70;

/** The roof every new layout starts with. */
export const DEFAULT_ROOF: Required<Pick<RoofSpec, 'style' | 'color'>> = { style: 'gable', color: '#5d3a23' };

/**
 * The colour a roof renders in when it has no colour of its own — shared by
 * the roof builder, the Roof panel's picker, and the Roof It achievement so
 * they all agree on what a colourless roof looks like.
 */
export const ROOF_STYLE_DEFAULT_COLORS: Readonly<Record<RoofStyle, string>> = {
  none: '#90a4ae',
  flat: '#546e7a',
  gable: '#8d6e63',
  hipped: '#a1887f',
};

/**
 * Upper bound (metres) for a room's width/height. The editor UI tops out at
 * 20m; this generous defensive cap keeps ingested/corrupt layouts from feeding
 * absurd or non-positive dimensions into PlaneGeometry, texture fitting, and
 * collision math while still accepting any realistic custom layout.
 */
export const MAX_ROOM_DIMENSION = 100;
/** The house sides Room settings' Width and Depth fields take, metres (also a plan's house size, #726). */
export const ROOM_INPUT_MIN = 2;
export const ROOM_INPUT_MAX = 20;
// Item dims from external data (share URLs, imports) need a cap too: a
// width of 1e12 passes a bare positivity check and destroys the scene scale
// (camera framing, collision math, shadow map) (#121).
export const MAX_ITEM_DIMENSION = 50;

/** How far a bracketed security camera stands off the wall, in metres. */
export const CAMERA_BRACKET_ARM = 0.22;

/**
 * The single window-sill datum, in metres from the floor. Consumed by the
 * exterior wall cut, the interior wall cut, AND the window mesh builder —
 * these three used to disagree (cut at 1.0, mesh at 0.9), leaving a 10 cm
 * see-through slit above every default window (#212). Per-window sill
 * heights (#204) should override this default, not fork it again.
 */
export const WINDOW_SILL_HEIGHT = 0.9;

/**
 * Default tracing-image strength when a layout has no explicit
 * `floorPlanOpacity`. One constant for BOTH renderers: the 3D floor, the 2D
 * plan/blueprint, and the settings panel used to disagree (2D painted at
 * full strength), so the same save read differently per view (#218).
 */
export const DEFAULT_FLOOR_PLAN_OPACITY = 0.5;

/** Labels are English; shown through `categoryLabel(key)` (`lib/i18n/names.ts`, #1041). */
export const CATEGORIES: readonly CategoryMeta[] = [
  { key: 'seating', label: 'Seating', icon: '🪑' },
  { key: 'tables', label: 'Tables', icon: '🟫' },
  { key: 'bedroom', label: 'Bedroom', icon: '🛏️' },
  { key: 'storage', label: 'Storage', icon: '📚' },
  { key: 'kitchen', label: 'Kitchen', icon: '🍳' },
  { key: 'bathroom', label: 'Bathroom', icon: '🛁' },
  { key: 'electronics', label: 'Electronics', icon: '📺' },
  { key: 'security', label: 'Security', icon: '🎥' },
  { key: 'decor', label: 'Decor', icon: '🪴' },
  { key: 'outdoor', label: 'Outdoor', icon: '🌳' },
  { key: 'people', label: 'People', icon: '🧍' },
  { key: 'structure', label: 'Structure', icon: '🪜' },
] as const;

/**
 * Names and variant names are English and saved as they are; a placed
 * item's shown name comes from `itemLabel` (`lib/i18n/names.ts`, #1041).
 */
export const FURNITURE_CATALOG = [
  // Seating
  { type: 'chair', category: 'seating', name: 'Chair', width: 0.5, depth: 0.5, height: 0.8, color: '#8B4513', icon: '🪑', price: 75 },
  { type: 'dining-chair', category: 'seating', name: 'Dining Chair', width: 0.45, depth: 0.45, height: 0.9, color: '#5D4037', icon: '🪑', price: 95 },
  {
    type: 'armchair', category: 'seating', name: 'Armchair', width: 0.9, depth: 0.9, height: 0.85, color: '#6D4C41', icon: '💺', price: 280,
    variants: [{ name: 'Tan', color: '#6D4C41' }, { name: 'Dove grey', color: '#78909C' }, { name: 'Mustard', color: '#C9A227' }],
  },
  {
    type: 'sofa', category: 'seating', name: 'Sofa', width: 2.0, depth: 0.9, height: 0.8, color: '#4A5568', icon: '🛋️', price: 650,
    variants: [{ name: 'Slate', color: '#4A5568' }, { name: 'Sand', color: '#C8B49A' }, { name: 'Forest', color: '#2E5E4E' }, { name: 'Rust', color: '#A0522D' }],
  },
  { type: 'bench', category: 'seating', name: 'Bench', width: 1.4, depth: 0.4, height: 0.45, color: '#795548', icon: '🪵', price: 150 },
  {
    type: 'bar-stool', category: 'seating', name: 'Bar Stool', width: 0.4, depth: 0.4, height: 0.75, color: '#37474F', icon: '🪑', price: 85,
    variants: [{ name: 'Charcoal', color: '#37474F' }, { name: 'Oak', color: '#B5895A' }, { name: 'Red', color: '#B23A3A' }],
  },

  // Tables
  { type: 'table', category: 'tables', name: 'Table', width: 1.5, depth: 0.8, height: 0.75, color: '#CD853F', icon: '🟫', price: 220 },
  { type: 'dining-table', category: 'tables', name: 'Dining Table', width: 1.8, depth: 1.0, height: 0.75, color: '#A0522D', icon: '🟫', price: 420 },
  { type: 'coffee-table', category: 'tables', name: 'Coffee Table', width: 1.2, depth: 0.6, height: 0.4, color: '#CD853F', icon: '🟫', price: 180 },
  { type: 'side-table', category: 'tables', name: 'Side Table', width: 0.5, depth: 0.5, height: 0.55, color: '#8B4513', icon: '🟫', price: 90 },
  { type: 'desk', category: 'tables', name: 'Desk', width: 1.2, depth: 0.6, height: 0.75, color: '#8B4513', icon: '🖥️', price: 320 },

  // Bedroom
  {
    type: 'bed', category: 'bedroom', name: 'Double Bed', width: 2.0, depth: 1.6, height: 0.6, color: '#E8E8E8', icon: '🛏️', price: 800,
    variants: [{ name: 'Linen', color: '#E8E8E8' }, { name: 'Sage', color: '#A5B8A0' }, { name: 'Navy', color: '#34495E' }],
  },
  { type: 'nightstand', category: 'bedroom', name: 'Nightstand', width: 0.5, depth: 0.4, height: 0.6, color: '#8B4513', icon: '🕯️', price: 120 },
  { type: 'wardrobe', category: 'bedroom', name: 'Wardrobe', width: 1.4, depth: 0.6, height: 2.1, color: '#6D4C41', icon: '🚪', price: 540 },
  { type: 'dresser', category: 'bedroom', name: 'Dresser', width: 1.2, depth: 0.5, height: 0.9, color: '#8B4513', icon: '🗄️', price: 380 },

  // Storage
  { type: 'bookshelf', category: 'storage', name: 'Bookshelf', width: 1.0, depth: 0.3, height: 2.0, color: '#654321', icon: '📚', price: 260 },
  { type: 'cabinet', category: 'storage', name: 'Cabinet', width: 0.9, depth: 0.4, height: 1.6, color: '#5D4037', icon: '🗃️', price: 310 },

  // Catalogue II (#1032): bedroom and storage
  {
    type: 'single-bed', category: 'bedroom', name: 'Single Bed', width: 0.95, depth: 2.0, height: 0.85, color: '#E8E8E8', icon: '🛏️', price: 420,
    variants: [{ name: 'Linen', color: '#E8E8E8' }, { name: 'Sky', color: '#9EC5E0' }, { name: 'Rose', color: '#E2B4BD' }],
  },
  {
    type: 'bunk-bed', category: 'bedroom', name: 'Bunk Bed', width: 1.0, depth: 2.0, height: 1.65, color: '#5B8DB8', icon: '🛏️', price: 690,
    variants: [{ name: 'Denim', color: '#5B8DB8' }, { name: 'Leaf', color: '#7FB069' }, { name: 'Sunshine', color: '#E9C46A' }],
  },
  {
    type: 'cot', category: 'bedroom', name: 'Cot', width: 0.68, depth: 1.28, height: 0.95, color: '#F3EFE6', icon: '👶', price: 240,
    variants: [{ name: 'White', color: '#F3EFE6' }, { name: 'Oak', color: '#C9A27A' }, { name: 'Grey', color: '#9AA5AE' }],
  },
  {
    type: 'day-bed', category: 'bedroom', name: 'Day Bed', width: 1.95, depth: 0.9, height: 0.8, color: '#B8A99A', icon: '🛋️', price: 560,
    variants: [{ name: 'Oatmeal', color: '#B8A99A' }, { name: 'Teal', color: '#3E7C7B' }, { name: 'Blush', color: '#D8A7A0' }],
  },
  { type: 'vanity-table', category: 'bedroom', name: 'Vanity Table', width: 1.0, depth: 0.45, height: 1.45, color: '#F1ECE4', icon: '🪞', price: 340 },
  { type: 'chest-of-drawers', category: 'bedroom', name: 'Chest of Drawers', width: 0.8, depth: 0.45, height: 1.1, color: '#A47551', icon: '🗄️', price: 290 },
  { type: 'blanket-box', category: 'bedroom', name: 'Blanket Box', width: 0.9, depth: 0.45, height: 0.48, color: '#7A5230', icon: '🧺', price: 150 },
  { type: 'coat-stand', category: 'storage', name: 'Coat Stand', width: 0.5, depth: 0.5, height: 1.8, color: '#5D4037', icon: '🧥', price: 70 },
  { type: 'shoe-cabinet', category: 'storage', name: 'Shoe Cabinet', width: 0.8, depth: 0.3, height: 1.0, color: '#ECEFF1', icon: '👞', price: 160 },
  {
    type: 'sideboard', category: 'storage', name: 'Sideboard', width: 1.6, depth: 0.45, height: 0.8, color: '#8D5B3A', icon: '🗄️', price: 520,
    variants: [{ name: 'Walnut', color: '#8D5B3A' }, { name: 'Oak', color: '#C49A6C' }, { name: 'White', color: '#EEEAE4' }],
  },
  { type: 'display-cabinet', category: 'storage', name: 'Display Cabinet', width: 0.9, depth: 0.4, height: 1.9, color: '#6D4C41', icon: '🗃️', price: 480 },
  { type: 'filing-cabinet', category: 'storage', name: 'Filing Cabinet', width: 0.47, depth: 0.62, height: 1.32, color: '#8A959C', icon: '🗄️', price: 210 },
  {
    type: 'cube-shelving', category: 'storage', name: 'Cube Shelving', width: 1.12, depth: 0.39, height: 1.12, color: '#F2F2F2', icon: '🔲', price: 120,
    variants: [{ name: 'White', color: '#F2F2F2' }, { name: 'Oak', color: '#C9A27A' }, { name: 'Black', color: '#3A3A3A' }],
  },
  { type: 'ladder-shelf', category: 'storage', name: 'Ladder Shelf', width: 0.6, depth: 0.4, height: 1.8, color: '#B98A5E', icon: '🪜', price: 110 },
  { type: 'wine-rack', category: 'storage', name: 'Wine Rack', width: 0.6, depth: 0.3, height: 0.9, color: '#7B5B3E', icon: '🍷', price: 130 },
  { type: 'toy-box', category: 'storage', name: 'Toy Box', width: 0.7, depth: 0.45, height: 0.5, color: '#E57373', icon: '🪀', price: 90 },

  // Kitchen
  {
    type: 'fridge', category: 'kitchen', name: 'Refrigerator', width: 0.7, depth: 0.7, height: 1.8, color: '#E0E0E0', icon: '🧊', price: 1200,
    variants: [{ name: 'White', color: '#E0E0E0' }, { name: 'Steel', color: '#90A4AE' }, { name: 'Black', color: '#263238' }],
  },
  { type: 'stove', category: 'kitchen', name: 'Stove', width: 0.7, depth: 0.65, height: 0.9, color: '#424242', icon: '🍳', price: 850 },
  { type: 'dishwasher', category: 'kitchen', name: 'Dishwasher', width: 0.6, depth: 0.6, height: 0.85, color: '#9E9E9E', icon: '🍽️', price: 700 },
  { type: 'kitchen-sink', category: 'kitchen', name: 'Kitchen Sink', width: 0.9, depth: 0.6, height: 0.9, color: '#BDBDBD', icon: '🚰', price: 450 },
  { type: 'counter', category: 'kitchen', name: 'Counter', width: 1.2, depth: 0.6, height: 0.9, color: '#D7CCC8', icon: '🟫', price: 280 },
  // Items have no elevation (lib/geometry), so the microwave comes on its own
  // base cupboard rather than floating at worktop height.
  {
    type: 'microwave', category: 'kitchen', name: 'Microwave', width: 0.6, depth: 0.5, height: 1.25, color: '#B0BEC5', icon: '📟', price: 260,
    variants: [{ name: 'Silver', color: '#B0BEC5' }, { name: 'Black', color: '#263238' }, { name: 'White', color: '#FAFAFA' }],
  },

  // Bathroom
  { type: 'toilet', category: 'bathroom', name: 'Toilet', width: 0.4, depth: 0.7, height: 0.8, color: '#FAFAFA', icon: '🚽', price: 220 },
  { type: 'bathtub', category: 'bathroom', name: 'Bathtub', width: 1.7, depth: 0.8, height: 0.55, color: '#FAFAFA', icon: '🛁', price: 950 },
  { type: 'shower', category: 'bathroom', name: 'Shower', width: 0.9, depth: 0.9, height: 2.1, color: '#E1F5FE', icon: '🚿', price: 680 },
  { type: 'bathroom-sink', category: 'bathroom', name: 'Bathroom Sink', width: 0.6, depth: 0.45, height: 0.85, color: '#FAFAFA', icon: '🪞', price: 280 },
  {
    type: 'washer', category: 'bathroom', name: 'Washing Machine', width: 0.6, depth: 0.6, height: 0.85, color: '#FAFAFA', icon: '🧺', price: 550,
    variants: [{ name: 'White', color: '#FAFAFA' }, { name: 'Graphite', color: '#455A64' }],
  },

  // Electronics
  { type: 'tv', category: 'electronics', name: 'TV Stand', width: 1.5, depth: 0.4, height: 0.5, color: '#2C3E50', icon: '📺', price: 600 },
  { type: 'computer', category: 'electronics', name: 'Computer', width: 0.5, depth: 0.5, height: 0.5, color: '#37474F', icon: '🖥️', price: 950 },
  { type: 'lamp', category: 'electronics', name: 'Lamp', width: 0.3, depth: 0.3, height: 1.5, color: '#FFD700', icon: '💡', price: 110 },
  { type: 'floor-lamp', category: 'electronics', name: 'Floor Lamp', width: 0.35, depth: 0.35, height: 1.7, color: '#FFB300', icon: '🪔', price: 180 },
  // Hangs from the ceiling like the pendant light (lib/mount-band); the colour is the blades'.
  {
    type: 'ceiling-fan', category: 'electronics', name: 'Ceiling Fan', width: 1.2, depth: 1.2, height: 0.45, color: '#8D6E63', icon: '🌀', price: 160,
    variants: [{ name: 'Walnut', color: '#8D6E63' }, { name: 'White', color: '#ECEFF1' }, { name: 'Black', color: '#263238' }],
  },
  { type: 'wifi', category: 'electronics', name: 'Wi-Fi AP', width: 0.2, depth: 0.2, height: 0.1, color: '#0088FF', icon: '📶', price: 140, isWiFiAccessPoint: true, signalRange: 10 },
  { type: 'router', category: 'electronics', name: 'Router', width: 0.3, depth: 0.2, height: 0.1, color: '#1a1a1a', icon: '🌐', price: 160 },
  // LEGACY variant: this is the original electronics-category "CCTV" (a simple
  // signal-circle item, isCCTV/signalRange). It is superseded by the
  // 'security-camera' entry below (security category, real vision cone), but is
  // kept here for backward compatibility so previously saved layouts that
  // reference `type: 'cctv'` still load and render. Do not remove.
  { type: 'cctv', category: 'electronics', name: 'CCTV Camera', width: 0.15, depth: 0.15, height: 0.2, color: '#2C2C2C', icon: '📹', price: 230, isCCTV: true, signalRange: 8 },
  // Security — cameras live in their own category and are browsed via the
  // dedicated CctvMenu (grouped by type); this base entry backs every model.
  // Defaults mirror the Hikvision DS-2CD2143G2-I dome (see lib/cctv-models); height doubles as the wall-mount height (≈2.4 m).
  { type: 'security-camera', category: 'security', name: 'Security Camera', width: 0.25, depth: 0.2, height: 2.4, color: '#1F2933', icon: '🎥', price: 380, hasVisionCone: true, visionRange: 30, visionFov: 103, cctvModelId: 'hik-2cd2143g2' },

  // Decor
  { type: 'plant', category: 'decor', name: 'House Plant', width: 0.4, depth: 0.4, height: 1.0, color: '#228B22', icon: '🪴', price: 60 },
  { type: 'flowerpot', category: 'decor', name: 'Flowerpot', width: 0.25, depth: 0.25, height: 0.35, color: '#FF7043', icon: '🌷', price: 35 },
  { type: 'rug', category: 'decor', name: 'Area Rug', width: 2.0, depth: 1.4, height: 0.02, color: '#C62828', icon: '🟥', price: 220 },
  { type: 'painting', category: 'decor', name: 'Painting', width: 0.8, depth: 0.05, height: 0.6, color: '#5D4037', icon: '🖼️', price: 320 },
  { type: 'vase', category: 'decor', name: 'Vase', width: 0.25, depth: 0.25, height: 0.5, color: '#1976D2', icon: '🏺', price: 75 },
  { type: 'mirror', category: 'decor', name: 'Mirror', width: 0.7, depth: 0.05, height: 1.2, color: '#B0BEC5', icon: '🪞', price: 190 },
  { type: 'curtains', category: 'decor', name: 'Curtains', width: 1.4, depth: 0.2, height: 2.4, color: '#F5DEB3', icon: '🪟', price: 120 },
  { type: 'pendant-light', category: 'decor', name: 'Pendant Light', width: 0.45, depth: 0.45, height: 1.0, color: '#FFC107', icon: '💡', price: 95 },
  { type: 'wall-shelf', category: 'decor', name: 'Wall Shelf', width: 1.0, depth: 0.25, height: 0.06, color: '#8B4513', icon: '📚', price: 60 },
  { type: 'wall-clock', category: 'decor', name: 'Wall Clock', width: 0.5, depth: 0.08, height: 0.5, color: '#FFFFFF', icon: '🕐', price: 45 },
  { type: 'candles', category: 'decor', name: 'Candle Set', width: 0.4, depth: 0.18, height: 0.30, color: '#FFE4B5', icon: '🕯️', price: 30 },
  { type: 'books', category: 'decor', name: 'Stack of Books', width: 0.3, depth: 0.2, height: 0.25, color: '#5D4037', icon: '📖', price: 40 },

  // Outdoor
  { type: 'tree', category: 'outdoor', name: 'Oak Tree', width: 1.4, depth: 1.4, height: 3.8, color: '#2E7D32', icon: '🌳', price: 250 },
  { type: 'pine-tree', category: 'outdoor', name: 'Pine Tree', width: 1.1, depth: 1.1, height: 4.5, color: '#1B5E20', icon: '🌲', price: 280 },
  { type: 'bush', category: 'outdoor', name: 'Bush', width: 0.8, depth: 0.8, height: 0.7, color: '#4CAF50', icon: '🌿', price: 65 },
  { type: 'hedge', category: 'outdoor', name: 'Hedge Section', width: 2.0, depth: 0.5, height: 1.1, color: '#388E3C', icon: '🌳', price: 140 },
  { type: 'flowerbed', category: 'outdoor', name: 'Flower Bed', width: 1.6, depth: 0.6, height: 0.3, color: '#E91E63', icon: '🌷', price: 95 },
  { type: 'tulips', category: 'outdoor', name: 'Tulips', width: 0.5, depth: 0.5, height: 0.4, color: '#F06292', icon: '🌷', price: 35 },
  { type: 'sunflower', category: 'outdoor', name: 'Sunflower', width: 0.4, depth: 0.4, height: 1.6, color: '#FFC107', icon: '🌻', price: 45 },
  { type: 'rose-bush', category: 'outdoor', name: 'Rose Bush', width: 0.6, depth: 0.6, height: 0.9, color: '#C2185B', icon: '🌹', price: 75 },
  { type: 'fence', category: 'outdoor', name: 'Fence Section', width: 2.0, depth: 0.15, height: 1.2, color: '#8D6E63', icon: '🪵', price: 120 },
  { type: 'pool', category: 'outdoor', name: 'Swimming Pool', width: 4.0, depth: 2.5, height: 0.1, color: '#03A9F4', icon: '🏊', price: 4500 },
  { type: 'bbq', category: 'outdoor', name: 'BBQ Grill', width: 0.8, depth: 0.6, height: 1.1, color: '#37474F', icon: '🍖', price: 320 },
  { type: 'mailbox', category: 'outdoor', name: 'Mailbox', width: 0.4, depth: 0.3, height: 1.1, color: '#1976D2', icon: '📬', price: 60 },
  { type: 'birdbath', category: 'outdoor', name: 'Birdbath', width: 0.7, depth: 0.7, height: 0.9, color: '#B0BEC5', icon: '🐦', price: 140 },
  { type: 'lamppost', category: 'outdoor', name: 'Lamppost', width: 0.4, depth: 0.4, height: 3.2, color: '#263238', icon: '💡', price: 220 },
  { type: 'stepping-stone', category: 'outdoor', name: 'Stepping Stone', width: 0.6, depth: 0.6, height: 0.06, color: '#9E9E9E', icon: '⬜', price: 25 },
  { type: 'garden-bench', category: 'outdoor', name: 'Garden Bench', width: 1.5, depth: 0.5, height: 0.85, color: '#5D4037', icon: '🪑', price: 180 },
  { type: 'picnic-table', category: 'outdoor', name: 'Picnic Table', width: 1.8, depth: 1.4, height: 0.75, color: '#A1887F', icon: '🪵', price: 260 },
  { type: 'pond', category: 'outdoor', name: 'Garden Pond', width: 2.2, depth: 1.5, height: 0.25, color: '#0277BD', icon: '💧', price: 1200 },

  // People / scale references
  { type: 'person', category: 'people', name: 'Adult', width: 0.5, depth: 0.3, height: 1.75, color: '#8FA3BF', icon: '🧍', price: 0 },
  { type: 'pet', category: 'people', name: 'Pet', width: 0.45, depth: 0.65, height: 0.4, color: '#A1887F', icon: '🐕', price: 0 },
  // #1123: the pet's things. In EXPLORE the pet naps in its bed or up on the
  // cat tree, eats from its bowl, and goes out through a flap in an outside wall.
  { type: 'pet-bed', category: 'people', name: 'Pet Bed', width: 0.7, depth: 0.55, height: 0.2, color: '#8D6E63', icon: '🧺', price: 45 },
  { type: 'pet-bowl', category: 'people', name: 'Pet Bowls', width: 0.4, depth: 0.22, height: 0.09, color: '#E57373', icon: '🥣', price: 15 },
  { type: 'cat-tree', category: 'people', name: 'Cat Tree', width: 0.6, depth: 0.6, height: 1.3, color: '#BCAAA4', icon: '🐈', price: 90 },
  { type: 'pet-flap', category: 'people', name: 'Pet Flap', width: 0.36, depth: 0.05, height: 0.42, color: '#ECEFF1', icon: '🚪', price: 60 },

  // Structure
  { type: 'stairs', category: 'structure', name: 'Stairs', width: 1.2, depth: 2.4, height: 3.0, color: '#8B4513', icon: '🪜', price: 1500 },
  { type: 'stairs', category: 'structure', name: 'Winder Stairs', width: 2.0, depth: 2.6, height: 3.0, color: '#8B4513', icon: '🪜', price: 2200, stairsShape: 'winder' },
  { type: 'door', category: 'structure', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, color: '#6D4C41', icon: '🚪', price: 320 },
  { type: 'window', category: 'structure', name: 'Window', width: 1.2, depth: 0.12, height: 1.2, color: '#90CAF9', icon: '🪟', price: 240 },
  // Door and window types (#922), each at its usual size.
  { type: 'door', category: 'structure', name: 'Double Door', width: 1.6, depth: 0.12, height: 2.1, color: '#6D4C41', icon: '🚪', price: 640, openingStyle: 'double' },
  { type: 'door', category: 'structure', name: 'Sliding Door', width: 2.0, depth: 0.12, height: 2.1, color: '#ECEFF1', icon: '🚪', price: 980, openingStyle: 'sliding' },
  { type: 'door', category: 'structure', name: 'Archway', width: 1.2, depth: 0.12, height: 2.2, color: '#EFE8DA', icon: '🚪', price: 180, openingStyle: 'arch' },
  { type: 'window', category: 'structure', name: 'Tall Window', width: 0.8, depth: 0.12, height: 2.0, color: '#90CAF9', icon: '🪟', price: 360, sillHeight: 0.3, openingStyle: 'tall' },
  { type: 'window', category: 'structure', name: 'Picture Window', width: 1.8, depth: 0.12, height: 1.4, color: '#90CAF9', icon: '🪟', price: 420, openingStyle: 'fixed' },

  // Catalogue II (#1031): seating
  {
    type: 'office-chair', category: 'seating', name: 'Office Chair', width: 0.65, depth: 0.65, height: 1.05, color: '#37474F', icon: '🪑', price: 180,
    variants: [{ name: 'Charcoal', color: '#37474F' }, { name: 'Navy', color: '#2C3E66' }, { name: 'Red', color: '#A83232' }],
  },
  { type: 'rocking-chair', category: 'seating', name: 'Rocking Chair', width: 0.65, depth: 0.9, height: 1.05, color: '#8D6E63', icon: '🪑', price: 240 },
  {
    type: 'recliner', category: 'seating', name: 'Recliner', width: 0.95, depth: 1.0, height: 1.0, color: '#5D4037', icon: '💺', price: 590,
    variants: [{ name: 'Chestnut', color: '#5D4037' }, { name: 'Black', color: '#2B2B2B' }, { name: 'Cream', color: '#D8CBB5' }],
  },
  {
    type: 'loveseat', category: 'seating', name: 'Loveseat', width: 1.5, depth: 0.88, height: 0.8, color: '#7B8FA1', icon: '🛋️', price: 480,
    variants: [{ name: 'Dusk blue', color: '#7B8FA1' }, { name: 'Oatmeal', color: '#CBBBA0' }, { name: 'Teal', color: '#2F6F73' }],
  },
  {
    type: 'corner-sofa', category: 'seating', name: 'Corner Sofa', width: 2.6, depth: 1.7, height: 0.8, color: '#4A5568', icon: '🛋️', price: 1150,
    variants: [{ name: 'Slate', color: '#4A5568' }, { name: 'Sand', color: '#C8B49A' }, { name: 'Forest', color: '#2E5E4E' }],
  },
  { type: 'chaise-longue', category: 'seating', name: 'Chaise Longue', width: 1.7, depth: 0.75, height: 0.8, color: '#B0846A', icon: '🛋️', price: 540 },
  { type: 'ottoman', category: 'seating', name: 'Ottoman', width: 0.6, depth: 0.6, height: 0.42, color: '#8D6E63', icon: '🟫', price: 120 },
  {
    type: 'bean-bag', category: 'seating', name: 'Bean Bag', width: 0.85, depth: 0.85, height: 0.7, color: '#D9534F', icon: '🪑', price: 90,
    variants: [{ name: 'Tomato', color: '#D9534F' }, { name: 'Mustard', color: '#D4A72C' }, { name: 'Grey', color: '#8A8F98' }],
  },
  { type: 'high-chair', category: 'seating', name: 'High Chair', width: 0.55, depth: 0.6, height: 1.0, color: '#E8DCC8', icon: '🪑', price: 110 },
  { type: 'dining-bench', category: 'seating', name: 'Dining Bench', width: 1.6, depth: 0.36, height: 0.46, color: '#6D4C41', icon: '🪵', price: 170 },

  // Catalogue II (#1031): tables
  { type: 'round-dining-table', category: 'tables', name: 'Round Dining Table', width: 1.2, depth: 1.2, height: 0.75, color: '#A0522D', icon: '🟤', price: 380 },
  {
    type: 'bistro-table', category: 'tables', name: 'Bistro Table', width: 0.7, depth: 0.7, height: 0.74, color: '#ECE7DF', icon: '🟤', price: 140,
    variants: [{ name: 'Cream', color: '#ECE7DF' }, { name: 'Sage', color: '#9DB39A' }, { name: 'Black', color: '#2E2E2E' }],
  },
  { type: 'console-table', category: 'tables', name: 'Console Table', width: 1.2, depth: 0.35, height: 0.8, color: '#6D4C41', icon: '🟫', price: 230 },
  {
    type: 'farmhouse-table', category: 'tables', name: 'Farmhouse Table', width: 2.4, depth: 1.0, height: 0.76, color: '#A47551', icon: '🟫', price: 780,
    variants: [{ name: 'Oak', color: '#A47551' }, { name: 'Walnut', color: '#5D4037' }, { name: 'Grey wash', color: '#9E9A92' }],
  },
  { type: 'glass-coffee-table', category: 'tables', name: 'Glass Coffee Table', width: 1.1, depth: 0.6, height: 0.4, color: '#B0BEC5', icon: '🟦', price: 260 },
  { type: 'bar-table', category: 'tables', name: 'Bar Table', width: 0.7, depth: 0.7, height: 1.05, color: '#5D4037', icon: '🟫', price: 190 },
  // Catalogue II (#1033): kitchen, bathroom and utility. The hung pieces
  // (cooker hood, wall cupboard, towel rail, mirror cabinet, radiator,
  // boiler) hang on a wall at the heights in lib/mount-band.
  {
    type: 'kitchen-island', category: 'kitchen', name: 'Kitchen Island', width: 1.8, depth: 0.9, height: 0.92, color: '#ECEFF1', icon: '🏝️', price: 1100,
    variants: [{ name: 'White', color: '#ECEFF1' }, { name: 'Sage', color: '#9CAF88' }, { name: 'Navy', color: '#34495E' }],
  },
  { type: 'cooker-hood', category: 'kitchen', name: 'Cooker Hood', width: 0.9, depth: 0.5, height: 1.2, color: '#CFD8DC', icon: '💨', price: 380 },
  {
    type: 'wall-cupboard', category: 'kitchen', name: 'Wall Cupboard', width: 0.8, depth: 0.35, height: 0.7, color: '#F5F5F5', icon: '🗄️', price: 180,
    variants: [{ name: 'White', color: '#F5F5F5' }, { name: 'Sage', color: '#9CAF88' }, { name: 'Navy', color: '#34495E' }],
  },
  { type: 'oven-tower', category: 'kitchen', name: 'Oven Tower', width: 0.6, depth: 0.6, height: 2.1, color: '#F5F5F5', icon: '♨️', price: 1400 },
  {
    type: 'american-fridge', category: 'kitchen', name: 'American Fridge Freezer', width: 0.91, depth: 0.75, height: 1.78, color: '#90A4AE', icon: '🧊', price: 1900,
    variants: [{ name: 'Steel', color: '#90A4AE' }, { name: 'Black', color: '#263238' }, { name: 'White', color: '#E0E0E0' }],
  },
  { type: 'corner-counter', category: 'kitchen', name: 'Corner Counter', width: 1.0, depth: 1.0, height: 0.9, color: '#D7CCC8', icon: '📐', price: 420 },
  {
    type: 'double-vanity', category: 'bathroom', name: 'Double Vanity', width: 1.4, depth: 0.5, height: 0.95, color: '#B5895A', icon: '🚰', price: 780,
    variants: [{ name: 'Oak', color: '#B5895A' }, { name: 'White', color: '#ECEFF1' }, { name: 'Charcoal', color: '#455A64' }],
  },
  {
    type: 'freestanding-bath', category: 'bathroom', name: 'Freestanding Bath', width: 1.7, depth: 0.8, height: 0.62, color: '#FAFAFA', icon: '🛁', price: 1650,
    variants: [{ name: 'White', color: '#FAFAFA' }, { name: 'Navy', color: '#34495E' }, { name: 'Sage', color: '#9CAF88' }],
  },
  { type: 'corner-shower', category: 'bathroom', name: 'Corner Shower', width: 0.9, depth: 0.9, height: 2.0, color: '#E1F5FE', icon: '🚿', price: 820 },
  {
    type: 'towel-rail', category: 'bathroom', name: 'Heated Towel Rail', width: 0.5, depth: 0.1, height: 0.8, color: '#F5F5F5', icon: '🧣', price: 140,
    variants: [{ name: 'White', color: '#F5F5F5' }, { name: 'Anthracite', color: '#37474F' }, { name: 'Silver', color: '#B0BEC5' }],
  },
  { type: 'mirror-cabinet', category: 'bathroom', name: 'Mirror Cabinet', width: 0.6, depth: 0.14, height: 0.7, color: '#ECEFF1', icon: '🪞', price: 210 },
  {
    type: 'tumble-dryer', category: 'bathroom', name: 'Tumble Dryer', width: 0.6, depth: 0.6, height: 0.85, color: '#FAFAFA', icon: '🌀', price: 480,
    variants: [{ name: 'White', color: '#FAFAFA' }, { name: 'Graphite', color: '#455A64' }],
  },
  { type: 'laundry-basket', category: 'bathroom', name: 'Laundry Basket', width: 0.45, depth: 0.35, height: 0.55, color: '#C8A26B', icon: '🧺', price: 30 },
  {
    type: 'radiator', category: 'bathroom', name: 'Radiator', width: 1.0, depth: 0.1, height: 0.6, color: '#F5F5F5', icon: '♨️', price: 160,
    variants: [{ name: 'White', color: '#F5F5F5' }, { name: 'Anthracite', color: '#37474F' }],
  },
  { type: 'boiler', category: 'bathroom', name: 'Combi Boiler', width: 0.42, depth: 0.3, height: 0.7, color: '#FAFAFA', icon: '🔥', price: 1600 },
  { type: 'ironing-board', category: 'bathroom', name: 'Ironing Board', width: 1.3, depth: 0.4, height: 0.92, color: '#90CAF9', icon: '👕', price: 45 },
  // Catalogue II (#1035): decor, lighting and garden.
  // Hangs from the ceiling like the pendant light (lib/mount-band); the colour is the frame's.
  {
    type: 'chandelier', category: 'decor', name: 'Chandelier', width: 0.8, depth: 0.8, height: 0.9, color: '#C9A227', icon: '💡', price: 450,
    variants: [{ name: 'Brass', color: '#C9A227' }, { name: 'Chrome', color: '#B0BEC5' }, { name: 'Black', color: '#263238' }],
  },
  // Hangs on a wall like the painting (lib/mount-band).
  { type: 'wall-light', category: 'decor', name: 'Wall Light', width: 0.2, depth: 0.22, height: 0.3, color: '#C9A227', icon: '💡', price: 70 },
  { type: 'arc-floor-lamp', category: 'electronics', name: 'Arc Floor Lamp', width: 1.0, depth: 0.4, height: 2.0, color: '#B0BEC5', icon: '🪔', price: 240 },
  {
    type: 'upright-piano', category: 'decor', name: 'Upright Piano', width: 1.5, depth: 0.6, height: 1.25, color: '#1E1E1E', icon: '🎹', price: 2800,
    variants: [{ name: 'Black', color: '#1E1E1E' }, { name: 'Walnut', color: '#5D4037' }, { name: 'White', color: '#F2F0EB' }],
  },
  { type: 'aquarium', category: 'decor', name: 'Aquarium', width: 1.0, depth: 0.4, height: 1.3, color: '#3E2723', icon: '🐠', price: 650 },
  { type: 'hifi-speakers', category: 'electronics', name: 'Hi-Fi Speakers', width: 1.3, depth: 0.35, height: 1.0, color: '#2B2B2B', icon: '🔊', price: 900 },
  // The colour is the pot's; the plants keep their greens under a theme.
  { type: 'cactus', category: 'decor', name: 'Cactus', width: 0.35, depth: 0.35, height: 0.8, color: '#C1663B', icon: '🌵', price: 30 },
  { type: 'indoor-palm', category: 'decor', name: 'Indoor Palm', width: 0.8, depth: 0.8, height: 1.8, color: '#ECEFF1', icon: '🌴', price: 120 },
  {
    type: 'sun-lounger', category: 'outdoor', name: 'Sun Lounger', width: 0.7, depth: 1.95, height: 0.85, color: '#F5F5F5', icon: '🏖️', price: 220,
    variants: [{ name: 'White', color: '#F5F5F5' }, { name: 'Sand', color: '#D8C7A0' }, { name: 'Navy', color: '#34495E' }],
  },
  {
    type: 'parasol', category: 'outdoor', name: 'Parasol', width: 2.4, depth: 2.4, height: 2.5, color: '#E8D9B5', icon: '⛱️', price: 180,
    variants: [{ name: 'Canvas', color: '#E8D9B5' }, { name: 'Terracotta', color: '#C0623F' }, { name: 'Sea blue', color: '#2E86AB' }],
  },
  // Slung between two posts; the colour is the cloth's.
  { type: 'hammock', category: 'outdoor', name: 'Hammock', width: 2.5, depth: 1.0, height: 1.3, color: '#D98E48', icon: '🌴', price: 160 },
  { type: 'swing-set', category: 'outdoor', name: 'Swing Set', width: 2.4, depth: 1.6, height: 2.1, color: '#2E7D32', icon: '🛝', price: 350 },
  { type: 'trampoline', category: 'outdoor', name: 'Trampoline', width: 3.0, depth: 3.0, height: 2.4, color: '#1565C0', icon: '🤸', price: 400 },
  // A solid box: no interior to walk into.
  { type: 'garden-shed', category: 'outdoor', name: 'Garden Shed', width: 2.4, depth: 1.8, height: 2.3, color: '#6B8E5A', icon: '🛖', price: 1400 },
  { type: 'vegetable-patch', category: 'outdoor', name: 'Vegetable Patch', width: 2.0, depth: 1.2, height: 0.45, color: '#8D6E63', icon: '🥕', price: 160 },
  { type: 'fire-pit', category: 'outdoor', name: 'Fire Pit', width: 1.0, depth: 1.0, height: 0.5, color: '#9E9E9E', icon: '🔥', price: 280 },
  // Catalogue II (#1034): doors, windows and the hearth.
  { type: 'door', category: 'structure', name: 'French Doors', width: 1.5, depth: 0.12, height: 2.1, color: '#F4F1EA', icon: '🚪', price: 860, openingStyle: 'french' },
  { type: 'door', category: 'structure', name: 'Glazed Door', width: 0.9, depth: 0.12, height: 2.05, color: '#8D6E63', icon: '🚪', price: 420, openingStyle: 'glazed' },
  { type: 'door', category: 'structure', name: 'Barn Door', width: 1.0, depth: 0.12, height: 2.1, color: '#8A5A3B', icon: '🚪', price: 540, openingStyle: 'barn' },
  { type: 'door', category: 'structure', name: 'Pocket Door', width: 0.9, depth: 0.12, height: 2.05, color: '#E0D7CC', icon: '🚪', price: 580, openingStyle: 'pocket' },
  { type: 'door', category: 'structure', name: 'Bi-fold Door', width: 0.9, depth: 0.12, height: 2.05, color: '#D7C9B8', icon: '🚪', price: 380, openingStyle: 'bifold' },
  { type: 'door', category: 'structure', name: 'Garage Door', width: 2.4, depth: 0.12, height: 2.2, color: '#CFD8DC', icon: '🚪', price: 1400, openingStyle: 'garage' },
  { type: 'door', category: 'structure', name: 'Front Door with Side Lights', width: 1.6, depth: 0.12, height: 2.1, color: '#27415E', icon: '🚪', price: 1250, openingStyle: 'sidelights' },
  { type: 'window', category: 'structure', name: 'Round Window', width: 0.7, depth: 0.12, height: 0.7, color: '#90CAF9', icon: '🪟', price: 300, sillHeight: 1.3, openingStyle: 'round' },
  { type: 'window', category: 'structure', name: 'Casement Window', width: 1.0, depth: 0.12, height: 1.2, color: '#90CAF9', icon: '🪟', price: 280, openingStyle: 'casement' },
  { type: 'window', category: 'structure', name: 'Arched Window', width: 0.9, depth: 0.12, height: 1.6, color: '#90CAF9', icon: '🪟', price: 390, sillHeight: 0.6, openingStyle: 'arched' },
  { type: 'window', category: 'structure', name: 'High Strip Window', width: 2.0, depth: 0.12, height: 0.4, color: '#90CAF9', icon: '🪟', price: 320, sillHeight: 1.7, openingStyle: 'strip' },
  { type: 'window', category: 'structure', name: 'Shuttered Window', width: 1.0, depth: 0.12, height: 1.2, color: '#90CAF9', icon: '🪟', price: 340, openingStyle: 'shuttered' },
  // #621: a sash window and a sliding window.
  { type: 'window', category: 'structure', name: 'Sash Window', width: 0.9, depth: 0.12, height: 1.6, color: '#90CAF9', icon: '🪟', price: 380, sillHeight: 0.6, openingStyle: 'sash' },
  { type: 'window', category: 'structure', name: 'Sliding Window', width: 1.5, depth: 0.12, height: 1.1, color: '#90CAF9', icon: '🪟', price: 330, openingStyle: 'slider' },
  { type: 'fireplace', category: 'decor', name: 'Fireplace', width: 1.5, depth: 0.45, height: 1.2, color: '#BDB3A6', icon: '🔥', price: 2400 },
  { type: 'wood-stove', category: 'decor', name: 'Wood-burning Stove', width: 0.6, depth: 0.55, height: 1.6, color: '#2F2F2F', icon: '🔥', price: 1300 },
  { type: 'column', category: 'structure', name: 'Column', width: 0.35, depth: 0.35, height: 2.8, color: '#EEE8DC', icon: '🏛️', price: 450 },
  { type: 'room-divider', category: 'decor', name: 'Room Divider', width: 1.6, depth: 0.42, height: 1.75, color: '#8D6E4F', icon: '🪟', price: 260 },
  // #621: exercise gear, a hot tub and a car. The frame, the cladding and the paint take the colour.
  { type: 'treadmill', category: 'electronics', name: 'Treadmill', width: 0.85, depth: 1.9, height: 1.4, color: '#2B2B2B', icon: '🏃', price: 1200 },
  {
    type: 'exercise-bike', category: 'electronics', name: 'Exercise Bike', width: 0.55, depth: 1.1, height: 1.3, color: '#37474F', icon: '🚴', price: 650,
    variants: [{ name: 'Charcoal', color: '#37474F' }, { name: 'White', color: '#F3EFE6' }, { name: 'Red', color: '#B23A3A' }],
  },
  // The electrical layer (#1112): sockets and a switch set flush on a wall at
  // standard heights (lib/mount-band), and a ceiling light point that lights
  // like a lamp. The box is a little larger than the plate, so it can be picked.
  { type: 'socket', category: 'electronics', name: 'Socket', width: 0.12, depth: 0.05, height: 0.12, color: '#F5F5F5', icon: '🔌', price: 15 },
  { type: 'double-socket', category: 'electronics', name: 'Double Socket', width: 0.2, depth: 0.05, height: 0.12, color: '#F5F5F5', icon: '🔌', price: 25 },
  { type: 'light-switch', category: 'electronics', name: 'Light Switch', width: 0.12, depth: 0.05, height: 0.12, color: '#F5F5F5', icon: '🎚️', price: 12 },
  { type: 'ceiling-light', category: 'electronics', name: 'Ceiling Light', width: 0.32, depth: 0.32, height: 0.12, color: '#F5F5F5', icon: '💡', price: 60 },
  {
    type: 'hot-tub', category: 'outdoor', name: 'Hot Tub', width: 2.1, depth: 2.1, height: 0.9, color: '#5D4037', icon: '♨️', price: 4800,
    variants: [{ name: 'Walnut', color: '#5D4037' }, { name: 'Grey', color: '#9AA5AE' }, { name: 'Oak', color: '#B5895A' }],
  },
  {
    type: 'car', category: 'outdoor', name: 'Car', width: 1.8, depth: 4.3, height: 1.45, color: '#B23A3A', icon: '🚗', price: 7500,
    variants: [{ name: 'Red', color: '#B23A3A' }, { name: 'Silver', color: '#B0BEC5' }, { name: 'Black', color: '#263238' }, { name: 'Sea blue', color: '#2E86AB' }],
  },
  // #1114: flex and multigenerational pieces. The wall bed is shown folded
  // down (a bed to the walkers); its colour is the cabinet's. The grab rail
  // hangs on a wall (lib/mount-band); the stair lift stands beside a stair,
  // its rail rising towards +z as the stairs do.
  {
    type: 'wall-bed', category: 'bedroom', name: 'Fold-down Wall Bed', width: 1.6, depth: 2.2, height: 2.2, color: '#ECEFF1', icon: '🛏️', price: 1450,
    variants: [{ name: 'White', color: '#ECEFF1' }, { name: 'Oak', color: '#B5895A' }, { name: 'Sage', color: '#9CAF88' }],
  },
  {
    type: 'grab-rail', category: 'bathroom', name: 'Grab Rail', width: 0.6, depth: 0.1, height: 0.08, color: '#B0BEC5', icon: '🦯', price: 45,
    variants: [{ name: 'Chrome', color: '#B0BEC5' }, { name: 'White', color: '#F5F5F5' }, { name: 'Black', color: '#263238' }],
  },
  {
    type: 'level-access-shower', category: 'bathroom', name: 'Level-access Shower', width: 1.4, depth: 1.0, height: 2.1, color: '#CFD8DC', icon: '🚿', price: 1350,
    variants: [{ name: 'Grey', color: '#CFD8DC' }, { name: 'White', color: '#F5F5F5' }, { name: 'Sage', color: '#9CAF88' }],
  },
  {
    type: 'stair-lift', category: 'structure', name: 'Stair Lift', width: 0.75, depth: 2.4, height: 2.9, color: '#B8A99A', icon: '💺', price: 3200,
    variants: [{ name: 'Oatmeal', color: '#B8A99A' }, { name: 'Slate', color: '#4A5568' }, { name: 'Navy', color: '#34495E' }],
  },
  // #1121: seasonal pieces, listed only in their season (lib/seasons): spring
  // flowers, summer string lights, an autumn pumpkin, a winter wreath (hung on
  // a wall, lib/mount-band) and a snowman the walkers build in winter.
  { type: 'spring-flowers', category: 'decor', name: 'Spring Flowers', width: 0.6, depth: 0.3, height: 0.35, color: '#F2C94C', icon: '🌼', price: 40 },
  { type: 'string-lights', category: 'outdoor', name: 'String Lights', width: 3.0, depth: 0.2, height: 2.4, color: '#FFE9A8', icon: '💡', price: 120 },
  { type: 'pumpkin', category: 'decor', name: 'Pumpkin', width: 0.45, depth: 0.45, height: 0.35, color: '#E67E22', icon: '🎃', price: 15 },
  { type: 'wreath', category: 'decor', name: 'Wreath', width: 0.5, depth: 0.1, height: 0.5, color: '#2E6B3A', icon: '🌿', price: 40 },
  { type: 'snowman', category: 'outdoor', name: 'Snowman', width: 0.7, depth: 0.7, height: 1.5, color: '#F4F7FA', icon: '⛄', price: 10 },
] as const satisfies readonly CatalogItem[];

export type RoomTemplateKey =
  | 'bedroom' | 'livingRoom' | 'office' | 'kitchen' | 'bathroom' | 'studio' | 'twoStory'
  // #1114
  | 'officeGuest' | 'inLawSuite';

function singleFloorTemplate(
  name: string,
  width: number,
  height: number,
  floorColor: string,
  items: readonly FloorLayout['items'][number][]
): Omit<RoomLayout, 'id'> {
  return {
    name,
    width,
    height,
    floors: [
      {
        id: 'ground',
        name: 'Ground Floor',
        floorColor,
        items: [...items],
      },
    ],
  };
}

/**
 * A template's door or window, on an exterior wall the way the opening snap
 * seats one (`snapOpeningToWall`): north at z = -depth/2 (rotation 0), south
 * at +depth/2 (π), east at +width/2 (-π/2), west at -width/2 (π/2). `along`
 * is x on the north and south walls, z on the east and west ones (#570).
 * Front-wall openings stay clear of the middle 1.4 m, where adding the
 * default porch cuts its recess (`DEFAULT_ENTRANCE`): |x| >= 0.7 + width/2.
 */
function templateOpening(
  id: string,
  type: 'door' | 'window',
  wall: 'north' | 'south' | 'east' | 'west',
  along: number,
  room: { width: number; depth: number }
): FloorLayout['items'][number] {
  const catalog = type === 'door'
    ? { name: 'Door', width: 0.9, depth: 0.12, height: 2.05, color: '#6D4C41', icon: '🚪', price: 320 }
    : { name: 'Window', width: 1.2, depth: 0.12, height: 1.2, color: '#90CAF9', icon: '🪟', price: 240 };
  const halfW = room.width / 2;
  const halfD = room.depth / 2;
  const seat =
    wall === 'north'
      ? { position: { x: along, z: -halfD }, rotation: 0 }
      : wall === 'south'
        ? { position: { x: along, z: halfD }, rotation: Math.PI }
        : wall === 'east'
          ? { position: { x: halfW, z: along }, rotation: -Math.PI / 2 }
          : { position: { x: -halfW, z: along }, rotation: Math.PI / 2 };
  return { id, type, category: 'structure', ...catalog, ...seat };
}

/**
 * A template piece straight from its catalogue entry (#1114): the first
 * entry of `type`, in its own colour, never carrying the entry's variants.
 */
function templatePiece(id: string, type: string, position: { x: number; z: number }, rotation = 0): FloorLayout['items'][number] {
  const entry = (FURNITURE_CATALOG as readonly CatalogItem[]).find((candidate) => candidate.type === type);
  if (!entry) throw new Error(`no catalogue entry for ${type}`);
  const { variants: _variants, ...fields } = entry;
  return { ...fields, id, position, rotation };
}

/** #1114: the in-law suite's bathroom, walled off in the north-east corner, its doorway 1.1 m wide. */
const IN_LAW_SUITE = { width: 7, depth: 5 } as const;

export const ROOM_TEMPLATES = {
  bedroom: singleFloorTemplate('Bedroom', 4, 3.5, '#F5E6D3', [
    { id: 'bed-1', type: 'bed', category: 'bedroom', name: 'Double Bed', width: 2.0, depth: 1.6, height: 0.6, color: '#E8E8E8', icon: '🛏️', price: 800, position: { x: 0, z: -0.5 }, rotation: 0 },
    { id: 'nightstand-1', type: 'nightstand', category: 'bedroom', name: 'Nightstand', width: 0.5, depth: 0.4, height: 0.6, color: '#8B4513', icon: '🕯️', price: 120, position: { x: -1.3, z: -0.5 }, rotation: 0 },
    { id: 'nightstand-2', type: 'nightstand', category: 'bedroom', name: 'Nightstand', width: 0.5, depth: 0.4, height: 0.6, color: '#8B4513', icon: '🕯️', price: 120, position: { x: 1.3, z: -0.5 }, rotation: 0 },
    { id: 'wardrobe-1', type: 'wardrobe', category: 'bedroom', name: 'Wardrobe', width: 1.4, depth: 0.6, height: 2.1, color: '#6D4C41', icon: '🚪', price: 540, position: { x: -1.0, z: 1.3 }, rotation: Math.PI },
    // Opposite corner from the wardrobe — at (-1.5, 1.2) the floor lamp stood
    // inside the wardrobe's footprint (#120).
    { id: 'lamp-1', type: 'lamp', category: 'electronics', name: 'Lamp', width: 0.3, depth: 0.3, height: 1.5, color: '#FFD700', icon: '💡', price: 110, position: { x: 1.5, z: 1.3 }, rotation: 0 },
    // The wardrobe faces into the room (#575); the door is beside it (#570).
    templateOpening('door-1', 'door', 'south', 0.5, { width: 4, depth: 3.5 }),
    templateOpening('window-1', 'window', 'north', -1.3, { width: 4, depth: 3.5 }),
    templateOpening('window-2', 'window', 'east', 0.4, { width: 4, depth: 3.5 }),
  ]),
  livingRoom: singleFloorTemplate('Living Room', 6, 5, '#D4C5B9', [
    { id: 'sofa-1', type: 'sofa', category: 'seating', name: 'Sofa', width: 2.0, depth: 0.9, height: 0.8, color: '#4A5568', icon: '🛋️', price: 650, position: { x: 0, z: -1.5 }, rotation: 0, sofaShape: 'standard' },
    { id: 'coffee-1', type: 'coffee-table', category: 'tables', name: 'Coffee Table', width: 1.2, depth: 0.6, height: 0.4, color: '#CD853F', icon: '🟫', price: 180, position: { x: 0, z: 0.3 }, rotation: 0 },
    { id: 'tv-1', type: 'tv', category: 'electronics', name: 'TV Stand', width: 1.5, depth: 0.4, height: 0.5, color: '#2C3E50', icon: '📺', price: 600, position: { x: 0, z: 2 }, rotation: Math.PI },
    { id: 'armchair-1', type: 'armchair', category: 'seating', name: 'Armchair', width: 0.9, depth: 0.9, height: 0.85, color: '#6D4C41', icon: '💺', price: 280, position: { x: -2.0, z: -1.0 }, rotation: Math.PI / 4 },
    { id: 'plant-1', type: 'plant', category: 'decor', name: 'House Plant', width: 0.4, depth: 0.4, height: 1.0, color: '#228B22', icon: '🪴', price: 60, position: { x: -2.5, z: 2 }, rotation: 0 },
    { id: 'rug-1', type: 'rug', category: 'decor', name: 'Area Rug', width: 2.0, depth: 1.4, height: 0.02, color: '#C62828', icon: '🟥', price: 220, position: { x: 0, z: -0.5 }, rotation: 0 },
    { id: 'wifi-1', type: 'wifi', category: 'electronics', name: 'Wi-Fi AP', width: 0.2, depth: 0.2, height: 0.1, color: '#0088FF', icon: '📶', price: 140, isWiFiAccessPoint: true, signalRange: 10, position: { x: 2, z: 1.5 }, rotation: 0 },
    templateOpening('door-1', 'door', 'north', 2, { width: 6, depth: 5 }),
    templateOpening('window-1', 'window', 'north', -1.6, { width: 6, depth: 5 }),
    templateOpening('window-2', 'window', 'west', 0.5, { width: 6, depth: 5 }),
    templateOpening('window-3', 'window', 'east', -0.5, { width: 6, depth: 5 }),
  ]),
  office: singleFloorTemplate('Home Office', 3.5, 3, '#E8DCC4', [
    { id: 'desk-1', type: 'desk', category: 'tables', name: 'Desk', width: 1.2, depth: 0.6, height: 0.75, color: '#8B4513', icon: '🖥️', price: 320, position: { x: 0, z: -0.8 }, rotation: 0 },
    { id: 'computer-1', type: 'computer', category: 'electronics', name: 'Computer', width: 0.5, depth: 0.5, height: 0.5, color: '#37474F', icon: '🖥️', price: 950, position: { x: 0, z: -0.8 }, rotation: 0 },
    { id: 'chair-1', type: 'chair', category: 'seating', name: 'Office Chair', width: 0.5, depth: 0.5, height: 0.8, color: '#8B4513', icon: '🪑', price: 75, position: { x: 0, z: 0 }, rotation: Math.PI },
    { id: 'bookshelf-1', type: 'bookshelf', category: 'storage', name: 'Bookshelf', width: 1.0, depth: 0.3, height: 2.0, color: '#654321', icon: '📚', price: 260, position: { x: -1.2, z: -0.8 }, rotation: 0 },
    { id: 'lamp-1', type: 'lamp', category: 'electronics', name: 'Desk Lamp', width: 0.3, depth: 0.3, height: 1.5, color: '#FFD700', icon: '💡', price: 110, position: { x: 0.5, z: -0.8 }, rotation: 0 },
    { id: 'plant-1', type: 'plant', category: 'decor', name: 'Plant', width: 0.4, depth: 0.4, height: 1.0, color: '#228B22', icon: '🪴', price: 60, position: { x: 1.3, z: 1 }, rotation: 0 },
    templateOpening('door-1', 'door', 'east', -0.2, { width: 3.5, depth: 3 }),
    templateOpening('window-1', 'window', 'south', 0, { width: 3.5, depth: 3 }),
    templateOpening('window-2', 'window', 'west', 0.5, { width: 3.5, depth: 3 }),
  ]),
  kitchen: singleFloorTemplate('Kitchen', 4.5, 3.5, '#ECEFF1', [
    { id: 'fridge-1', type: 'fridge', category: 'kitchen', name: 'Refrigerator', width: 0.7, depth: 0.7, height: 1.8, color: '#E0E0E0', icon: '🧊', price: 1200, position: { x: -1.8, z: -1.2 }, rotation: 0 },
    { id: 'stove-1', type: 'stove', category: 'kitchen', name: 'Stove', width: 0.7, depth: 0.65, height: 0.9, color: '#424242', icon: '🍳', price: 850, position: { x: -1.0, z: -1.2 }, rotation: 0 },
    { id: 'counter-1', type: 'counter', category: 'kitchen', name: 'Counter', width: 1.2, depth: 0.6, height: 0.9, color: '#D7CCC8', icon: '🟫', price: 280, position: { x: 0.4, z: -1.2 }, rotation: 0 },
    { id: 'sink-1', type: 'kitchen-sink', category: 'kitchen', name: 'Kitchen Sink', width: 0.9, depth: 0.6, height: 0.9, color: '#BDBDBD', icon: '🚰', price: 450, position: { x: 1.5, z: -1.2 }, rotation: 0 },
    { id: 'dining-1', type: 'dining-table', category: 'tables', name: 'Dining Table', width: 1.8, depth: 1.0, height: 0.75, color: '#A0522D', icon: '🟫', price: 420, position: { x: 0, z: 0.6 }, rotation: 0 },
    { id: 'dining-chair-1', type: 'dining-chair', category: 'seating', name: 'Dining Chair', width: 0.45, depth: 0.45, height: 0.9, color: '#5D4037', icon: '🪑', price: 95, position: { x: -0.7, z: 0.6 }, rotation: Math.PI / 2 },
    { id: 'dining-chair-2', type: 'dining-chair', category: 'seating', name: 'Dining Chair', width: 0.45, depth: 0.45, height: 0.9, color: '#5D4037', icon: '🪑', price: 95, position: { x: 0.7, z: 0.6 }, rotation: -Math.PI / 2 },
    templateOpening('door-1', 'door', 'south', 1.4, { width: 4.5, depth: 3.5 }),
    templateOpening('window-1', 'window', 'north', 1.5, { width: 4.5, depth: 3.5 }),
    templateOpening('window-2', 'window', 'west', 0.5, { width: 4.5, depth: 3.5 }),
  ]),
  bathroom: singleFloorTemplate('Bathroom', 3, 2.5, '#E0F2F1', [
    { id: 'toilet-1', type: 'toilet', category: 'bathroom', name: 'Toilet', width: 0.4, depth: 0.7, height: 0.8, color: '#FAFAFA', icon: '🚽', price: 220, position: { x: -1.0, z: -0.7 }, rotation: 0 },
    { id: 'sink-1', type: 'bathroom-sink', category: 'bathroom', name: 'Sink', width: 0.6, depth: 0.45, height: 0.85, color: '#FAFAFA', icon: '🪞', price: 280, position: { x: 0.2, z: -0.85 }, rotation: 0 },
    { id: 'bathtub-1', type: 'bathtub', category: 'bathroom', name: 'Bathtub', width: 1.7, depth: 0.8, height: 0.55, color: '#FAFAFA', icon: '🛁', price: 950, position: { x: 0, z: 0.7 }, rotation: 0 },
    { id: 'mirror-1', type: 'mirror', category: 'decor', name: 'Mirror', width: 0.7, depth: 0.05, height: 1.2, color: '#B0BEC5', icon: '🪞', price: 190, position: { x: 0.2, z: -1.15 }, rotation: 0 },
    templateOpening('door-1', 'door', 'east', -0.3, { width: 3, depth: 2.5 }),
    templateOpening('window-1', 'window', 'south', 0, { width: 3, depth: 2.5 }),
  ]),
  studio: singleFloorTemplate('Studio Apartment', 7, 6, '#EFEBE9', [
    { id: 'bed-1', type: 'bed', category: 'bedroom', name: 'Double Bed', width: 2.0, depth: 1.6, height: 0.6, color: '#E8E8E8', icon: '🛏️', price: 800, position: { x: -2.2, z: -1.8 }, rotation: 0 },
    { id: 'sofa-1', type: 'sofa', category: 'seating', name: 'Sofa', width: 2.0, depth: 0.9, height: 0.8, color: '#4A5568', icon: '🛋️', price: 650, position: { x: 1.5, z: 1.0 }, rotation: -Math.PI / 2, sofaShape: 'standard' },
    { id: 'desk-1', type: 'desk', category: 'tables', name: 'Desk', width: 1.2, depth: 0.6, height: 0.75, color: '#8B4513', icon: '🖥️', price: 320, position: { x: 2.5, z: -2.2 }, rotation: 0 },
    { id: 'fridge-1', type: 'fridge', category: 'kitchen', name: 'Refrigerator', width: 0.7, depth: 0.7, height: 1.8, color: '#E0E0E0', icon: '🧊', price: 1200, position: { x: -3.0, z: 2.4 }, rotation: Math.PI },
    { id: 'stove-1', type: 'stove', category: 'kitchen', name: 'Stove', width: 0.7, depth: 0.65, height: 0.9, color: '#424242', icon: '🍳', price: 850, position: { x: -2.2, z: 2.4 }, rotation: Math.PI },
    { id: 'sink-1', type: 'kitchen-sink', category: 'kitchen', name: 'Sink', width: 0.9, depth: 0.6, height: 0.9, color: '#BDBDBD', icon: '🚰', price: 450, position: { x: -1.2, z: 2.4 }, rotation: Math.PI },
    // The kitchen run faces into the room, not the south wall (#575).
    templateOpening('door-1', 'door', 'north', 1.3, { width: 7, depth: 6 }),
    templateOpening('window-1', 'window', 'north', -2.2, { width: 7, depth: 6 }),
    templateOpening('window-2', 'window', 'east', 0.5, { width: 7, depth: 6 }),
    templateOpening('window-3', 'window', 'south', -1.2, { width: 7, depth: 6 }),
  ]),
  twoStory: {
    name: 'Two-Storey Home',
    width: 6,
    height: 5,
    floors: [
      {
        id: 'ground',
        name: 'Ground Floor',
        floorColor: '#D4C5B9',
        items: [
          { id: 'gf-sofa', type: 'sofa', category: 'seating', name: 'Sofa', width: 2.0, depth: 0.9, height: 0.8, color: '#4A5568', icon: '🛋️', price: 650, position: { x: -1.4, z: -1.5 }, rotation: 0 },
          { id: 'gf-tv', type: 'tv', category: 'electronics', name: 'TV Stand', width: 1.5, depth: 0.4, height: 0.5, color: '#2C3E50', icon: '📺', price: 600, position: { x: -1.4, z: 1.8 }, rotation: Math.PI },
          { id: 'gf-fridge', type: 'fridge', category: 'kitchen', name: 'Refrigerator', width: 0.7, depth: 0.7, height: 1.8, color: '#E0E0E0', icon: '🧊', price: 1200, position: { x: 2.2, z: -2.0 }, rotation: -Math.PI / 2 },
          { id: 'gf-stove', type: 'stove', category: 'kitchen', name: 'Stove', width: 0.7, depth: 0.65, height: 0.9, color: '#424242', icon: '🍳', price: 850, position: { x: 2.2, z: -1.1 }, rotation: -Math.PI / 2 },
          { id: 'gf-stairs', type: 'stairs', category: 'structure', name: 'Stairs', width: 1.2, depth: 2.4, height: 3.0, color: '#8B4513', icon: '🪜', price: 1500, position: { x: 2.0, z: 1.0 }, rotation: 0 },
          // The fridge and stove face the room from the east wall (#575).
          templateOpening('gf-door', 'door', 'north', 1.2, { width: 6, depth: 5 }),
          templateOpening('gf-window-1', 'window', 'north', -1.4, { width: 6, depth: 5 }),
          templateOpening('gf-window-2', 'window', 'west', 0.3, { width: 6, depth: 5 }),
        ],
      },
      {
        id: 'first',
        name: 'First Floor',
        floorColor: '#F5E6D3',
        items: [
          { id: 'ff-bed', type: 'bed', category: 'bedroom', name: 'Double Bed', width: 2.0, depth: 1.6, height: 0.6, color: '#E8E8E8', icon: '🛏️', price: 800, position: { x: -1.5, z: -1.5 }, rotation: 0 },
          { id: 'ff-wardrobe', type: 'wardrobe', category: 'bedroom', name: 'Wardrobe', width: 1.4, depth: 0.6, height: 2.1, color: '#6D4C41', icon: '🚪', price: 540, position: { x: -2.0, z: 1.85 }, rotation: Math.PI },
          { id: 'ff-stairs', type: 'stairs', category: 'structure', name: 'Stairs', width: 1.2, depth: 2.4, height: 3.0, color: '#8B4513', icon: '🪜', price: 1500, position: { x: 2.0, z: 1.0 }, rotation: 0 },
          templateOpening('ff-window-1', 'window', 'north', -1.5, { width: 6, depth: 5 }),
          templateOpening('ff-window-2', 'window', 'west', 0, { width: 6, depth: 5 }),
        ],
      },
    ],
  },
  // #1114: a study whose wall bed folds down for a guest.
  officeGuest: singleFloorTemplate('Home Office / Guest Room', 4, 3.5, '#E8DCC4', [
    templatePiece('wall-bed-1', 'wall-bed', { x: -1.1, z: -0.65 }),
    templatePiece('desk-1', 'desk', { x: 1.2, z: -1.45 }),
    templatePiece('computer-1', 'computer', { x: 1.2, z: -1.45 }),
    // A plain chair: every template piece is in the starter catalogue (game mode, #1026).
    templatePiece('chair-1', 'chair', { x: 1.2, z: -0.75 }, Math.PI),
    templatePiece('lamp-1', 'lamp', { x: 0.15, z: -1.55 }),
    templatePiece('bookshelf-1', 'bookshelf', { x: 1.85, z: 0.9 }, -Math.PI / 2),
    templatePiece('plant-1', 'plant', { x: -1.7, z: 1.45 }),
    templateOpening('door-1', 'door', 'south', 0.9, { width: 4, depth: 3.5 }),
    templateOpening('window-1', 'window', 'east', -0.8, { width: 4, depth: 3.5 }),
    templateOpening('window-2', 'window', 'west', 1.0, { width: 4, depth: 3.5 }),
  ]),
  // #1114: a step-free suite on one level: a bedroom with a sitting corner,
  // a kitchenette, and a walled-off bathroom with a level-access shower and
  // a grab rail by the toilet.
  inLawSuite: {
    name: 'Ground-Floor In-Law Suite',
    width: IN_LAW_SUITE.width,
    height: IN_LAW_SUITE.depth,
    floors: [
      {
        id: 'ground',
        name: 'Ground Floor',
        floorColor: '#E8E0D4',
        interiorWalls: [
          { id: 'suite-wall-1', x1: 1, z1: -2.5, x2: 1, z2: -0.6 },
          { id: 'suite-wall-2', x1: 1, z1: 0.5, x2: 3.5, z2: 0.5 },
        ],
        items: [
          templatePiece('bed-1', 'bed', { x: -2.3, z: -1.7 }),
          templatePiece('nightstand-1', 'nightstand', { x: -0.95, z: -2.3 }),
          templatePiece('wardrobe-1', 'wardrobe', { x: -3.2, z: 0.6 }, Math.PI / 2),
          templatePiece('armchair-1', 'armchair', { x: -1.0, z: 0.9 }),
          templatePiece('tv-1', 'tv', { x: -1.0, z: 2.3 }, Math.PI),
          templatePiece('fridge-1', 'fridge', { x: 1.6, z: 2.15 }, Math.PI),
          templatePiece('counter-1', 'counter', { x: 2.6, z: 2.2 }, Math.PI),
          templatePiece('shower-1', 'level-access-shower', { x: 2.7, z: -2.0 }),
          templatePiece('toilet-1', 'toilet', { x: 3.15, z: -0.6 }, -Math.PI / 2),
          templatePiece('grab-rail-1', 'grab-rail', { x: 3.45, z: -1.15 }, -Math.PI / 2),
          // Back against the partition at z = 0.5 (0.16 thick), clear of it.
          templatePiece('sink-1', 'bathroom-sink', { x: 2.3, z: 0.17 }, Math.PI),
          templateOpening('door-1', 'door', 'south', 0.3, IN_LAW_SUITE),
          templateOpening('window-1', 'window', 'west', -1.5, IN_LAW_SUITE),
          templateOpening('window-2', 'window', 'east', 1.5, IN_LAW_SUITE),
          templateOpening('window-3', 'window', 'south', -2.5, IN_LAW_SUITE),
        ],
      },
    ],
  },
} as const satisfies Record<RoomTemplateKey, Omit<RoomLayout, 'id'>>;

/** The pet's things (#1123): in the People tab beside the pet, but furniture, not figures. */
const PET_THINGS: ReadonlySet<string> = new Set(['pet-bed', 'pet-bowl', 'cat-tree', 'pet-flap']);

/**
 * A person or a pet: a figure that steps aside, is no furniture and furnishes
 * nothing. The People tab's pet things are not figures.
 */
export function isFigureItem(item: { readonly category?: string | undefined; readonly type: string }): boolean {
  return item.category === 'people' && !PET_THINGS.has(item.type);
}
