import type { CommissionRef } from './career/types';
import type { QualityChoice } from './render-quality';
import type { TakeoffRates } from './takeoff-rates';

export type Vec2 = Readonly<{ x: number; z: number }>;

export type FurnitureType =
  | 'chair'
  | 'armchair'
  | 'dining-chair'
  | 'bench'
  | 'sofa'
  | 'bar-stool'
  | 'table'
  | 'dining-table'
  | 'coffee-table'
  | 'side-table'
  | 'bed'
  | 'desk'
  | 'bookshelf'
  | 'wardrobe'
  | 'dresser'
  | 'cabinet'
  // Catalogue II (#1032): bedroom and storage
  | 'single-bed'
  | 'bunk-bed'
  | 'cot'
  | 'day-bed'
  | 'vanity-table'
  | 'chest-of-drawers'
  | 'blanket-box'
  | 'coat-stand'
  | 'shoe-cabinet'
  | 'sideboard'
  | 'display-cabinet'
  | 'filing-cabinet'
  | 'cube-shelving'
  | 'ladder-shelf'
  | 'wine-rack'
  | 'toy-box'
  | 'wall-shelf'
  | 'lamp'
  | 'floor-lamp'
  | 'lamppost'
  | 'pendant-light'
  | 'ceiling-fan'
  | 'plant'
  | 'tree'
  | 'pine-tree'
  | 'bush'
  | 'hedge'
  | 'rose-bush'
  | 'flowerpot'
  | 'flowerbed'
  | 'tulips'
  | 'sunflower'
  | 'tv'
  | 'computer'
  | 'nightstand'
  | 'wifi'
  | 'router'
  // Legacy electronics variant — see the note on `cctv` in the catalog.
  | 'cctv'
  | 'security-camera'
  | 'fridge'
  | 'stove'
  | 'dishwasher'
  | 'kitchen-sink'
  | 'counter'
  | 'microwave'
  | 'bbq'
  | 'toilet'
  | 'bathtub'
  | 'shower'
  | 'bathroom-sink'
  | 'washer'
  | 'rug'
  | 'painting'
  | 'vase'
  | 'mirror'
  | 'books'
  | 'candles'
  | 'curtains'
  | 'wall-clock'
  | 'fence'
  | 'pool'
  | 'pond'
  | 'birdbath'
  | 'garden-bench'
  | 'picnic-table'
  | 'stepping-stone'
  | 'mailbox'
  | 'person'
  | 'pet'
  | 'stairs'
  | 'door'
  | 'window'
  // Catalogue II (#1031)
  | 'office-chair'
  | 'rocking-chair'
  | 'recliner'
  | 'loveseat'
  | 'corner-sofa'
  | 'chaise-longue'
  | 'ottoman'
  | 'bean-bag'
  | 'high-chair'
  | 'dining-bench'
  | 'round-dining-table'
  | 'bistro-table'
  | 'console-table'
  | 'farmhouse-table'
  | 'glass-coffee-table'
  | 'bar-table'
  // Catalogue II (#1033): kitchen, bathroom and utility
  | 'kitchen-island'
  | 'cooker-hood'
  | 'wall-cupboard'
  | 'oven-tower'
  | 'american-fridge'
  | 'corner-counter'
  | 'double-vanity'
  | 'freestanding-bath'
  | 'corner-shower'
  | 'towel-rail'
  | 'mirror-cabinet'
  | 'tumble-dryer'
  | 'laundry-basket'
  | 'radiator'
  | 'boiler'
  | 'ironing-board'
  // Catalogue II (#1035)
  | 'chandelier'
  | 'wall-light'
  | 'arc-floor-lamp'
  | 'upright-piano'
  | 'aquarium'
  | 'hifi-speakers'
  | 'cactus'
  | 'indoor-palm'
  | 'sun-lounger'
  | 'parasol'
  | 'hammock'
  | 'swing-set'
  | 'trampoline'
  | 'garden-shed'
  | 'vegetable-patch'
  | 'fire-pit'
  // Catalogue II (#1034)
  | 'fireplace'
  | 'wood-stove'
  | 'column'
  | 'room-divider'
  // #621
  | 'treadmill'
  | 'exercise-bike'
  | 'hot-tub'
  | 'car'
  // The electrical layer (#1112)
  | 'socket'
  | 'double-socket'
  | 'light-switch'
  | 'ceiling-light'
  // #1114
  | 'wall-bed'
  | 'grab-rail'
  | 'level-access-shower'
  | 'stair-lift'
  // #1123
  | 'pet-bed'
  | 'pet-bowl'
  | 'cat-tree'
  | 'pet-flap'
  // #1121: seasonal pieces
  | 'spring-flowers'
  | 'string-lights'
  | 'pumpkin'
  | 'wreath'
  | 'snowman'
  // Keeps the escape hatch so unknown/legacy strings from old saved layouts
  // still type-check, while the named members above document the full catalog.
  | (string & {});

