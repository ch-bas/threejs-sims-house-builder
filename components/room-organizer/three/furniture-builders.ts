import { type GardenLook, foliageOfType, seasonFoliageHex } from '../lib/seasons';
import { type BuilderContext, type FurnitureBuilder, type ThreeModule, bedPartSoilTop, buildFallback } from './builder-utils';
import { buildToilet, buildBathtub, buildShower, buildWasher } from './builders/builders-bathroom';
import { buildBed, buildNightstand, buildDresser } from './builders/builders-bedroom';
// Catalogue II (#1032)
import {
  buildBlanketBox, buildBunkBed, buildChestOfDrawers, buildCoatStand, buildCot, buildCubeShelving, buildDayBed, buildDisplayCabinet,
  buildFilingCabinet, buildLadderShelf, buildShoeCabinet, buildSideboard, buildSingleBed, buildToyBox, buildVanityTable, buildWineRack,
} from './builders/builders-bedroom-ii';
import { buildCustomPiece } from './builders/builders-custom';
import {
  buildRug, buildPainting, buildVase, buildMirror, buildCurtains,
  buildWallShelf, buildWallClock, buildCandles, buildBooksStack,
} from './builders/builders-decor';
import {
  buildArcFloorLamp, buildAquarium, buildCactus, buildChandelier,
  buildHifiSpeakers, buildIndoorPalm, buildUprightPiano, buildWallLight,
} from './builders/builders-decor-ii';
// The electrical layer (#1112)
import { buildCeilingLight, buildDoubleSocket, buildLightSwitch, buildSocket } from './builders/builders-electrical';
import {
  buildTV, buildComputer, buildWiFi, buildRouter, buildCCTV, buildSecurityCamera, buildTreadmill, buildExerciseBike,
} from './builders/builders-electronics';
import { buildGrabRail, buildLevelAccessShower, buildStairLift, buildWallBed } from './builders/builders-flex';
import {
  buildFirePit, buildGardenShed, buildHammock, buildParasol,
  buildSunLounger, buildSwingSet, buildTrampoline, buildVegetablePatch,
} from './builders/builders-garden-ii';
import { buildFireplace, buildWoodStove, buildColumn, buildRoomDivider } from './builders/builders-hearth';
import { buildFridge, buildStove, buildSink, buildCounter, buildMicrowave } from './builders/builders-kitchen';
// Catalogue II (#1033)
import {
  buildKitchenIsland, buildCookerHood, buildWallCupboard, buildOvenTower, buildAmericanFridge, buildCornerCounter,
  buildDoubleVanity, buildFreestandingBath, buildCornerShower, buildTowelRail, buildMirrorCabinet,
  buildTumbleDryer, buildLaundryBasket, buildRadiator, buildBoiler, buildIroningBoard,
} from './builders/builders-kitchen-ii';
import { buildLamp, buildPendantLight, buildLamppost, buildCeilingFan } from './builders/builders-lighting';
import {
  buildFence, buildPool, buildBbq, buildMailbox, buildBirdbath,
  buildSteppingStone, buildGardenBench, buildPicnicTable, buildPond, buildHotTub, buildCar,
} from './builders/builders-outdoor';
import { buildPerson, buildPet } from './builders/builders-people';
import { buildCatTree, buildPetBed, buildPetBowl, buildPetFlap } from './builders/builders-pets';
import {
  buildPlant, buildFlowerpot, buildTree, buildPineTree, buildBush,
  buildHedge, buildFlowerBed, buildTulips, buildSunflower, buildRoseBush,
} from './builders/builders-plants';
import { buildPumpkin, buildSnowman, buildSpringFlowers, buildStringLights, buildWreath } from './builders/builders-seasonal';
import { buildChair, buildArmchair, buildBench, buildSofa, buildBarStool } from './builders/builders-seating';
// Catalogue II (#1031)
import {
  buildOfficeChair, buildRockingChair, buildRecliner, buildLoveseat, buildCornerSofa, buildChaiseLongue,
  buildOttoman, buildBeanBag, buildHighChair, buildDiningBench, buildRoundDiningTable, buildBistroTable,
  buildConsoleTable, buildFarmhouseTable, buildGlassCoffeeTable, buildBarTable,
} from './builders/builders-seating-ii';
import { buildBookshelf, buildCabinet } from './builders/builders-storage';
import { addDoorHeadTrim, buildDoor, buildWindow, buildStairs } from './builders/builders-structure';
import { buildTableOrDesk } from './builders/builders-tables';
import { placeWallFaceParts, setBackOpening } from './reveals';
import type { PersonSeatPose } from '../lib/person-seat';
import type { FurnitureItem } from '../lib/types';