export type SofaShape = 'standard' | 'L-shape' | 'U-shape';

/**
 * 'winder': a half-turn dog-leg with a fan of winders (#205). 'l-landing' and
 * 'u-landing': a quarter or half turn on a flat landing (#1180).
 */
export type StairsShape = 'straight' | 'winder' | 'l-landing' | 'u-landing';

export type FloorPlanFitMode = 'stretch' | 'cover' | 'contain';

/**
 * What the ground floor's tracing image is (#920). 'drawing' (absent): the
 * finished floor, with no shell walls, foundation or room floors over it.
 * 'underlay': a guide on the 2D plan only, under walls the house builds.
 */
export type FloorPlanMode = 'drawing' | 'underlay';

/**
 * A traced plan calibrated from a known length (#726): the image keeps its
 * proportions at `scale` metres per image pixel, its centre at
 * (`offsetX`, `offsetZ`) in world metres (room-centred). Absent, the image
 * fills the footprint by `floorPlanFitMode`.
 */
export interface FloorPlanTransform {
  scale: number;
  offsetX: number;
  offsetZ: number;
}

export type FurnitureCategory =
  | 'seating'
  | 'tables'
  | 'bedroom'
  | 'storage'
  | 'kitchen'
  | 'bathroom'
  | 'electronics'
  | 'security'
  | 'decor'
  | 'outdoor'
  | 'people'
  | 'structure';

export interface CategoryMeta {
  key: FurnitureCategory;
  label: string;
  icon: string;
}

/** How a door opens (#922): one swinging leaf, two, a sliding pane, or an open archway. */
export type DoorStyle =
  | 'single'
  | 'double'
  | 'sliding'
  | 'arch'
  // Catalogue II (#1034): glazed double and single leaves, a barn door on a
  // rail, a pocket door into the wall, a bi-fold, a garage door, a front door with side lights.
  | 'french'
  | 'glazed'
  | 'barn'
  | 'pocket'
  | 'bifold'
  | 'garage'
  | 'sidelights';
/** A window's glazing (#922): four panes, tall and narrow, or one fixed pane. */
export type WindowStyle =
  | 'standard'
  | 'tall'
  | 'fixed'
  // Catalogue II (#1034): a round window, side-hung casements, an arched head, a high strip, shutters.
  | 'round'
  | 'casement'
  | 'arched'
  | 'strip'
  | 'shuttered'
  // #621: a sash window's two sashes slide up and down, a sliding window's two panes side to side.
  | 'sash'
  | 'slider';
export type OpeningStyle = DoorStyle | WindowStyle;