const BUILDERS: Record<string, FurnitureBuilder> = {
  bed: buildBed,
  chair: buildChair,
  'dining-chair': buildChair,
  armchair: buildArmchair,
  bench: buildBench,
  sofa: buildSofa,
  'bar-stool': buildBarStool,
  table: buildTableOrDesk,
  'dining-table': buildTableOrDesk,
  'coffee-table': buildTableOrDesk,
  'side-table': buildTableOrDesk,
  desk: buildTableOrDesk,
  bookshelf: buildBookshelf,
  cabinet: buildCabinet,
  wardrobe: buildCabinet,
  dresser: buildDresser,
  lamp: buildLamp,
  'floor-lamp': buildLamp,
  plant: buildPlant,
  flowerpot: buildFlowerpot,
  tree: buildTree,
  tv: buildTV,
  computer: buildComputer,
  nightstand: buildNightstand,
  wifi: buildWiFi,
  router: buildRouter,
  cctv: buildCCTV,
  'security-camera': buildSecurityCamera,
  fridge: buildFridge,
  stove: buildStove,
  dishwasher: buildCabinet,
  'kitchen-sink': buildSink,
  'bathroom-sink': buildSink,
  counter: buildCounter,
  microwave: buildMicrowave,
  washer: buildWasher,
  toilet: buildToilet,
  bathtub: buildBathtub,
  shower: buildShower,
  rug: buildRug,
  painting: buildPainting,
  vase: buildVase,
  mirror: buildMirror,
  curtains: buildCurtains,
  'pendant-light': buildPendantLight,
  'ceiling-fan': buildCeilingFan,
  'wall-shelf': buildWallShelf,
  'wall-clock': buildWallClock,
  candles: buildCandles,
  books: buildBooksStack,
  fence: buildFence,
  pool: buildPool,
  'pine-tree': buildPineTree,
  bush: buildBush,
  hedge: buildHedge,
  flowerbed: buildFlowerBed,
  tulips: buildTulips,
  sunflower: buildSunflower,
  'rose-bush': buildRoseBush,
  bbq: buildBbq,
  mailbox: buildMailbox,
  birdbath: buildBirdbath,
  lamppost: buildLamppost,
  'stepping-stone': buildSteppingStone,
  'garden-bench': buildGardenBench,
  'picnic-table': buildPicnicTable,
  pond: buildPond,
  person: buildPerson,
  pet: buildPet,
  stairs: buildStairs,
  door: buildDoor,
  window: buildWindow,
  // Catalogue II (#1031)
  'office-chair': buildOfficeChair,
  'rocking-chair': buildRockingChair,
  recliner: buildRecliner,
  loveseat: buildLoveseat,
  'corner-sofa': buildCornerSofa,
  'chaise-longue': buildChaiseLongue,
  ottoman: buildOttoman,
  'bean-bag': buildBeanBag,
  'high-chair': buildHighChair,
  'dining-bench': buildDiningBench,
  'round-dining-table': buildRoundDiningTable,
  'bistro-table': buildBistroTable,
  'console-table': buildConsoleTable,
  'farmhouse-table': buildFarmhouseTable,
  'glass-coffee-table': buildGlassCoffeeTable,
  'bar-table': buildBarTable,
  // Catalogue II (#1032): bedroom and storage
  'single-bed': buildSingleBed,
  'bunk-bed': buildBunkBed,
  cot: buildCot,
  'day-bed': buildDayBed,
  'vanity-table': buildVanityTable,
  'chest-of-drawers': buildChestOfDrawers,
  'blanket-box': buildBlanketBox,
  'coat-stand': buildCoatStand,
  'shoe-cabinet': buildShoeCabinet,
  sideboard: buildSideboard,
  'display-cabinet': buildDisplayCabinet,
  'filing-cabinet': buildFilingCabinet,
  'cube-shelving': buildCubeShelving,
  'ladder-shelf': buildLadderShelf,
  'wine-rack': buildWineRack,
  'toy-box': buildToyBox,
  // Catalogue II (#1033)
  'kitchen-island': buildKitchenIsland,
  'cooker-hood': buildCookerHood,
  'wall-cupboard': buildWallCupboard,
  'oven-tower': buildOvenTower,
  'american-fridge': buildAmericanFridge,
  'corner-counter': buildCornerCounter,
  'double-vanity': buildDoubleVanity,
  'freestanding-bath': buildFreestandingBath,
  'corner-shower': buildCornerShower,
  'towel-rail': buildTowelRail,
  'mirror-cabinet': buildMirrorCabinet,
  'tumble-dryer': buildTumbleDryer,
  'laundry-basket': buildLaundryBasket,
  radiator: buildRadiator,
  boiler: buildBoiler,
  'ironing-board': buildIroningBoard,
  // Catalogue II (#1035)
  chandelier: buildChandelier,
  'wall-light': buildWallLight,
  'arc-floor-lamp': buildArcFloorLamp,
  'upright-piano': buildUprightPiano,
  aquarium: buildAquarium,
  'hifi-speakers': buildHifiSpeakers,
  cactus: buildCactus,
  'indoor-palm': buildIndoorPalm,
  'sun-lounger': buildSunLounger,
  parasol: buildParasol,
  hammock: buildHammock,
  'swing-set': buildSwingSet,
  trampoline: buildTrampoline,
  'garden-shed': buildGardenShed,
  'vegetable-patch': buildVegetablePatch,
  'fire-pit': buildFirePit,
  // Catalogue II (#1034)
  fireplace: buildFireplace,
  'wood-stove': buildWoodStove,
  column: buildColumn,
  'room-divider': buildRoomDivider,
  // #621
  treadmill: buildTreadmill,
  'exercise-bike': buildExerciseBike,
  'hot-tub': buildHotTub,
  car: buildCar,
  // The player's own furniture (#1110)
  'custom-box': buildCustomPiece,
  // The electrical layer (#1112)
  socket: buildSocket,
  'double-socket': buildDoubleSocket,
  'light-switch': buildLightSwitch,
  'ceiling-light': buildCeilingLight,
  // #1114
  'wall-bed': buildWallBed,
  'grab-rail': buildGrabRail,
  'level-access-shower': buildLevelAccessShower,
  'stair-lift': buildStairLift,
  // #1123
  'pet-bed': buildPetBed,
  'pet-bowl': buildPetBowl,
  'cat-tree': buildCatTree,
  'pet-flap': buildPetFlap,
  // #1121: seasonal pieces
  'spring-flowers': buildSpringFlowers,
  'string-lights': buildStringLights,
  pumpkin: buildPumpkin,
  wreath: buildWreath,
  snowman: buildSnowman,
};