export interface FurnitureItem {
  id: string;
  type: FurnitureType | string;
  name: string;
  width: number;
  depth: number;
  height: number;
  color: string;
  icon: string;
  /** Price in §, kept on the item so layouts persist their value even if the catalog changes. */
  price?: number;
  category?: FurnitureCategory;
  position?: Vec2;
  rotation?: number;
  isWiFiAccessPoint?: boolean;
  isCCTV?: boolean;
  signalRange?: number;
  /** When true, this item projects a Desperados-style directional vision cone. */
  hasVisionCone?: boolean;
  /** How far the vision cone reaches into the room, in metres. */
  visionRange?: number;
  /** Horizontal field of view of the vision cone, in degrees. */
  visionFov?: number;
  /** Id of the real-world CCTV model this camera mimics (see lib/cctv-models). */
  cctvModelId?: string;
  /**
   * Yaw (radians) of the inward normal of the wall a camera is mounted on — its
   * in/out axis. A flush camera's rotation is locked to this or this + π.
   */
  wallRotation?: number;
  /**
   * When true, a security camera sits on a stand-off bracket arm and can pan
   * left/right freely; otherwise it is flush-mounted and locked to facing
   * straight into the room or straight out.
   */
  cameraBracket?: boolean;
  sofaShape?: SofaShape;
  locked?: boolean;
  mirrored?: boolean;
  /** A door only: its leaf swings to its local −Z, out of the room, rather than into it (#917). */
  swingOut?: true;
  /** A door or window type (#922, `lib/opening-style.ts`); absent is a single swinging door or a four-pane window. */
  openingStyle?: OpeningStyle;
  /** Straight flight (default), half-turn winder (#205), or an L or U turn on a landing (#1180); `mirrored` turns it the other way. */
  stairsShape?: StairsShape;
  /** Winder only: extra steps on the up flight, taken from the return flight. */
  stairsLeadIn?: number;
  /** Window sill above its floor, overriding the shared datum (#204). */
  sillHeight?: number;
  /**
   * Persistent group (#154): items sharing a groupId on a floor select and
   * move together. Absent on ungrouped items so saves and share links stay
   * unchanged for layouts that never used groups.
   */
  groupId?: string;
  /** A piece of the player's own furniture (#1110, type `custom-box`): its body. See lib/custom-furniture.ts. */
  customShape?: CustomShape;
  /**
   * A light switch only (#1112): the ids of the lamps on its storey it
   * switches in EXPLORE and links to on the plan's electrical layer. Absent
   * is none; never empty.
   */
  controlsLamps?: string[];
  /**
   * Free stacking (#1115, lib/stacking.ts): the id of the table, counter,
   * shelf or window on its storey this small item stands on. Its height is
   * derived from that surface; absent stands on the floor.
   */
  restsOn?: string;
  /** With `restsOn`, a shelf below the surface's top (index from the bottom); absent is the top. */
  restLevel?: number;
  /** The player's own photo on a frame, a TV or a rug (#1111): its image store ref; see lib/user-images.ts. */
  photoRef?: string;
  /**
   * A piece of the player's own furniture drawn by an imported 3D model
   * (#1179, type `custom-box`): the SHA-256 ref of its GLB bytes in the
   * model store. Where they can't be had the piece is its box; see lib/model-import.ts.
   */
  modelRef?: string;
  /**
   * A person only (#1201, lib/person-look.ts): which of the eight bodies it
   * is. Absent is the body its id's hash picks, as before the choice existed.
   */
  personBody?: PersonBodyName;
  /**
   * A person only (#1202, lib/person-look.ts): the still pose it stands in.
   * Absent is the pose its id's hash picks, as before the choice existed.
   */
  personPose?: PersonPose;
  /**
   * A person only (#1216, lib/person-seat.ts): the id of the seat on its
   * storey it sits on. Its position is then the hips' place on that seat
   * and its rotation the seat's facing; absent stands.
   */
  sitsOn?: string;
  /** With `sitsOn`, which place on the seat (a sofa's slot, from its local −x); absent is the first. */
  seatPlace?: number;
  /** With `sitsOn`, how it sits (#1216); absent is plainly sitting. */
  seatPose?: SeatPose;
}