/**
 * `storeyHeight` is the storey's floor-to-ceiling height; ceiling-hung items
 * (the pendant light) hang from it, and default to the classic 3 m storey.
 */
export function createFurnitureModel(
  THREE: ThreeModule,
  item: FurnitureItem,
  hasCollision: boolean,
  storeyHeight?: number,
  /** A door or window's set-back into its reveal (`openingSetback`, #758); 0 elsewhere. */
  revealSetback = 0,
  /**
   * For a barn door or a shuttered window (#1034), the side of its wall that is
   * outdoors (`openingOutsideSide`): where its wall-face parts go. Absent, they
   * stay as built: a barn door as on a partition, shutters on its local −z.
   */
  outsideSide?: -1 | 0 | 1,
  /** A shuttered window's two shutters as built, local −X and +X before mirroring: which fold back (`droppedShutters`); both when absent. */
  shutters?: readonly [boolean, boolean],
  /** A garden piece's season and growth (#1121, #1122); absent draws it as the catalogue does. */
  look?: GardenLook,
  /** A placed person sitting (#1216, `personSeatPose`); absent stands it. */
  seat?: PersonSeatPose | null
): ReturnType<FurnitureBuilder> {
  const foliage = look?.season ? foliageOfType(item.type) : null;
  const ctx: BuilderContext = {
    THREE,
    item,
    hasCollision,
    baseColor: hasCollision ? 0xff0000 : foliage && look?.season ? seasonFoliageHex(item.color, foliage, look.season) : item.color,
    opacity: hasCollision ? 0.7 : 1.0,
    ...(storeyHeight !== undefined ? { storeyHeight } : {}),
    ...(foliage === 'deciduous' && look?.season === 'winter' ? { bare: true } : {}),
    ...(look?.unripe ? { unripe: true } : {}),
    ...(seat ? { seat } : {}),
  };
  // Own keys only: a saved type such as "constructor" would otherwise resolve
  // an Object.prototype member and crash the editor on every load (#568).
  const builder = Object.hasOwn(BUILDERS, item.type) ? BUILDERS[item.type] : undefined;
  const group = (builder ?? buildFallback)(ctx);
  // A door set into a reveal wears a head trim on the facade (#758).
  if (revealSetback !== 0) addDoorHeadTrim(ctx, group);
  setBackOpening(group, revealSetback);
  if (outsideSide !== undefined) placeWallFaceParts(group, outsideSide, item.depth, shutters);
  if (look) growPlant(THREE, group, look);
  return group;
}

/** Wilted leaves (#1122) take on the colour of straw. */
const WILTED = 0x9c8c4e;

/**
 * A plant still growing (#1122) is drawn smaller, from the ground up, inside
 * its catalogue box (which still collides); a wilted one droops, and its
 * green parts yellow. A bed keeps its rim and soil (`markBedPart`): only
 * its planting grows, from the soil.
 */
function growPlant(THREE: ThreeModule, group: ReturnType<FurnitureBuilder>, look: GardenLook): void {
  const growth = look.growth ?? 1;
  if (growth >= 1 && !look.wilted) return;
  const scale = 0.3 + 0.7 * Math.max(0, Math.min(1, growth));
  const droop = look.wilted ? 0.85 : 1;
  let soil = 0;
  for (const child of group.children) soil = Math.max(soil, bedPartSoilTop(child) ?? 0);
  for (const child of group.children) {
    if (bedPartSoilTop(child) !== undefined) continue;
    // Scaled about the point it grows from: the ground, or the bed's soil.
    const { x, y, z } = child.position;
    child.position.set(x * scale, soil + (y - soil) * scale * droop, z * scale);
    child.scale.multiplyScalar(scale).setY(child.scale.y * droop);
  }
  if (!look.wilted) return;
  const straw = new THREE.Color(WILTED);
  group.traverse((node) => {
    const material = (node as { material?: unknown }).material;
    const color = material instanceof THREE.MeshStandardMaterial ? material.color : null;
    if (color && color.g > color.r * 1.1 && color.g > color.b) color.lerp(straw, 0.65);
  });
}