/** How a seated placed person sits (lib/person-seat `SEAT_POSES`). */
export type SeatPose = 'sitting' | 'texting';

/** The still poses a placed person can stand in (lib/person-look `PERSON_POSES`). */
export type PersonPose = 'standing' | 'looking' | 'talking' | 'listening' | 'phone' | 'waving';

/** The eight bodies of the people files (lib/person-measures `PERSON_BODIES`, in its order). */
export type PersonBodyName = 'female' | 'male' | 'female2' | 'male2' | 'female3' | 'male3' | 'female4' | 'male4';

/** The bodies a piece of the player's own furniture comes in (#1110). */
export type CustomShape = 'box' | 'l-shape' | 'cylinder';

export type CameraPreset = 'iso' | 'top' | 'front' | 'corner';

/**
 * A colour a catalogue entry comes in (#621): the tile's swatch dots pick
 * one before placing, and the item popover offers them again. Colour only:
 * every builder already reads `color`, so a variant needs no new item field.
 */
export interface CatalogVariant {
  name: string;
  color: string;
  /** The variant's own price; absent is the entry's. */
  price?: number;
}

export type CatalogItem = Omit<FurnitureItem, 'id' | 'position' | 'rotation' | 'price' | 'category'> & {
  price: number;
  category: FurnitureCategory;
  /** The colours on offer, the first one the entry's own; never copied onto a placed item. */
  variants?: readonly CatalogVariant[];
};

export type WallId = 'north' | 'south' | 'east' | 'west';

export type FloorPattern = 'solid' | 'wood' | 'tile' | 'carpet' | 'concrete';

export type WallPattern = 'solid' | 'brick' | 'wallpaper' | 'panel' | 'plaster' | 'siding' | 'tile';

export type RoofStyle = 'none' | 'flat' | 'gable' | 'hipped';

export type DormerOpeningKind = 'casement' | 'french' | 'sidelight';

/** An opening across part of a dormer face; `from`/`to` are fractions of its width. */
export interface DormerOpening {
  kind: DormerOpeningKind;
  from: number;
  to: number;
}

/** A dormer standing on one roof slope (#203); see lib/dormers.ts. */
export interface DormerSpec {
  id: string;
  /** The slope it stands on, named by the way it faces. */
  side: WallId;
  width: number;
  /** Centre along the ridge's world axis (x for north/south, z for east/west). */
  offset?: number;
  /** Face height; trimmed to clear the ridge. */
  height?: number;
  /** How far the face stands behind the wall line. */
  setback?: number;
  openings?: DormerOpening[];
  /** Shorthand for a single ribbon casement; `openings` wins when both are set. */
  window?: boolean;
  /** A Juliet rail across the French doors (or the whole face). */
  balcony?: boolean;
  /** Render finish of the face and cheeks. */
  color?: string;
}

/** The world axis a gable's ridge runs along (#916). */
export type RoofRidge = 'x' | 'z';

export interface RoofSpec {
  style: RoofStyle;
  color?: string;
  /** Multiplier on the roof's rise (#916), 0.5 to 1.6; absent is 1. See lib/roof-shape.ts. */
  pitch?: number;
  /** A gable's ridge axis (#916); absent runs it along the longer side. */
  ridge?: RoofRidge;
  /** Dormers; built on gable and hipped roofs, ignored on flat or none. */
  dormers?: DormerSpec[];
}

/**
 * One level of a building. Shares the building's footprint (width × depth)
 * but has its own items, finishes, and wall colors.
 */
export interface InteriorWall {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  color?: string;
  /** The second face, when it differs from `color` (#720); see lib/wall-sides.ts. */
  colorB?: string;
  /** Side 'a''s pattern (#919); absent is plain paint. */
  pattern?: WallPattern;
  /** The second face's pattern, when it differs from `pattern`. */
  patternB?: WallPattern;
  /** Side 'a''s own image finish (#1111); wins over `pattern` in 3D. */
  image?: SurfaceImage;
  /** The second face's image finish (#1111). */
  imageB?: SurfaceImage;
  /**
   * A half wall's top in metres (#1178), present only for a half wall; absent
   * is a full partition. See lib/half-walls.ts.
   */
  height?: number;
}

/**
 * The player's own image as a finish (#1111): the image store ref and the
 * real size of one tile in metres, so a 60 × 60 cm tile repeats at its size.
 * See lib/user-images.ts.
 */
export interface SurfaceImage {
  ref: string;
  w: number;
  h: number;
}

/**
 * A named, coloured rectangle of a floor — "Bedroom", "Kitchen" — that the
 * plan, the blueprint and the statistics panel measure and cost per room
 * (#155); see lib/zones.ts. `x`/`z` is the north-west corner in world metres
 * (room-centred, like item positions); `w`/`d` extend along +x / +z.
 *
 * A zone made from a detected room (#719) also has `outline`, and `holes`
 * around anything nested in it: then the rectangle is the polygon's bounding
 * box, and the zone follows its walls instead of being moved by hand.
 */
export interface RoomZone {
  id: string;
  name: string;
  color: string;
  x: number;
  z: number;
  w: number;
  d: number;
  outline?: Vec2[];
  holes?: Vec2[][];
  /** The room's own floor finish (#720); the storey's stands in for what isn't set. */
  floorPattern?: FloorPattern;
  floorColor?: string;
}

/**
 * The outside of a storey's outer walls, where it differs from the inside
 * (#918); see lib/facade.ts. A field left out follows the inside finish.
 */
export interface FacadeFinish {
  pattern?: WallPattern;
  colors?: Partial<Record<WallId, string>>;
}

/**
 * One storey's tracing image (#936): the ground floor's sits on `RoomLayout`
 * (where saves before per-storey plans keep it), every other storey's on its
 * `FloorLayout`. Read and write them through lib/storey-plans.ts, never by
 * field: `storeyPlan(layout, index)`.
 */
export interface FloorPlanFields {
  floorPlanImage?: string;
  /** The stored image's ref (`sha256-…`) in place of `floorPlanImage`: saves name it, the house on screen holds the image. */
  floorPlanImageRef?: string;
  floorPlanOpacity?: number;
  floorPlanFitMode?: FloorPlanFitMode;
  /** The traced plan's calibration (#726); wins over the fit mode. */
  floorPlanTransform?: FloorPlanTransform;
  /** The tracing image as a finished floor or an underlay (#920); absent is 'drawing'. */
  floorPlanMode?: FloorPlanMode;
}

/** A storey. Its plan fields (`FloorPlanFields`) are used on every storey but the ground floor's, which are the house's (#936). */
export interface FloorLayout extends FloorPlanFields {
  id: string;
  name: string;
  items: FurnitureItem[];
  floorColor: string;
  floorPattern?: FloorPattern;
  wallPattern?: WallPattern;
  wallColors?: Partial<Record<WallId, string>>;
  /** The outer walls' outside finish (#918); absent, the outside wears the inside one. */
  facade?: FacadeFinish;
  hiddenWalls?: WallId[];
  interiorWalls?: InteriorWall[];
  /** Room zones drawn on this floor (#155). */
  zones?: RoomZone[];
  /** Dimensions pinned on the plan (#921), drawn in the plan and every export. */
  dimensions?: PinnedDimension[];
  /**
   * Floor-to-floor height in metres (#202) — a 2.5 m basement, a 1.1 m loft
   * knee wall. Absent means the classic `FLOOR_HEIGHT_METERS` storey; each
   * floor's elevation is the sum of the storeys below it (lib/storeys.ts).
   */
  height?: number;
  /** Balconies on this storey's outer walls (#1117); see lib/extensions.ts. Absent: none. */
  balconies?: Balcony[];
  /** The storey's floor as the player's own image (#1111); the pattern and colour show where it can't. */
  floorImage?: SurfaceImage;
  /** The outer walls' inside face as the player's own image (#1111). */
  wallImage?: SurfaceImage;
  /** Text notes on the plan (#1181), drawn in the plan, print, SVG and DXF; absent: none. */
  notes?: PlanNote[];
}

/** A short text note on the plan (#1181): anchored at (`x`, `z`) in world metres, inside the walls. */
export interface PlanNote {
  id: string;
  x: number;
  z: number;
  text: string;
}

/**
 * A measurement pinned on the plan (#921): `a` to `b` in world metres on its
 * storey. `offset` (metres) moves the drawn line off the two points along
 * a→b's left-hand normal (x right, z down); absent, it runs through them.
 */
export interface PinnedDimension {
  id: string;
  a: Vec2;
  b: Vec2;
  offset?: number;
}

/** Ground heights in metres relative to the ground floor (#202); see lib/site.ts. */
export interface TerrainSpec {
  /** At the street (north / front). */
  frontY: number;
  /** At the garden (south / back). */
  backY: number;
}

export type NeighbourSide = 'west' | 'east';

export type Frontage = 'garden' | 'pavement';

/** A porch recessed into the front (north) wall, opening onto the storey at street level. */
export interface EntranceSpec {
  width: number;
  /** How far the recess reaches back into the house. */
  depth: number;
  /** Centre along the front wall (world x). */
  offset?: number;
  /** Porch floor to soffit; may span more than one storey. */
  height?: number;
  /**
   * `false` once the user has deleted the porch door: the reducer then
   * stops re-creating it when it re-fits the recess (#273). Cleared with
   * the entrance.
   */
  door?: false;
}

/** The boolean switches of a `NeighbourSpec`: the two party walls plus the street rows (#310). */
export type NeighbourFlag = NeighbourSide | 'street' | 'across';

/**
 * Party-wall neighbour blocks either side, for terraces and semis (#202),
 * and the rest of the street (#310): `street` continues the row along both
 * sides for as far as the scenery goes, `across` adds a facing row over the
 * road. Every house is drawn from `seed`, so the same design always shows
 * the same street; all fields are optional and absent means the old pair.
 */
export interface NeighbourSpec {
  west?: boolean;
  east?: boolean;
  street?: boolean;
  across?: boolean;
  /** Integer PRNG seed for the street's variation; see lib/street-row.ts. */
  seed?: number;
}

/**
 * The hard budget (#463e): present and not `enabled: false` means on.
 * Tiles over what's left grey out and Demolish refunds `SELL_BACK_RATE` of the price; `writeOff` is
 * the running total of what those sales lost, in whole currency units. See
 * lib/budget.ts for how "spent" is derived from it.
 */
export interface HardBudget {
  writeOff: number;
  /** `false`: switched off after use; the write-off is kept for when it comes back on. */
  enabled?: false;
  /** The house's funds (#609); absent means DEFAULT_BUDGET. Kept while the hard budget is off. */
  amount?: number;
  /**
   * Only while switched off (#609): ids of the furniture standing when it
   * went off. Selling one of those still books the loss; what was bought and
   * sold while off doesn't. Absent: nothing held.
   */
  held?: string[];
}

/** A house's challenge brief (#909): which one (`CHALLENGES` id) and when it started (ms since the epoch). */
export interface LayoutChallenge {
  id: string;
  startedAt: number;
}

/** A house's cosy prompt (#1124): which one (`COZY_PROMPTS` id). Relaxed: no funds, no stars. */
export interface LayoutCozy {
  id: string;
}

/**
 * A multi-floor building. `floors[0]` is the ground floor; subsequent
 * entries stack upward. Footprint and floor-plan upload live on the
 * building because they're shared across levels.
 */
/** The corner of the building a cut-out takes: north is the street side, west the plan's left. */
export type FootprintCorner = 'nw' | 'ne' | 'sw' | 'se';

/** A rectangle out of one corner of the building, on every storey, which makes the footprint an L (#727). */
export interface FootprintCutout {
  corner: FootprintCorner;
  /** Along x, in metres. */
  width: number;
  /** Along z, in metres. */
  depth: number;
}

// --- Garden surfaces (#924) ---
/** What a garden surface is laid in. */
export type GroundKind = 'paving' | 'gravel' | 'deck' | 'lawn';

/**
 * A garden surface (#924): a rectangle on the lot outside the footprint,
 * `x`/`z` its north-west corner and `w`/`d` its size in metres, room-centred
 * like a zone. See lib/grounds.ts.
 */
export interface GroundPatch {
  id: string;
  kind: GroundKind;
  x: number;
  z: number;
  w: number;
  d: number;
  /** A pergola or a carport standing over the surface (#1117); absent: open. */
  cover?: GroundCover;
}
// --- end garden surfaces ---

// --- Exterior extensions (#1117) ---
/** What stands over a garden surface: an open pergola or a roofed carport. */
export type GroundCover = 'pergola' | 'carport';

/**
 * A balcony (#1117): a slab with a railing out from one of an upper storey's
 * outer walls (`wall`, a `shellWalls` id). `at` is its centre along the wall,
 * in world metres (x for a wall along x, z for one along z); `width` runs
 * along the wall, `depth` out from it. See lib/extensions.ts.
 */
export interface Balcony {
  id: string;
  wall: WallId | 'notch-x' | 'notch-z';
  at: number;
  width: number;
  depth: number;
}
// --- end exterior extensions ---

export interface RoomLayout {
  id?: string;
  name: string;
  width: number;
  height: number;
  floors: FloorLayout[];
  roof?: RoofSpec;
  floorPlanImage?: string;
  // --- #936 plan image store ---
  /**
   * The stored image's ref (`sha256-…`, lib/plan-image-store.ts) in place of
   * `floorPlanImage`: saves name it, the house on screen holds the image.
   */
  floorPlanImageRef?: string;
  // --- end #936 ---
  floorPlanOpacity?: number;
  floorPlanFitMode?: FloorPlanFitMode;
  /** The traced plan's calibration (#726); wins over the fit mode. */
  floorPlanTransform?: FloorPlanTransform;
  /** The tracing image as a finished floor or an underlay (#920); absent is 'drawing'. */
  floorPlanMode?: FloorPlanMode;
  /** Sloped site; absent is flat ground at the ground-floor level. */
  terrain?: TerrainSpec;
  neighbours?: NeighbourSpec;
  /** A recessed porch in the front wall (#204); see lib/street.ts. */
  entrance?: EntranceSpec;
  /** A corner taken out of the footprint; see lib/footprint.ts. `width` and `height` stay the full rectangle. */
  cutout?: FootprintCutout;
  /** 'pavement': the pavement runs right up to the front wall, no front garden. */
  frontage?: Frontage;
  /** The opt-in hard budget (#463e); absent, the budget only advises. */
  budget?: HardBudget;
  /** The challenge brief this house is played under (#909); see lib/challenges.ts. */
  challenge?: LayoutChallenge;
  /** The client's commission this house is built for (#1022); see lib/career/commissions.ts. Never with `challenge`. */
  commission?: CommissionRef;
  /** Garden surfaces drawn on the lot (#924); absent is none. */
  grounds?: GroundPatch[];
  /** The true sun's site (#1106), see lib/solar.ts; absent is the stylised sun. */
  sunSite?: SunSite;
  /** The cosy prompt this house is decorated under (#1124); see lib/cozy-prompts.ts. Never with `challenge` or `commission`. */
  cozy?: LayoutCozy;
  /** The materials take-off's rates (#1105); see lib/takeoff.ts. Absent: the defaults. */
  takeoff?: TakeoffRates;
}

// --- true sun (#1106) ---
/** Where the lot is, which way it faces and on what day the sun is read (lib/solar.ts). */
export interface SunSite {
  /** Degrees north (+) or south (−) of the equator, within ±89. */
  latitude: number;
  /** The compass bearing the street (front, −Z) side faces, degrees clockwise from north, [0, 360). */
  bearing: number;
  /** Day of the year, 1..365. */
  day: number;
  /** The built-in city the latitude came from (`SITE_CITY_LATITUDES`); absent, typed by hand. */
  city?: string;
}
// --- end true sun ---

/** Default floor-to-floor height of a storey in metres; see `FloorLayout.height`. */
export const FLOOR_HEIGHT_METERS = 3;

/** Outdoor weather over the lot (#189). View-only: never part of a RoomLayout. */
export type Weather = 'clear' | 'rain' | 'snow';

export interface ViewSettings {
  view2D: boolean;
  showMeasurements: boolean;
  showWiFiSignals: boolean;
  snapToGrid: boolean;
  snapToWall: boolean;
  floorPlan3DEffect: boolean;
  /** Hour of the day in [0, 24); drives the continuous sun-arc lighting. */
  timeOfDay: number;
  /** Rain or snow falling over the lot, with matching overcast lighting (#189). */
  weather: Weather;
  walkthroughMode: boolean;
  showOutdoor: boolean;
  snapToItems: boolean;
  showMinimap: boolean;
  /** When true, all floors are rendered together (lower floors translucent). */
  showAllFloors: boolean;
  /**
   * Build-mode wall rendering mode.
   *  - 'up'      → every wall and the roof fully visible (orbit around the outside)
   *  - 'cutaway' → walls between the camera and the room hide automatically; roof off
   *  - 'down'    → all exterior walls + interior walls + roof hidden (top-down planning)
   */
  wallDisplay: 'up' | 'cutaway' | 'down';
  /** When true, clicking on the floor drops measurement points. */
  measurementMode: boolean;
  /** When true, the UI plays short Web Audio cues on key actions. */
  soundsEnabled: boolean;
  /** When true (with `soundsEnabled`), EXPLORE plays its ambience: rain on the roof and footsteps (#911). */
  ambienceEnabled: boolean;
  /** When true, a touch device buzzes for a placement, a wall snap and a refusal (#687). */
  hapticsEnabled: boolean;
  /** When true, clicking pairs of floor points draws an interior wall. */
  drawWallMode: boolean;
  /** When true, dragging a rectangle on the 2D plan creates a room zone (#155). */
  drawZoneMode: boolean;
  /** When true, the 2D view overlays a price-density heatmap. */
  showHeatmap: boolean;
  /** When true, the 2D plan of an upper storey shows the floor below faintly (#624). */
  showFloorBelow: boolean;
  /** The View menu's render quality (#760); absent is automatic. */
  renderQuality?: QualityChoice;
  /** When true, every placed item has a name label hovering above it in 3D. */
  showItemLabels: boolean;
  /** When true, animated NPCs wander the active floor. */
  showNpcs: boolean;
  /** When true, security cameras project an animated vision cone on the floor. */
  showCameraVision: boolean;
  /** When true and the house has a sun site, rooms are shaded by their hours of direct sun (#1106). */
  showSunHours?: boolean;
  /** When true, the 2D plan shows the electrical layer: fitting symbols, switch links and a legend (#1112). */
  showElectrical: boolean;
}

export type ThemeKey = 'modern' | 'rustic' | 'minimalist' | 'cozy' | 'tropical';

export type GameMode = 'live' | 'build' | 'buy';

export interface SavedLayoutEntry {
  id: string;
  name: string;
  savedAt: number;
  itemCount: number;
  floorCount: number;
  /** The app version that saved it (#933); absent before stamping or outside a stamped build. */
  savedBy?: string;
}
