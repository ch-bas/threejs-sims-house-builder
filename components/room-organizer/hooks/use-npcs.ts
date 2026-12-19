import { useEffect, useRef } from 'react';
import { type FigureSun, NO_FIGURE_SUN, figureSlopeScale, figureSun } from '../lib/contact-shadow';
import { DOZE_EASE, type FacePose, blinkAt, blinkCycle, dozeAngles, easeToward, hash01, mouthAt, restingFace, smileAt } from '../lib/face-motion';
import { floorKeepOut } from '../lib/floor-keep-out';
import { COOK_TYPES, type GardenChore, gardenChoreSpots } from '../lib/garden-chores';
import { type NpcBody, type NpcHandOff, type PlayerBody, createNpcBody, moveNpcBody, seatTakenByPlayer } from '../lib/npc-bodies';
// Garden walkers (#913).
import { type Chat, chatOver, CHAT_CHANCE, headingTo, inChatRange, startChat, stepChat } from '../lib/npc-chat';
import { type NpcBuilding, findGardenSeats, findGardenSpots, gardenNavInput, gardenOpen, gardenSignature, indoorOnly, onTheLot, standGardenSeats } from '../lib/npc-garden';
import {
  type NeedKind,
  type NeedSpot,
  type NpcNeeds,
  decayNeeds,
  findNeedSpots,
  pickMealSpot,
  pickNeedSpot,
  randomNeeds,
  refillNeed,
  sitsToEat,
} from '../lib/npc-needs';
import {
  MAX_PATH_POINTS,
  NPC_RADIUS,
  type NpcNav,
  buildNpcNav,
  cellAt,
  cellX,
  cellZ,
  cutOffOutside,
  findNpcPath,
  isFreeAt,
  nearestFreeCell,
  nearestIndoorCell,
  npcGroundY,
  npcNavSignature,
  pickDestination,
  randomFreeCell,
  seatGround,
} from '../lib/npc-path';
import { type NeedBias, NO_BIAS, isSleepHour, needBias } from '../lib/npc-schedule';
import { type NpcSeat, freeNpcSeats, isBedType } from '../lib/npc-seats';
import { FEET_KEEP, type RootTrack, START_ROOM, STEP_FADE, TURN_PACE, approachStride, quarterTurnFor, setsOffStraight } from '../lib/npc-steps';
import { READ_FOREARM_LIFT, READ_HEAD_BOW } from '../lib/paper-hold';
import { PERSON_MEASURES, isChildBody } from '../lib/person-measures';
import { sitLift as seatSitLift } from '../lib/seat-surface';
import { floorElevation, storeyHeight } from '../lib/storeys';
import { type GroupPlace, type TableSitFrames, tableSitPlaces } from '../lib/table-sit';
import { type WalkerPosition, resolveWalkerStep, sightBlocked } from '../lib/walk-collision';
import { LOOP_SECONDS, STROLL_PACE, seatedClip, standingClip, clipForUse } from '../lib/walker-activity';
import { WALKER_CARD_INTERVAL, type WalkerCards, type WalkerDoing, bubbleNeed, moodColour, moodSize, strandedNeeds, walkerMood } from '../lib/walker-card';
import { disposeObject } from '../three/builder-utils';
import { type HumanFigureRig, buildHumanFigure, poseWalk } from '../three/builders/human-figure';
import { type FigureContacts, createFigureContacts, detachFigureContact, figureSunOf, groundFigureContact } from '../three/contact-shadow';
import { bodyNamed } from '../three/extra-people';
import { computeSiteSkyProfile, computeSkyProfile } from '../three/lighting';
import { type NeedBubble, type NeedBubbleAtlas, buildNeedBubble, createNeedBubbleAtlas, showNeedBubble } from '../three/need-bubbles';
import {
  PEOPLE_CLIPS,
  type PeopleModel,
  type PersonBody,
  clonePerson,
  findClip,
  getPeopleModel,
  pickBody,
  tableSitFrames,
  upperBodyOver,
} from '../three/people-model';
import { type PersonFace, createPersonFace, poseFace } from '../three/person-face';
import { setWatchedTvs } from '../three/tv-screens';
import { type StepMotions, lockFeet, releaseFeet, restoreLegs, rootStep, stepMotions, stopAhead, walkerFeet, wholeTurn } from '../three/walker-feet';
import { type WalkerMoods, createWalkerMoods } from '../three/walker-moods';
import { type ReadingBones, type WalkerProps, createNewspaper, createWalkerProps, findReadingBones, holdNewspaper } from '../three/walker-props';
import { gardenChoreDone, gardenChoreWanted } from './garden-store';
import { roomMoodModule, useRoomMoodModule } from './room-mood-module';
import { layoutStore } from './use-layout-store';
import { useReducedMotion } from './use-reduced-motion';
import type { ZoneMoodShift } from '../lib/room-mood';
import type { FurnitureItem, InteriorWall, SunSite, Weather } from '../lib/types';
import type { FrameBudget } from '../three/frame-budget';
import type { ShapedBody, WalkerExpression } from '../three/walker-faces';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('../three/three-runtime');


const NPC_TAG = 'npc';

/**
 * What a walker is doing. `walk` follows its route and stops when the way
 * ahead is blocked; the seat modes walk the last stretch into a seat
 * (ignoring its footprint), turn, sit, and later get up and step back out.
 */
export type NpcMode =
  | 'walk'
  | 'pause'
  | 'blocked'
  | 'settle'
  | 'turn'
  | 'sitDown'
  | 'seated'
  | 'standUp'
  | 'leaveSeat';

export interface NpcState {
  group: ThreeNS.Group;
  position: { x: number; z: number };
  speed: number;
  /** Height relative to the 1.75 m figure. */
  scale: number;
  mode: NpcMode;
  /** Walk-cycle phase driving the procedural limb swing. */
  phase: number;
  /** Seconds left in the current timed mode (pause, blocked, sitting). */
  pause: number;
  /**
   * Rigged figure only: seconds a stop keeps repainting while the pose
   * settles from the stride into the standing pose (#400).
   */
  repaintSettle: number;
  /** The seat this walker has claimed, from heading for it until it has left. */
  seat: NpcSeat | null;
  /** The spot the seat modes walk straight to (into the seat and back out). */
  target: { x: number; z: number };
  /** How far the root is lifted while sitting (seats higher than the clip's). */
  lift: number;
  /** Procedural figure only. */
  rig: HumanFigureRig | null;
  /** Rigged figure only: the mixer and its walk / standing clips. */
  anim: NpcAnimation | null;
  /** The route to the current destination, as x, z pairs (#452). */
  path: Float32Array;
  pathLength: number;
  /** The waypoint being walked to. */
  pathIndex: number;
  /**
   * The nav cell the route leads to, -1 for none. A route longer than the
   * path buffer stops short of it, and is continued from there.
   */
  destination: number;
  /** Where the destination cell's centre is. */
  goal: { x: number; z: number };
  /** Heading that faces the furniture at the destination; NaN for open floor. */
  arrivalHeading: number;
  /** Heading to turn to while standing at a stop (the last arrival's); NaN keeps the current one. */
  standHeading: number;
  /** Seconds spent walking without getting anywhere; past `STUCK_SECONDS` it gives up. */
  stuck: number;
  /** What the player bumps into and can't sit on (#585); moved with the walker every step. */
  body: NpcBody;
  /** Hunger, energy, fun and hygiene, running down (#617, #904). */
  needs: NpcNeeds;
  /** The need the trip under way (or the seat headed for) is to meet; null for a wander. */
  seeking: NeedKind | null;
  /** The need being met at this stop or in this seat, topped up while it lasts. */
  using: NeedKind | null;
  /** Sleeping in a bed or on a sofa at night (#907): up after `SLEEP_SECONDS`, at morning, or for the player. */
  asleep: boolean;
  /** #906: the walker's card id (its group's `userData.walkerId`), its name's seed, and its thought bubble. */
  id?: number;
  nameSeed?: number;
  /** #1207: the body it was asked to wear (a career client), by name; else the seed's pick. */
  wear?: string;
  bubble?: NeedBubble;
  /** #906: the needs nothing it can reach meets (`strandedNeeds`), refreshed at each stop and floor edit. */
  stranded?: number;
  /** #910: the TV the trip under way is to watch (its item id), set with `seeking`; null for anything else. */
  tvFor?: string | null;
  /** #910: the TV it is watching now, lit while it does; null when it isn't. */
  watching?: string | null;
  /** #1125: how the room it stopped in moves its mood (`walkerMoodShift`); 0 on the move and outside every zone. */
  roomMood?: number;
  /** A garden chore (#1121): the one it is doing or heading to, and the one its next trip is for. */
  chore?: GardenChore | null;
  careSpot?: NeedSpot | null;
  nextChore?: GardenChore | null;
  nextCareSpot?: NeedSpot | null;
  /** #1195: the chat it is in, shared with the other walker; null or absent for none. */
  chat?: NpcChat | null;
  /** #1194: on the phone (a call, a text, standing or sitting): the card says so, a call moves the mouth. */
  phone?: 'call' | 'text' | null;
  /** #1194: out on the lot the walk is a stroll. */
  strolling?: boolean;
  /** #1195: whether this stop's one chance at a chat has been taken. */
  chatTried?: boolean;
  /** #1194: seconds before it waves at the player again. */
  greetCooldown?: number;
  /** Seconds of a greeting's wave left to play (#1194); absent when not waving. */
  waveLeft?: number;
  /** #1196: the face's clock, its eased pose, and seconds of smile left. */
  face?: NpcFace;
  /** #1209: the expression it wears, its eased face, and seconds of looking pleased left. */
  expression?: NpcExpression;
  /** #1205: the newspaper it reads on the sofa, a hidden child of its group until then; freed with the walker. */
  paper?: ThreeNS.Mesh | null;
  /**
   * #1203: the seat it heads for (or sits in) is sat down on from the side
   * with the table clips (`NpcSeat.tableIn`), decided as it sets off.
   */
  tableWay?: boolean;
  /** #1203 review: the table clips' places for the seat last asked about (`tablePlaces`). */
  tablePlan?: { seat: NpcSeat; frames: TableSitFrames; places: TablePlaces };
  /** #1204: a start, a stop or a quarter turn under way with the library's clips; absent or null for none. */
  step?: NpcStep | null;
  /** #1204: the last strides before a stop, stretched or shrunk by this to end on the spot; absent for none. */
  approach?: number;
  /** #1204: a foot is held on the floor (a step under way, or its standing foot not yet lifted). */
  feetHeld?: boolean;
  /** #1204: seconds a standing foot stays held after the step (FEET_KEEP), then the stand clip has the feet. */
  feetKeep?: number;
  /** #1204: where the feet were held last frame: a walker moved further at once lets them go. */
  feetAt?: { x: number; z: number };
  /** #1204: the walk's clip time last frame, to see it pass the stop's entry. */
  walkTimeBefore?: number;
}

/**
 * #1204: a step clip playing. The walker's group follows its root (lib/npc-steps):
 * a start's and a stop's travel move it along its route, a turn's turn it.
 */
export interface NpcStep {
  kind: 'start' | 'stop' | 'turn';
  action: ThreeNS.AnimationAction;
  root: RootTrack;
  /** The clip time the group was last moved to. */
  at: number;
  /** A turn: how much of the clip's quarter turn (the turn wanted over the clip's), and the heading it ends on. */
  turnScale: number;
  heading: number;
  /** A stop: its steps' length against the clip's, so it ends on the spot. */
  stride: number;
  /**
   * A turn: what plays once it is over (the stop's clip, a chat's turn);
   * null for the stand clip, or the walk set off with. A start: the walk,
   * once it fades in.
   */
  after: ThreeNS.AnimationAction | null;
}

/** #1209: a walker's expression (lib/npc-expression), eased onto its face (three/walker-faces). */
export type NpcExpression = WalkerExpression;

/** Two walkers' chat (#1195): the turn-taking (lib/npc-chat) and who is in it. */
export interface NpcChat {
  chat: Chat;
  members: readonly [NpcState, NpcState];
}

/** A walker's face in motion (#1196). */
export interface NpcFace {
  /** Seconds the face has run: blinks and syllables are functions of it. */
  time: number;
  /** The pose written last, eased toward the next. */
  pose: FacePose;
  /** Seconds of smile left, out of `smileLength`. */
  smileLeft: number;
  smileLength: number;
  /** The walker's blink gaps and their sum (`blinkCycle`), worked out once. */
  blinks: Float32Array;
  /** #1206 review: 0 awake, 1 nodded off in its seat asleep. */
  doze?: number;
}

/** The everyday clips a walker plays when its body has them (#1194, three/people-model PEOPLE_CLIPS). */
export type NpcExtraClip =
  | 'idleLook'
  | 'yawn'
  | 'talk'
  | 'listen'
  | 'phoneTalk'
  | 'phoneText'
  | 'work'
  | 'sitTable'
  | 'sitPhone'
  | 'sitRead'
  | 'sitDownTable'
  | 'standUpTable'
  | 'stroll'
  | 'wave'
  | 'walkStart'
  | 'walkStop'
  | 'turnLeft'
  | 'turnRight';

export interface NpcAnimation {
  mixer: ThreeNS.AnimationMixer;
  walk: ThreeNS.AnimationAction;
  stand: ThreeNS.AnimationAction[];
  /** Played now and then at a stop: dance, reach, pick something up. */
  activities?: ThreeNS.AnimationAction[];
  /** One-shot clips for using things (#617): reaching into the fridge, taking a book. */
  interact?: ThreeNS.AnimationAction | null;
  pickUp?: ThreeNS.AnimationAction | null;
  sit?: NpcSitAnimation | null;
  current: ThreeNS.AnimationAction;
  /** #1194: the everyday clips the body has; absent for one it lacks (the clips file not in). */
  extra?: Partial<Record<NpcExtraClip, ThreeNS.AnimationAction>>;
  /** #1196: the face's bones; null for a body without a face rig. */
  face?: PersonFace | null;
  /** #1206 review: the neck and the head a sleeper nods off with; null for a body without them, absent until looked up. */
  dozeBones?: [ThreeNS.Object3D, ThreeNS.Object3D] | null;
  /** #1205 review: the forearms that come up to hold the paper; null without them, absent until looked up. */
  readArms?: [ThreeNS.Object3D, ThreeNS.Object3D] | null;
  /** #1205 review: 0 arms as the clip has them, 1 up holding the paper. */
  readLift?: number;
  /** #1209: the body's face shapes; null for a body without them, absent until looked up. */
  faceShapes?: NonNullable<ShapedBody['faceShapes']> | null;
  /** The body's measures (people-model): hips behind the feet and seat height when seated, walk clip speed; at 1.75 m. */
  sitHipBack?: number;
  sitSurfaceHeight?: number;
  /** #1197: a child's body: on a cushioned seat it sits on the cushion, not into it (`sitLift`). */
  child?: boolean;
  walkClipSpeed?: number;
  strollClipSpeed?: number;
  /** The body (`PersonBody.name`) the walker wears: the everyday clips that come later are its (#1194). */
  bodyName?: string;
  /** The mixer time the last cross-fade ends at (#1211): a walker is given its own body only once it has. */
  fadeEnds?: number;
  /** #1205: the hands that hold a newspaper and the head it is turned to; null for a body without them. */
  reading?: ReadingBones | null;
  /** #1203: what the table clips do to the hips (`tableSitFrames`); null or absent for a body without them. */
  tableSit?: TableSitFrames | null;
  /** #1204: the step clips without their root, and the roots (three/walker-feet); null or absent for a body without them. */
  steps?: StepMotions | null;
}

export interface NpcSitAnimation {
  down: ThreeNS.AnimationAction;
  idle: ThreeNS.AnimationAction[];
  up: ThreeNS.AnimationAction;
}

/** A storey's seats by `NpcSeat.key`. */
export type NpcSeats = ReadonlyMap<string, NpcSeat>;
const EMPTY_SEATS: NpcSeats = new Map();

const FADE_SECONDS = 0.35;
/** A walker this close to a chore's spot has reached it (#1121). */
const CHORE_REACH = 0.6;
/** Close enough to a waypoint to head for the next one. */
const WAYPOINT_REACHED = 0.15;
/** How fast a walker turns (radians per second): it rounds corners, never snaps. */
const TURN_RATE = 7;
/** Under this fraction of the intended stride counts as not getting anywhere. */
const STUCK_PROGRESS = 0.25;
const STUCK_SECONDS = 2;
/** Walkers don't pick a stop closer than this to another's. */
const PERSONAL_SPACE = 0.9;
const EMPTY_WALLS: readonly InteriorWall[] = [];
/** Another walker this close and roughly ahead stops this one. */
const BLOCKING_GAP = 0.85;
/** A walker and the player (0.3 m) never come closer than this, centre to centre (#585). */
const PLAYER_GAP = NPC_RADIUS + 0.3;
/** New walkers appear at least this far from the player (#585), in the tries it takes. */
const SPAWN_CLEARANCE = 1.2;
const SPAWN_TRIES = 24;
/** cos of the half-angle of the cone a walker watches for other people. */
const NPC_VIEW_COS = 0.6;
const BLOCKED_SECONDS = [0.7, 1.4] as const;
const SEAT_CHANCE = 0.35;
const SEATED_SECONDS = [5, 11] as const;
/** A rest in the sofa or a programme on TV takes longer than a sit down (#617). */
const SEATED_USE_SECONDS = [8, 14] as const;
/**
 * A night's sleep, in real seconds (#907): then the sleeper gets up and
 * wanders a while, so a fixed night clock doesn't pin everyone in bed.
 */
const SLEEP_SECONDS = [60, 90] as const;
/** The player standing this close to a sleeper's spot (m) wakes it: the bed is theirs (#907). */
const PLAYER_WAKE_GAP = 1.2;
/** Standing at something that meets a need with no clip to play: the TV, or a procedural figure. */
const STAND_USE_SECONDS = [4, 7] as const;
const NO_SPOTS: readonly NeedSpot[] = [];
/** Re-plans tried, after a wait, for a way that isn't blocked. */
const UNBLOCK_TRIES = 12;
/** Close enough to the spot inside a seat (or back out of it). */
const SEAT_SPOT_REACHED = 0.01;

/** What `stepNpcs` found changed this frame. */
export const NPC_STILL = 0;
/** A pose changed: repaint. */
export const NPC_REPAINT = 1;
/**
 * A walker moved: repaint. Walkers cast no shadow (#670), so a move never
 * recomputes the shadow map, which only static casters fill.
 */
export const NPC_MOVED_REPAINT = 2;
type NpcChange = typeof NPC_STILL | typeof NPC_REPAINT | typeof NPC_MOVED_REPAINT;

export interface UseNpcsOptions {
  enabled: boolean;
  /** Walkers per storey. */
  count?: number;
  threeModuleRef: React.MutableRefObject<ThreeModule | null>;
  sceneRef: React.MutableRefObject<ThreeNS.Scene | null>;
  /**
   * The building: its storeys' items, partitions and keep-out (porch,
   * stairwells, the corner cut) are what the walkers walk around; on the
   * ground storey the lot, its surfaces and the street too (#913).
   */
  building: NpcBuilding;
  /**
   * The storeys drawn now, as an inclusive range of indices (#580). Their
   * walkers are shown and walk; a storey drawn for the first time gets its
   * walkers then. The others' walkers are parked, hidden, where they stood.
   */
  shownFrom: number;
  shownTo: number;
  /**
   * True once people-rb.glb has loaded. Flipping it re-spawns the walkers as
   * rigged figures, each in the first body on its skeleton; until then (or
   * if it never loads) they're procedural.
   */
  riggedModelReady?: boolean;
  /**
   * True once people-rb-more.glb's bodies are settled (#1211): each walker
   * is given its own body in place (`redressNpc`), without a respawn.
   */
  bodiesReady?: boolean;
  /**
   * True once people-rb-clips.glb is settled (#1194): walkers dressed before
   * it take its clips in place, without a respawn.
   */
  everydayClipsReady?: boolean;
  /** #1207, #1197: how many files of work or child bodies are in (a walker asked for one takes it in place as each comes). */
  extraBodiesIn?: number;
  /** #1197: the children's file failed: a child held out of the arrival comes in as a stand-in. */
  childrenFailed?: boolean;
  /** Request a render on the next animation frame (render-on-demand). */
  invalidate?: () => void;
  /** The scene's frame budget the walk runs on (#671). */
  addDecorativeStep: FrameBudget['add'];
  /**
   * Shared with the walkthrough (#585): the walkers read where the player
   * stands and sits, and publish their own bodies for the player's resolve.
   */
  handOff?: NpcHandOff;
  /**
   * The hour of the day the walkers keep (#907), read every step: a ref
   * written by a store subscription, so a clock tick never re-runs the
   * spawn effect. NaN or absent: no clock.
   */
  clock?: { readonly current: number };
  /**
   * Calls `listener` whenever the hour changes, after `clock` has it (#670):
   * the walkers' sun streaks follow the hour even with no walk step running
   * (reduced motion). Returns the unsubscribe.
   */
  subscribeClock?: (listener: () => void) => () => void;
  /** The walker card (#906): a tap selects a walker, and the walk publishes its needs at 2 Hz. */
  cards?: WalkerCards;
  /** Photo mode (#906): the thought bubbles stay hidden, so photos stay clean. */
  hideBubbles?: boolean;
  /** The weather (#913): in rain or snow the walkers keep out of the garden. */
  weather?: Weather;
  /**
   * A household moving in (#1030): while set, the ground storey's walkers
   * are `count` people who appear at `at` (outside the front door) and walk
   * in, and no other storey spawns any. A new `key` brings them in again.
   */
  arrival?: NpcArrival | null;
}

/** Who walks in, and from where (#1030). */
export interface NpcArrival {
  readonly key: number;
  readonly count: number;
  readonly at: { readonly x: number; readonly z: number };
  /** #1207: each one's body, by name (the brief's own faces); absent, the walkers' usual picks. */
  readonly bodies?: readonly string[];
  /** #1197: each one's size against its body's (a child by its age); absent or null, the walkers' usual variety. */
  readonly scales?: readonly (number | null)[];
}

/**
 * One storey's walkers (#580), keyed by the floor's id: a floor switch, a
 * climb in EXPLORE or a storey-height edit keeps them, and only a storey
 * that is deleted (or walkers turned off) loses them.
 */
export interface StoreyWalkers {
  npcs: NpcState[];
  /**
   * #1197: the household's children whose bodies aren't in yet, kept out
   * of the arrival until they are (never drawn as a grown-up who shrinks):
   * `admitLatecomers` brings them in at the door then, or as a stand-in
   * when the file failed.
   */
  latecomers?: Latecomer[];
  nav: NpcNav | null;
  /** `npcNavSignature` plus the footprint: equal ones build the same nav. */
  signature: string | null;
  seats: NpcSeats;
  /** What on the floor meets the walkers' needs (#617), rebuilt with the seats. */
  spots: readonly NeedSpot[];
  /** The items the seats were found in, so a new array rebuilds them. */
  seatItems: readonly FurnitureItem[] | null;
  /** The seats and spots indoors, for while the garden is closed (#913); the same as `seats`/`spots` without a lot. */
  indoor: { seats: NpcSeats; spots: readonly NeedSpot[] };
  floorY: number;
  /** #617: the highest a mood diamond's centre goes indoors: under the storey's ceiling. */
  moodCeilingY: number;
  /** The storey's index now: a floor added below moves it up. */
  index: number;
  shown: boolean;
  /**
   * Garden walkers (#913): the ground storey while another is drawn. Its
   * walkers out on the lot (seen with the outside) keep walking and showing;
   * those indoors stay parked, and one that comes in parks at the door.
   */
  outdoorsOnly: boolean;
  /** The walkers stepped while `outdoorsOnly`, refilled each step (no allocation). */
  outside: NpcState[];
}

/** What the walkers need from the scene while they exist. */
interface NpcStage {
  THREE: ThreeModule;
  scene: ThreeNS.Scene;
  people: PeopleModel | null;
  /** The thought bubbles' atlas (#906), freed with the walkers. */
  bubbles: NeedBubbleAtlas | null;
  /** The mood diamonds (#617): one instanced mesh for every walker, freed with the walkers. */
  moods: WalkerMoods | null;
  /** The discs under the walkers' feet (#670), freed with the walkers. */
  contacts: FigureContacts | null;
  /** #1205: what the walkers hold (the newspaper's shape and page), freed with the walkers. */
  props?: WalkerProps | null;
  /** The next walker's look and name seed (#906): in order across the house, so no two share a name. */
  nextSeed: number;
  /** #1211: the model whose bodies some walkers still wait (a fade) to put on; null for none. */
  redressing?: PeopleModel | null;
}

/**
 * Sprinkles a few human figures onto each storey that is drawn and walks
 * them around its furniture, partitions, stairs and keep-out between spots
 * worth stopping at (#452). Each storey's walkers are spawned once, the
 * first time it is drawn (#580); editing the floor re-routes them (and steps
 * any the edit landed on into free space) without respawning, and a storey
 * that stops being drawn parks its walkers, hidden, until it is drawn again.
 */
export function useNpcs(options: UseNpcsOptions): void {
  const {
    enabled, count = 3, threeModuleRef, sceneRef, building, shownFrom, shownTo,
    riggedModelReady = false, bodiesReady = false, everydayClipsReady = false, extraBodiesIn = 0, childrenFailed = false, invalidate, addDecorativeStep, handOff, clock, subscribeClock, cards, hideBubbles = false, weather,
    arrival = null,
  } = options;
  // A household moving in (#1030) is everyone there is: no storey spawns strangers meanwhile.
  const spawnCount = arrival ? 0 : count;
  const reducedMotion = useReducedMotion();
  // #1125: the rooms' cosiness, loaded with the walkers; it syncs them again once here.
  const moodModule = useRoomMoodModule(enabled);
  const storeysRef = useRef(new Map<string, StoreyWalkers>());
  const stageRef = useRef<NpcStage | null>(null);
  // Photo mode (#906): read as the bubbles' atlas is made.
  const hideBubblesRef = useRef(hideBubbles);
  hideBubblesRef.current = hideBubbles;
  // Read by `sync`, which runs from both effects below.
  const inputsRef = useRef({ building, shownFrom, shownTo, count: spawnCount, invalidate, handOff, clock, subscribeClock, cards, weather });
  inputsRef.current = { building, shownFrom, shownTo, count: spawnCount, invalidate, handOff, clock, subscribeClock, cards, weather };

  // #670: points the walkers' sun streaks at the sun of the hour and the
  // weather now; true when they changed (repaint). Set by the lifecycle effect.
  const sunRef = useRef<() => boolean>(() => false);

  // Brings the storeys' walkers in line with the building and the storeys
  // drawn: spawn, re-route, re-seat, lift or lower, show or park, remove.
  const syncRef = useRef<() => void>(() => {});
  syncRef.current = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const inputs = inputsRef.current;
    const player = inputs.handOff?.player.present ? inputs.handOff.player : null;
    // Garden walkers (#913): spawned and re-routed with the garden as it is now.
    const open = gardenOpen(inputs.weather, inputs.clock?.current ?? Number.NaN);
    if (syncNpcStoreys(storeysRef.current, stage, inputs.building, inputs.shownFrom, inputs.shownTo, inputs.count, player, open)) {
      inputs.invalidate?.();
    }
    // The hour may have moved on with no step to see it (reduced motion).
    if (sunRef.current()) inputs.invalidate?.();
    // #1209: standing still, each face shows its expression at once.
    if (reducedMotion && settleExpressions(storeysRef.current, inputs.clock?.current ?? Number.NaN)) inputs.invalidate?.();
    if (inputs.handOff) publishBodies(inputs.handOff, storeysRef.current);
    // #910: a parked walker's TV goes off with it.
    if (lightWatchedTvs(stage.scene, storeysRef.current)) inputs.invalidate?.();
    if (stage.moods && drawMoods(stage.moods, storeysRef.current, inputs.cards?.selected() ?? null, moodsHidden(stage, inputs.handOff))) inputs.invalidate?.();
    // A walker parked or gone closes its card, with or without a step (reduced motion).
    if (inputs.cards && inputs.cards.selected() !== null) publishCard(inputs.cards, storeysRef.current);
  };

  useEffect(() => {
    if (!enabled) return undefined;
    const THREE = threeModuleRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) return undefined;
    const storeys = storeysRef.current;
    const bubbles = createNeedBubbleAtlas(THREE);
    bubbles.hidden = hideBubblesRef.current;
    const contacts = createFigureContacts(THREE);
    const moods = createWalkerMoods(THREE, scene);
    const props = createWalkerProps(THREE);
    stageRef.current = { THREE, scene, people: riggedModelReady ? getPeopleModel() : null, bubbles, contacts, moods, props, nextSeed: 0 };
    // #670: the walkers' sun streaks follow the hour and the weather, set
    // only when either changes: from the walk step, the clock's own
    // subscription and the weather (so reduced motion's standing walkers
    // follow too), each streak cut to where it can reach from its walker.
    let sunKey = '';
    const followSun = (): boolean => {
      const hour = inputsRef.current.clock?.current ?? Number.NaN;
      const weather = inputsRef.current.weather ?? 'clear';
      // The true sun's site (#1106), read live like the clock.
      const site = layoutStore.getState().layout.sunSite ?? null;
      const key = `${hour}|${weather}|${site ? JSON.stringify(site) : ''}`;
      if (key === sunKey) return false;
      sunKey = key;
      if (!contacts.setSun(walkerSun(hour, weather, site))) return false;
      for (const storey of storeys.values()) {
        if (storey.nav) for (const npc of storey.npcs) groundContact(npc, storey.nav, storey.floorY);
      }
      return true;
    };
    sunRef.current = followSun;
    followSun();
    // #1209: the expressions' code; still faces (reduced motion) show theirs as it lands.
    loadWalkerFaces().then(
      () => {
        if (reducedMotion && settleExpressions(storeys, inputsRef.current.clock?.current ?? Number.NaN)) inputsRef.current.invalidate?.();
      },
      (error: unknown) => console.warn('No walker expressions', error)
    );
    const stopClock = inputsRef.current.subscribeClock?.(() => {
      if (followSun()) inputsRef.current.invalidate?.();
      // #1209: the late hour shows on still faces too (reduced motion).
      if (reducedMotion && settleExpressions(storeys, inputsRef.current.clock?.current ?? Number.NaN)) inputsRef.current.invalidate?.();
    });
    // A new true-sun site (#1106) turns the streaks too, walkers standing still or not.
    const stopSite = layoutStore.subscribe((state, previous) => {
      if (state.layout.sunSite !== previous.layout.sunSite && followSun()) inputsRef.current.invalidate?.();
    });
    // Spawns, and poses, the walkers of the storeys drawn now, outside the
    // budget: a paused one (a hidden tab adopting another tab's house) would
    // leave them unposed until it runs.
    syncRef.current();

    // The open walker card (#906): filled at once on a tap, then twice a second.
    let cardClock = 0;
    const fillCard = () => {
      const shownCards = inputsRef.current.cards;
      if (shownCards && shownCards.selected() !== null) publishCard(shownCards, storeys);
    };
    // #617: the mood diamonds show while a card is open, and go with it.
    const showMoods = (): boolean => drawMoods(moods, storeys, inputsRef.current.cards?.selected() ?? null, moodsHidden(stageRef.current, inputsRef.current.handOff));
    const stopCards = inputsRef.current.cards?.subscribe(() => {
      if (inputsRef.current.cards?.snapshot() === null) fillCard();
      if (showMoods()) inputsRef.current.invalidate?.();
    });
    // One step of the walk, on the scene's frame budget (#671); true asks for
    // a repaint. Parked storeys don't step.
    const step = (delta: number): boolean => {
      let change: NpcChange = NPC_STILL;
      // #1211: the walkers that were mid-fade when their own bodies came.
      const stageNow = stageRef.current;
      if (stageNow?.redressing && redressWalkers(stageNow, storeys, stageNow.redressing, false)) change = NPC_REPAINT;
      const seen = inputsRef.current.handOff?.player;
      const hour = inputsRef.current.clock?.current ?? Number.NaN;
      const open = gardenOpen(inputsRef.current.weather, hour);
      for (const storey of storeys.values()) {
        if ((!storey.shown && !storey.outdoorsOnly) || !storey.nav || storey.npcs.length === 0) continue;
        // Garden walkers (#913): a closed garden leaves its seats and spots out.
        const using = open ? storey : storey.indoor;
        if (storey.nav.outdoorOpen !== open) {
          storey.nav.outdoorOpen = open;
          // What each walker can't find changes with it (#906).
          if (storey.nav.outdoor) for (const npc of storey.npcs) refreshStranded(npc, storey.nav, using.spots);
        }
        // The player is one more person on its own storey (#585).
        const player = seen?.present && seen.floorIndex === storey.index ? seen : null;
        // The pet on this storey (#1123).
        // Up on its bed or perch, or busy at its bowl, it is in nobody's way.
        const sharedHandOff = inputsRef.current.handOff;
        const shownPet = sharedHandOff && !sharedHandOff.petSettled ? sharedHandOff.pet : null;
        const pet = shownPet && shownPet.floorIndex === storey.index ? shownPet : null;
        // The delivery on the lot (#1207).
        const shownVisitor = sharedHandOff?.visitor ?? null;
        const visitor = shownVisitor && shownVisitor.floorIndex === storey.index ? shownVisitor : null;
        // (Not the parked walkers of a storey not drawn, #913.)
        if (storey.shown && revealHeld(storey.npcs, player)) {
          change = NPC_MOVED_REPAINT;
          const shared = inputsRef.current.handOff;
          if (shared) publishBodies(shared, storeys);
        }
        // Repaint only when a pose changed. Walkers cast no shadow (#670):
        // their steps never recompute the shadow map (#400, #668).
        if (storey.shown) {
          change = Math.max(change, stepNpcs(storey.npcs, delta, storey.nav, storey.floorY, Math.random, using.seats, player, using.spots, hour, pet, visitor)) as NpcChange;
          continue;
        }
        // Garden walkers (#913), their storey not drawn: only those out on the lot walk.
        const outside = storey.outside;
        outside.length = 0;
        for (const npc of storey.npcs) if (npc.group.visible) outside.push(npc);
        if (outside.length === 0) continue;
        change = Math.max(change, stepNpcs(outside, delta, storey.nav, storey.floorY, Math.random, using.seats, player, using.spots, hour, pet, visitor)) as NpcChange;
        if (parkComingIn(outside, storey.nav)) {
          change = NPC_MOVED_REPAINT;
          const shared = inputsRef.current.handOff;
          if (shared) publishBodies(shared, storeys);
        }
      }
      if (followSun() && change === NPC_STILL) change = NPC_REPAINT;
      // #910: the TVs being watched glow (an emissive write, no light).
      if (lightWatchedTvs(scene, storeys) && change === NPC_STILL) change = NPC_REPAINT;
      if (showMoods() && change === NPC_STILL) change = NPC_REPAINT;
      cardClock += delta;
      if (cardClock >= WALKER_CARD_INTERVAL) {
        cardClock = 0;
        fillCard();
      }
      return change !== NPC_STILL;
    };
    // Reduced motion (#436): the spawn pose is all; they stand where they
    // spawned, with no loop and no wandering.
    const removeStep = reducedMotion ? () => {} : addDecorativeStep(step);

    return () => {
      removeStep();
      stopClock?.();
      stopSite();
      sunRef.current = () => false;
      stopCards?.();
      inputsRef.current.cards?.close();
      for (const storey of storeys.values()) removeNpcs(scene, storey.npcs);
      storeys.clear();
      // #910: nobody is watching any more.
      watchedScratch.clear();
      setWatchedTvs(scene, watchedScratch);
      bubbles.dispose();
      contacts.dispose();
      moods.dispose();
      props.dispose();
      const shared = inputsRef.current.handOff;
      if (shared) shared.bodies = [];
      stageRef.current = null;
      // Nothing else consumes showNpcs, so without an explicit repaint the
      // removed NPCs stay painted in the last frame until something
      // unrelated invalidates (#119).
      invalidate?.();
    };
  }, [enabled, riggedModelReady, invalidate, addDecorativeStep, threeModuleRef, sceneRef, reducedMotion]);

  // Declared after the lifecycle effect: a re-spawn (the rigged model
  // arriving) has already happened when this runs.
  useEffect(() => {
    syncRef.current();
  }, [building, shownFrom, shownTo, spawnCount, moodModule]);

  // The household walks in (#1030): after the lifecycle and sync effects,
  // and on the lifecycle's own keys too, so a re-spawn (the rigged model
  // arriving) brings them in again rather than leaving nobody.
  const arrivalKey = arrival?.key ?? null;
  const arrivalRef = useRef(arrival);
  arrivalRef.current = arrival;
  // The key the household last came in under: when the arrival ends, the
  // ground storey's walkers go back to the usual ones (review #4).
  const arrivedRef = useRef<number | null>(null);
  useEffect(() => {
    const coming = arrivalRef.current;
    const stage = stageRef.current;
    if (!enabled || !stage) {
      arrivedRef.current = null;
      return;
    }
    if (!coming) {
      if (arrivedRef.current === null) return;
      arrivedRef.current = null;
      if (departHousehold(storeysRef.current, stage, inputsRef.current.building)) syncRef.current();
      return;
    }
    arrivedRef.current = coming.key;
    if (arriveHousehold(storeysRef.current, stage, inputsRef.current.building, coming)) {
      const shared = inputsRef.current.handOff;
      if (shared) publishBodies(shared, storeysRef.current);
      // Walkers cast no shadow (#670): a repaint is all they need.
      inputsRef.current.invalidate?.();
    }
  }, [arrivalKey, enabled, riggedModelReady, invalidate, addDecorativeStep, threeModuleRef, sceneRef, reducedMotion]);

  // #1211: the second file's bodies came after the walkers were dressed,
  // and #1194 the everyday clips: they take them in place, no respawn.
  useEffect(() => {
    const stage = stageRef.current;
    const model = getPeopleModel();
    if (!(bodiesReady || everydayClipsReady || extraBodiesIn > 0) || !stage?.people || !model || model === stage.people) return;
    stage.people = model;
    let changed = false;
    if ((bodiesReady || extraBodiesIn > 0) && redressWalkers(stage, storeysRef.current, model, reducedMotion)) changed = true;
    // #1197: the children's bodies are in: they come in at the door.
    if (admitLatecomers(storeysRef.current, stage, model, false)) changed = true;
    for (const storey of storeysRef.current.values()) for (const npc of storey.npcs) if (addEverydayClips(stage.THREE, npc, model)) changed = true;
    if (changed) inputsRef.current.invalidate?.();
  }, [bodiesReady, everydayClipsReady, extraBodiesIn, enabled, riggedModelReady, reducedMotion]);

  // #1197: the children's file failed: they come in as stand-ins, the last resort.
  useEffect(() => {
    const stage = stageRef.current;
    if (!childrenFailed || !stage) return;
    if (admitLatecomers(storeysRef.current, stage, stage.people, true)) {
      const shared = inputsRef.current.handOff;
      if (shared) publishBodies(shared, storeysRef.current);
      inputsRef.current.invalidate?.();
    }
  }, [childrenFailed, enabled]);

  // #670: a weather change turns the sun streaks at once, step or no step.
  useEffect(() => {
    if (sunRef.current()) inputsRef.current.invalidate?.();
  }, [weather]);

  // Photo mode hides the bubbles (#906) at once, step or no step.
  useEffect(() => {
    const atlas = stageRef.current?.bubbles;
    if (!atlas || atlas.hidden === hideBubbles) return;
    atlas.hidden = hideBubbles;
    let changed = false;
    for (const storey of storeysRef.current.values()) for (const npc of storey.npcs) if (refreshBubble(npc)) changed = true;
    // #617: the mood diamonds hide for a photo too.
    const stage = stageRef.current;
    if (stage?.moods && drawMoods(stage.moods, storeysRef.current, inputsRef.current.cards?.selected() ?? null, moodsHidden(stage, inputsRef.current.handOff))) changed = true;
    if (changed) inputsRef.current.invalidate?.();
  }, [hideBubbles, enabled, riggedModelReady]);
}

/** A mood diamond's centre over a standing walker's feet (m, at its height scale 1), and over a sitter's seat. */
const MOOD_HEIGHT = 2.12;
const SEATED_MOOD_HEIGHT = 1.68;
/** The diamond over the walker whose card is open stands out. */
const SELECTED_MOOD_SIZE = 1.35;
/** A diamond's centre keeps this far under the ceiling (m): its half height at the selected size, and a gap. */
const MOOD_CEILING_GAP = 0.3;

/** What `drawMoods` reads of a storey's walkers. */
export interface MoodStorey {
  shown: boolean;
  outdoorsOnly: boolean;
  npcs: readonly NpcState[];
  /** Indoors, a diamond's centre stays under this (the storey's ceiling less a gap); Infinity for none. */
  moodCeilingY?: number;
  /** The storey's nav: a walker out on its lot has the sky over it, not the ceiling. */
  nav?: NpcNav | null;
}

/**
 * #617: no diamonds in a photo (with the bubbles), nor on a walk, where the
 * card doesn't show either.
 */
function moodsHidden(stage: NpcStage | null, handOff: NpcHandOff | undefined): boolean {
  return Boolean(stage?.bubbles?.hidden) || Boolean(handOff?.player.present);
}

/**
 * The mood diamonds (#617): while a walker's card is open (`selected`), one
 * over every walker shown, in its mood's colour (`walkerMood`), darker
 * and smaller the lower the mood, the selected one larger, kept under the
 * ceiling indoors. None over a walker whose thought bubble shows: the
 * bubble says it already. True when what is drawn changed.
 */
export function drawMoods(moods: WalkerMoods, storeys: ReadonlyMap<string, MoodStorey>, selected: number | null, hidden: boolean): boolean {
  moods.begin();
  if (selected !== null && !hidden) {
    for (const storey of storeys.values()) {
      if (!storey.shown && !storey.outdoorsOnly) continue;
      for (const npc of storey.npcs) {
        if (!npc.group.visible || npc.bubble?.sprite.visible) continue;
        const { x, y, z } = npc.group.position;
        // Lower over a sitter: only once down in the seat (on the way in and out it stands).
        const seated = npc.mode === 'seated' || npc.mode === 'sitDown';
        let top = y + (seated ? SEATED_MOOD_HEIGHT : MOOD_HEIGHT * npc.scale);
        const ceiling = storey.moodCeilingY ?? Number.POSITIVE_INFINITY;
        if (top > ceiling && !(storey.nav?.outdoor && onTheLot(storey.nav, x, z))) top = ceiling;
        const mood = walkerMood(npc.needs, npc.roomMood ?? 0);
        moods.put(x, top, z, moodColour(mood), moodSize(mood) * (npc.id === selected ? SELECTED_MOOD_SIZE : 1));
      }
    }
  }
  return moods.end();
}

/** The TVs watched now, refilled each step (no allocation once grown). */
const watchedScratch = new Set<string>();

/**
 * #910: the TVs walkers are watching (seated or standing in front, using it
 * for fun), added to `out`. Only walkers shown count: a parked walker's TV
 * is off.
 */
export function collectWatchedTvs(npcs: readonly NpcState[], out: Set<string>): Set<string> {
  for (const npc of npcs) if (npc.watching && npc.using === 'fun' && npc.group.visible) out.add(npc.watching);
  return out;
}

/**
 * #910: after the floor's spots are found again, a walker keeps watching
 * only while some spot still offers its TV from where it is: its seat, or
 * standing (no seat). A TV deleted, moved out of range or turned away goes
 * off, though the walker sees its stop out.
 */
export function dropLostTv(npc: NpcState, spots: readonly NeedSpot[]): void {
  const tv = npc.watching;
  if (!tv) return;
  // Standing at a stop, the seat it holds (if any) is the next trip's.
  const seatKey = npc.mode === 'seated' ? (npc.seat?.key ?? null) : null;
  if (spots.some((spot) => spot.tv === tv && spot.seatKey === seatKey)) return;
  npc.watching = null;
}

/** Light the TVs the shown walkers watch, darken the rest they left (#910); true when a screen changed. */
function lightWatchedTvs(scene: ThreeNS.Scene, storeys: ReadonlyMap<string, StoreyWalkers>): boolean {
  watchedScratch.clear();
  for (const storey of storeys.values()) if (storey.shown || storey.outdoorsOnly) collectWatchedTvs(storey.npcs, watchedScratch);
  return setWatchedTvs(scene, watchedScratch);
}

/** #1125: a storey's zones and how each moves a walker's mood, kept by the storey's nav. */
const navMoodShifts = new WeakMap<NpcNav, readonly ZoneMoodShift[]>();

/** #1125: how the room at (x, z) moves the mood of a walker who stops there; 0 outside every zone or before the reading loads. */
function moodShiftHere(nav: NpcNav, x: number, z: number): number {
  const shifts = navMoodShifts.get(nav);
  const moods = roomMoodModule();
  return shifts && moods ? moods.moodShiftAt(shifts, x, z) : 0;
}

/** Show or hide a walker's bubble for what it needs now (#906); true when what is drawn changed. */
function refreshBubble(npc: NpcState): boolean {
  if (!npc.bubble) return false;
  // Every step: one scratch, no allocation.
  doingScratch.asleep = npc.asleep;
  doingScratch.seated = inSeat(npc);
  doingScratch.seeking = npc.seeking;
  doingScratch.using = npc.using;
  doingScratch.chore = npc.chore ?? null;
  return showNeedBubble(npc.bubble, bubbleNeed(npc.needs, npc.stranded ?? 0, doingScratch), doingScratch.seated);
}
const doingScratch: WalkerDoing = { asleep: false, seated: false, seeking: null, using: null, chore: null };

/**
 * Which needs nothing the walker can reach meets (#906): a spot it can
 * stand at or (a rigged figure) sit in, in its own region of the floor.
 * Occupancy is left out: a fridge in use is still there.
 */
function refreshStranded(npc: NpcState, nav: NpcNav, spots: readonly NeedSpot[]): void {
  const from = standingCell(npc, nav);
  if (from < 0) return;
  const region = nav.region[from];
  const sits = Boolean(npc.anim?.sit);
  npc.stranded = strandedNeeds(
    spots,
    (spot) => (spot.seatKey === null || sits) && isFreeAt(nav, spot.x, spot.z) && nav.region[cellAt(nav, spot.x, spot.z)] === region
  );
}

/** The selected walker's card (#906), from the shown walkers; a walker gone or parked closes it. */
function publishCard(cards: WalkerCards, storeys: ReadonlyMap<string, StoreyWalkers>): void {
  const id = cards.selected();
  for (const storey of storeys.values()) {
    if (!storey.shown && !storey.outdoorsOnly) continue;
    for (const npc of storey.npcs) {
      if (npc.id !== id || !npc.group.visible) continue;
      const doing = { asleep: npc.asleep, seated: inSeat(npc), seeking: npc.seeking, using: npc.using, chore: npc.chore ?? null, chatting: Boolean(npc.chat), phone: Boolean(npc.phone) };
      cards.publish({
        id,
        seed: npc.nameSeed ?? 0,
        doing,
        needs: { ...npc.needs },
        wants: bubbleNeed(npc.needs, npc.stranded ?? 0, doing),
        expression: npc.expression?.now ?? 'content',
      });
      return;
    }
  }
  cards.close();
}

/**
 * Garden walkers (#913) stepped with their storey not drawn: one that came
 * in off the lot parks where it is, just inside the door, hidden and still,
 * until its storey is drawn again. True when any did.
 */
function parkComingIn(outside: readonly NpcState[], nav: NpcNav): boolean {
  let parked = false;
  for (const npc of outside) {
    if (onTheLot(nav, npc.position.x, npc.position.z)) continue;
    npc.group.visible = false;
    parked = true;
  }
  return parked;
}

/** Hand the shown storeys' walkers to the player's resolve; a new array only when the set changed. */
function publishBodies(handOff: NpcHandOff, storeys: ReadonlyMap<string, StoreyWalkers>): void {
  const bodies: NpcBody[] = [];
  for (const storey of storeys.values()) {
    // A walker held back from appearing on the player (#585) isn't there yet.
    // Garden walkers (#913): with their storey not drawn, those still out on the lot.
    if (storey.shown || storey.outdoorsOnly) for (const npc of storey.npcs) if (npc.group.visible) bodies.push(npc.body);
  }
  // A visitor on the lot (the delivery, #1207), for the player's resolve.
  if (handOff.visitor) bodies.push(handOff.visitor);
  const current = handOff.bodies;
  if (current.length === bodies.length && bodies.every((body, index) => current[index] === body)) return;
  handOff.bodies = bodies;
}

/**
 * Bring each storey's walkers in line with the building (#580). A storey
 * gets walkers the first time it is drawn; a nav change re-routes them, an
 * elevation change lifts them with the floor, and a storey that is no longer
 * drawn hides its walkers where they stand. Walkers of a deleted storey,
 * or of one with no free floor left, are removed. True when anything changed.
 */
function syncNpcStoreys(
  storeys: Map<string, StoreyWalkers>,
  stage: NpcStage,
  building: NpcBuilding,
  shownFrom: number,
  shownTo: number,
  count: number,
  player: PlayerBody | null = null,
  open = true
): boolean {
  let changed = false;
  const { floors } = building;
  const present = new Set<string>();
  floors.forEach((floor, index) => {
    present.add(floor.id);
    const shown = index >= shownFrom && index <= shownTo;
    let storey = storeys.get(floor.id);
    if (!storey) {
      if (!shown) return;
      storey = {
        npcs: [], nav: null, signature: null, seats: EMPTY_SEATS, spots: NO_SPOTS, seatItems: null,
        indoor: { seats: EMPTY_SEATS, spots: NO_SPOTS }, floorY: 0, moodCeilingY: Number.POSITIVE_INFINITY, index, shown: false, outdoorsOnly: false, outside: [],
      };
      storeys.set(floor.id, storey);
    }
    const floorY = floorElevation(floors, index);
    if (storey.npcs.length > 0 && floorY !== storey.floorY) {
      for (const npc of storey.npcs) {
        npc.group.position.y += floorY - storey.floorY;
        moveNpcBody(npc.body, npc.position.x, npc.position.z, floorY, npc.body.floorIndex);
      }
      changed = true;
    }
    storey.floorY = floorY;
    storey.moodCeilingY = floorY + storeyHeight(floor) - MOOD_CEILING_GAP;
    if (storey.index !== index) {
      storey.index = index;
      for (const npc of storey.npcs) npc.body.floorIndex = index;
    }

    const keepOut = floorKeepOut(building, index);
    const interiorWalls = floor.interiorWalls ?? EMPTY_WALLS;
    // Rebuilt only when what it reads changes (not on a recolour or a lock,
    // which still hand over new arrays).
    // The ground storey's lot (#913) rebuilds with the site too.
    const garden = index === 0 ? `|${gardenSignature(building)}` : '';
    const signature = `${building.width}:${building.height}|${npcNavSignature({ items: floor.items, interiorWalls, keepOut })}${garden}`;
    const navChanged = signature !== storey.signature;
    if (navChanged) {
      storey.signature = signature;
      // #1156: any seat set out in the garden is somewhere to go.
      const outdoor = gardenNavInput(building, index, { anySeat: true });
      storey.nav = buildNpcNav({ items: floor.items, interiorWalls, keepOut, roomWidth: building.width, roomDepth: building.height, outdoor });
      // Garden walkers (#913): open or closed before anyone picks where to go.
      if (storey.nav) storey.nav.outdoorOpen = open;
      if (storey.nav && storey.nav.freeCount > 0 && storey.npcs.length > 0) {
        rehomeNpcs(storey.npcs, storey.nav, floorY);
        changed = true;
      }
    }
    // Cheap to rebuild, and a rebuild disturbs nobody (a sitter whose seat
    // moved stands up), so this keys on the items themselves, and on the nav:
    // a chair pushed in at a desk is entered from wherever is free (#904).
    if (floor.items !== storey.seatItems || navChanged) {
      storey.seatItems = floor.items;
      const nav = storey.nav;
      const seats = freeNpcSeats(floor.items, nav ? seatGround(nav) : undefined);
      // Garden walkers (#913): the picnic table's benches.
      if (nav?.outdoor) seats.push(...findGardenSeats(floor.items));
      // #1156: a seat out on the lot sits at the height it stands at (a deck's boards, the slope).
      if (nav?.outdoor) standGardenSeats(seats, floor.items, building, nav);
      storey.seats = new Map(seats.map((seat) => [seat.key, seat]));
      storey.spots = findNeedSpots(floor.items, seats);
      // Garden walkers (#913): the bench to rest on, and what is left indoors for a closed garden.
      if (nav?.outdoor) storey.spots = [...storey.spots, ...findGardenSpots(floor.items, seats, { nav, building })];
      // Garden chores (#1121): out on the lot only.
      if (nav?.outdoor) storey.spots = [...storey.spots, ...gardenChoreSpots(floor.items).filter((spot) => onTheLot(nav, spot.x, spot.z))];
      storey.indoor = nav ? indoorOnly(nav, storey.seats, storey.spots) : { seats: storey.seats, spots: storey.spots };
      // #906: what each walker can reach changed with the floor.
      // Garden walkers (#913): what they can use now, the garden open or closed.
      if (nav) for (const npc of storey.npcs) refreshStranded(npc, nav, open ? storey.spots : storey.indoor.spots);
      // #910: a TV moved, turned away or deleted under a watcher goes off.
      for (const npc of storey.npcs) dropLostTv(npc, storey.spots);
    }

    const nav = storey.nav;
    if (nav) nav.outdoorOpen = open;
    // #1125: each room's pull on the mood of a walker who stops in it (cached per storey, no collisions).
    const moods = roomMoodModule();
    if (nav && moods) navMoodShifts.set(nav, moods.storeyMoodShifts(building, index));
    // Garden walkers (#913): the seats and spots they can use now.
    const usable = open ? storey : storey.indoor;
    const here = player && player.floorIndex === index ? player : null;
    if (!nav || nav.freeCount === 0) {
      // A floor with no free cell holds nobody; clearing it lets them in.
      if (storey.npcs.length > 0) {
        removeNpcs(stage.scene, storey.npcs);
        storey.npcs = [];
        changed = true;
      }
    } else if (shown && storey.npcs.length === 0) {
      const npcs: NpcState[] = [];
      // Seeded in order across the house, so no two walkers look or are named alike (#906).
      for (let i = 0; i < count; i++) npcs.push(createNpc(stage.THREE, stage.scene, nav, floorY, index, stage.nextSeed++, stage.people, npcs, here, stage.bubbles, stage.contacts, stage.props));
      for (const npc of npcs) refreshStranded(npc, nav, usable.spots);
      storey.npcs = npcs;
      stepNpcs(npcs, 0, nav, floorY, Math.random, usable.seats, null, usable.spots);
      changed = true;
    }
    storey.shown = shown;
    // Garden walkers (#913): the outside is drawn whichever storey is, so
    // the ground storey's walkers out on the lot stay; the rest park.
    const outdoorsOnly = !shown && index === 0 && Boolean(nav?.outdoor);
    const wasOutdoorsOnly = storey.outdoorsOnly;
    storey.outdoorsOnly = outdoorsOnly;
    for (const npc of storey.npcs) {
      // A parked walker standing where the player is stays parked until it
      // moves off (`revealHeld`), rather than appearing around the camera.
      // Out on the lot with the storey not drawn: kept as it was (one parked
      // at the door stays parked), and on the switch away, shown if outside.
      const outdoors = outdoorsOnly && nav !== null && onTheLot(nav, npc.position.x, npc.position.z) && (npc.group.visible || !wasOutdoorsOnly);
      const visible = outdoors || (shown && (npc.group.visible || !here || !onPlayer(npc, here)));
      if (npc.group.visible === visible) continue;
      npc.group.visible = visible;
      changed = true;
    }
  });
  for (const [id, storey] of storeys) {
    if (present.has(id)) continue;
    if (storey.npcs.length > 0) changed = true;
    removeNpcs(stage.scene, storey.npcs);
    storeys.delete(id);
  }
  return changed;
}

/**
 * The household moving in (#1030): the ground storey's walkers are replaced
 * by `arrival.count` people standing at the free spot nearest `arrival.at`,
 * a little apart, each on its way somewhere in the house. False when the
 * ground storey has no walkers' floor yet.
 */
function arriveHousehold(storeys: Map<string, StoreyWalkers>, stage: NpcStage, building: NpcBuilding, arrival: NpcArrival): boolean {
  const ground = building.floors[0];
  const storey = ground ? storeys.get(ground.id) : undefined;
  const nav = storey?.nav;
  if (!storey || !nav || nav.freeCount === 0) return false;
  removeNpcs(stage.scene, storey.npcs);
  const npcs: NpcState[] = [];
  const latecomers: Latecomer[] = [];
  for (let i = 0; i < arrival.count; i++) {
    const wear = arrival.bodies?.[i];
    const scale = arrival.scales?.[i] ?? null;
    // Side by side along the front, as a household comes up the path.
    const offset = (i - (arrival.count - 1) / 2) * 0.6;
    // #1197: a child whose body isn't in yet comes in when it is.
    if (childStillComing(stage.people, wear)) {
      latecomers.push({ wear: wear!, scale, x: arrival.at.x + offset, z: arrival.at.z });
      continue;
    }
    const npc = createNpc(stage.THREE, stage.scene, nav, storey.floorY, storey.index, stage.nextSeed++, stage.people, npcs, null, stage.bubbles, stage.contacts, stage.props, wear, scale);
    placeAtArrival(npc, nav, storey, arrival.at.x + offset, arrival.at.z);
    npcs.push(npc);
  }
  storey.latecomers = latecomers;
  for (const npc of npcs) planRoute(npc, nav, Math.random, npcs);
  storey.npcs = npcs;
  return true;
}

/**
 * The move-in is over (#1030): the household leaves the ground storey, so
 * the next sync spawns the usual walkers there. True when any were removed.
 */
function departHousehold(storeys: Map<string, StoreyWalkers>, stage: NpcStage, building: NpcBuilding): boolean {
  const ground = building.floors[0];
  const storey = ground ? storeys.get(ground.id) : undefined;
  if (storey) storey.latecomers = [];
  if (!storey || storey.npcs.length === 0) return false;
  removeNpcs(stage.scene, storey.npcs);
  storey.npcs = [];
  return true;
}

/** A child of the arriving household waiting for its body (#1197). */
interface Latecomer {
  wear: string;
  scale: number | null;
  x: number;
  z: number;
}

/**
 * #1197: the household's children whose bodies have come (or, `standIn`,
 * whose file failed: the last resort, an everyday body) join the ground
 * storey at the door, where the household came in. True when any did.
 */
export function admitLatecomers(
  storeys: ReadonlyMap<string, StoreyWalkers>,
  stage: NpcStage,
  model: PeopleModel | null,
  standIn: boolean
): boolean {
  let admitted = false;
  for (const storey of storeys.values()) {
    const waiting = storey.latecomers;
    const nav = storey.nav;
    if (!waiting || waiting.length === 0 || !nav) continue;
    const still: Latecomer[] = [];
    for (const late of waiting) {
      if (!standIn && !model?.bodies.some((body) => body.name === late.wear)) {
        still.push(late);
        continue;
      }
      const npc = createNpc(stage.THREE, stage.scene, nav, storey.floorY, storey.index, stage.nextSeed++, model, storey.npcs, null, stage.bubbles, stage.contacts, stage.props, late.wear, late.scale);
      placeAtArrival(npc, nav, storey, late.x, late.z);
      storey.npcs.push(npc);
      planRoute(npc, nav, Math.random, storey.npcs);
      admitted = true;
    }
    storey.latecomers = still;
  }
  return admitted;
}

/** Whether a walker asked to wear a child's body would have to wait for it (#1197): the model lacks it. */
export function childStillComing(model: PeopleModel | null, wear: string | undefined): boolean {
  return model !== null && wear !== undefined && isChildBody(wear) && !model.bodies.some((body) => body.name === wear);
}

/** Stand a walker at the free spot nearest (x, z), facing into the house, on the front path (#1030). */
function placeAtArrival(npc: NpcState, nav: NpcNav, storey: StoreyWalkers, x: number, z: number): void {
  const cell = nearestFreeCell(nav, x, z);
  if (cell >= 0) {
    npc.position.x = cellX(nav, cell);
    npc.position.z = cellZ(nav, cell);
    npc.group.position.set(npc.position.x, storey.floorY + npcGroundY(nav, npc.position.x, npc.position.z), npc.position.z);
    // Facing into the house (+z from the front door).
    npc.group.rotation.y = 0;
    moveNpcBody(npc.body, npc.position.x, npc.position.z, storey.floorY, npc.body.floorIndex);
    // #670: its disc and sun streak follow it to the front path.
    groundContact(npc, nav, storey.floorY);
  }
  npc.group.visible = storey.shown || storey.outdoorsOnly;
}

/** Walker card ids (#906): unique per page, never reused. */
let nextWalkerId = 1;

function removeNpcs(scene: ThreeNS.Scene, npcs: readonly NpcState[]): void {
  for (const npc of npcs) {
    npc.anim?.mixer.stopAllAction();
    detachFigureContact(npc.group);
    scene.remove(npc.group);
    disposeObject(npc.group);
  }
}

/**
 * #1211: walkers given their own bodies from `model`, one per call (each is
 * a skinned clone and a new mixer: one a frame-budget step spreads the cost),
 * or all at once when `still` (reduced motion: the walkers don't step). A
 * walker that doesn't step (parked) changes at once; one that does, once
 * its fade has ended. Keeps `model` on the stage while any still wait.
 * True when any changed. Exposed for tests.
 */
export function redressWalkers(
  stage: { THREE: ThreeModule; redressing?: PeopleModel | null },
  storeys: ReadonlyMap<string, { readonly npcs: readonly NpcState[] }>,
  model: PeopleModel,
  still: boolean
): boolean {
  let changed = false;
  let waiting = false;
  for (const storey of storeys.values()) {
    for (const npc of storey.npcs) {
      if (changed && !still) {
        // Its turn comes on a later step, unless it already wears its own.
        if (npc.anim && npc.nameSeed !== undefined && walkerBody(model, npc.nameSeed, npc.wear).name !== npc.anim.bodyName) waiting = true;
        continue;
      }
      const done = redressNpc(stage.THREE, npc, model, still || !npc.group.visible);
      if (done === 'dressed') changed = true;
      else if (done === 'later') waiting = true;
    }
  }
  stage.redressing = waiting ? model : null;
  return changed;
}

/**
 * The everyday actions (#1194) of a body's clips that `extra` lacks, made
 * on the walker's mixer and added to it: all of them for a new walker, the
 * clips file's for a walker dressed before it came (`addEverydayClips`).
 */
function everydayActions(
  THREE: ThreeModule,
  mixer: ThreeNS.AnimationMixer,
  people: PersonBody,
  extra: Partial<Record<NpcExtraClip, ThreeNS.AnimationAction>>
): Partial<Record<NpcExtraClip, ThreeNS.AnimationAction>> {
  const clip = (name: string) => findClip(people, name);
  const add = (name: NpcExtraClip, source: ThreeNS.AnimationClip | null, once = false) => {
    if (extra[name] || !source) return;
    const made = mixer.clipAction(source);
    if (once) {
      made.setLoop(THREE.LoopOnce, 1);
      made.clampWhenFinished = true;
    }
    extra[name] = made;
  };
  add('idleLook', clip(PEOPLE_CLIPS.idleLook));
  add('yawn', clip(PEOPLE_CLIPS.yawn), true);
  add('talk', clip(PEOPLE_CLIPS.talk));
  add('listen', clip(PEOPLE_CLIPS.listen));
  add('phoneTalk', clip(PEOPLE_CLIPS.phoneTalk));
  add('phoneText', clip(PEOPLE_CLIPS.phoneText));
  add('work', clip(PEOPLE_CLIPS.work));
  add('sitTable', clip(PEOPLE_CLIPS.sitTable));
  add('stroll', clip(PEOPLE_CLIPS.stroll));
  add('wave', clip(PEOPLE_CLIPS.wave), true);
  // #1203: at a table from the side.
  add('sitDownTable', clip(PEOPLE_CLIPS.sitDownTable), true);
  add('standUpTable', clip(PEOPLE_CLIPS.standUpTable), true);
  const sitIdle = clip(PEOPLE_CLIPS.sitIdle);
  const phoneText = clip(PEOPLE_CLIPS.phoneText);
  // On the sofa: the seated legs with the phone in the hands.
  if (sitIdle && phoneText) add('sitPhone', upperBodyOver(THREE, sitIdle, phoneText));
  // #1205: and with a newspaper: the hands held up in front, as at the table.
  const sitTable = clip(PEOPLE_CLIPS.sitTable);
  if (sitIdle && sitTable) add('sitRead', upperBodyOver(THREE, sitIdle, sitTable));
  // #1204: setting off, stopping and quarter turns, their travel and turn taken out for the group to follow.
  const steps = stepMotions(THREE, people);
  if (steps) {
    add('walkStart', steps.start.clip, true);
    add('walkStop', steps.stop.clip, true);
    add('turnLeft', steps.turnLeft.clip, true);
    add('turnRight', steps.turnRight.clip, true);
  }
  return extra;
}

/** The stroll plays slower than the walk, its feet kept on the ground the same way (#1194). */
function paceStroll(anim: NpcAnimation, speed: number): void {
  const stroll = anim.extra?.stroll;
  if (stroll) stroll.timeScale = (speed * STROLL_PACE) / (anim.strollClipSpeed ?? PERSON_MEASURES.female.strollClipSpeed);
}

/**
 * The everyday clips came after the walker was dressed (people-rb-clips.glb
 * settles after the bodies, #1194): its actions are added in place, with
 * no respawn. Until then it keeps to the first file's clips. True when any
 * were added.
 */
export function addEverydayClips(THREE: ThreeModule, npc: NpcState, model: PeopleModel): boolean {
  const anim = npc.anim;
  const people = anim?.bodyName ? model.bodies.find((body) => body.name === anim.bodyName) : undefined;
  if (!anim || !people) return false;
  const before = Object.keys(anim.extra ?? {}).length;
  anim.extra = everydayActions(THREE, anim.mixer, people, anim.extra ?? {});
  anim.tableSit = tableSitFrames(people);
  anim.steps = stepMotions(THREE, people);
  paceStroll(anim, npc.speed);
  return Object.keys(anim.extra).length > before;
}

/** What `redressNpc` did: gave the walker its own body, has to wait for a fade to end, or had nothing to do. */
export type Redress = 'dressed' | 'later' | 'same';

/**
 * #1211: walkers are dressed as soon as the first file is in, each with the
 * first body on its skeleton (`pickBody`); once the second file's bodies
 * arrive, each is given its own, in place: the same group, place, mode,
 * needs and chat, the same clips at the same times and weights (the bodies
 * of a skeleton share their clips and measures). A walker in the middle of
 * a cross-fade waits for it to end ('later'), so no fade is cut short,
 * unless `now` (a walker that doesn't step: parked, or reduced motion),
 * which lands the fade at its end. The old body is freed.
 */
export function redressNpc(THREE: ThreeModule, npc: NpcState, model: PeopleModel, now = false): Redress {
  const anim = npc.anim;
  if (!anim || npc.nameSeed === undefined) return 'same';
  const body = walkerBody(model, npc.nameSeed, npc.wear);
  if (body.name === anim.bodyName) return 'same';
  const fading = anim.mixer.time <= (anim.fadeEnds ?? Number.NEGATIVE_INFINITY);
  if (fading && !now) return 'later';
  const old = anim.mixer.getRoot() as ThreeNS.Object3D;
  const holder = old.parent;
  if (!holder) return 'same';
  const person = clonePerson(body);
  person.position.copy(old.position);
  person.quaternion.copy(old.quaternion);
  person.scale.copy(old.scale);
  // #670: walkers cast no shadow.
  person.traverse((node) => {
    node.castShadow = false;
  });
  const mixer = new THREE.AnimationMixer(person);
  mixer.time = anim.mixer.time;
  const made = new Map<ThreeNS.AnimationAction, ThreeNS.AnimationAction>();
  const swap = (action: ThreeNS.AnimationAction): ThreeNS.AnimationAction => {
    let next = made.get(action);
    if (next) return next;
    const clip = action.getClip();
    next = mixer.clipAction(findClip(body, clip.name) ?? clip);
    next.setLoop(action.loop, action.repetitions);
    next.clampWhenFinished = action.clampWhenFinished;
    next.timeScale = action.timeScale;
    next.weight = action.weight;
    // A fade landed at its end: only the action faded to plays on.
    next.enabled = action.enabled && (!fading || action === anim.current);
    next.paused = action.paused;
    next.time = action.time;
    if (action.isScheduled()) next.play();
    made.set(action, next);
    return next;
  };
  const optional = (action: ThreeNS.AnimationAction | null | undefined) => (action ? swap(action) : action);
  anim.walk = swap(anim.walk);
  anim.stand = anim.stand.map(swap);
  if (anim.activities) anim.activities = anim.activities.map(swap);
  const interact = optional(anim.interact);
  if (interact !== undefined) anim.interact = interact;
  const pickUp = optional(anim.pickUp);
  if (pickUp !== undefined) anim.pickUp = pickUp;
  if (anim.sit) anim.sit = { down: swap(anim.sit.down), idle: anim.sit.idle.map(swap), up: swap(anim.sit.up) };
  if (anim.extra) {
    const extra: Partial<Record<NpcExtraClip, ThreeNS.AnimationAction>> = {};
    for (const [name, action] of Object.entries(anim.extra) as Array<[NpcExtraClip, ThreeNS.AnimationAction]>) extra[name] = swap(action);
    anim.extra = extra;
  }
  anim.current = swap(anim.current);
  anim.extra = everydayActions(THREE, mixer, body, anim.extra ?? {});
  anim.mixer.stopAllAction();
  anim.mixer.uncacheRoot(old);
  anim.mixer = mixer;
  // The face bones are read at rest, before any pose; then the face it had.
  anim.face = createPersonFace(THREE, person);
  // Looked up again on the new body.
  delete anim.dozeBones;
  delete anim.readArms;
  delete anim.faceShapes;
  if (anim.face && npc.face) poseFace(anim.face, npc.face.pose);
  // #1209: and the expression it wore, at once (under reduced motion nothing steps to put it back).
  walkerFaces?.reposeWalker(npc, anim, person);
  anim.reading = findReadingBones(person);
  anim.tableSit = tableSitFrames(body);
  anim.steps = stepMotions(THREE, body);
  mixer.update(0);
  holder.remove(old);
  holder.add(person);
  disposeObject(old);
  anim.bodyName = body.name;
  anim.sitHipBack = body.sitHipBack;
  anim.sitSurfaceHeight = body.sitSurfaceHeight;
  anim.child = isChildBody(body.name);
  anim.walkClipSpeed = body.walkClipSpeed;
  anim.strollClipSpeed = body.strollClipSpeed;
  return 'dressed';
}

/** A walker's body: the one it was asked to wear (#1207), else the seed's pick. */
function walkerBody(model: PeopleModel, seed: number, wear: string | undefined): PersonBody {
  return wear ? bodyNamed(model, wear, seed) : pickBody(model, seed);
}

/** Exposed for tests. */
export function createNpc(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  nav: NpcNav,
  floorY: number,
  floorIndex: number,
  index: number,
  model: PeopleModel | null,
  others: readonly NpcState[],
  avoid: PlayerBody | null = null,
  bubbles: NeedBubbleAtlas | null = null,
  contacts: FigureContacts | null = null,
  props: WalkerProps | null = null,
  wear?: string,
  /** #1197: its size against its body's (a child by its age); null, the usual variety. */
  size: number | null = null
): NpcState {
  const palette = [0xc62828, 0x2e7d32, 0x1565c0, 0xf9a825, 0x6a1b9a];
  const hairPalette = [0x2b1d14, 0x5a3825, 0x1a1a1a, 0x8d6e4a, 0x3b2a20];
  const skinPalette = [0xe0ac8a, 0xc68863, 0x8d5a3b, 0xf1c7a5, 0xa8714f];
  const pick = (list: number[]) => list[index % list.length] ?? list[0]!;
  // Slight height variety so a group of walkers doesn't look cloned.
  const heightScale = size ?? 0.94 + ((index * 37) % 11) / 100;

  let group: ThreeNS.Group;
  let rig: HumanFigureRig | null = null;
  let anim: NpcAnimation | null = null;

  // The bodies in PERSON_BODIES order, women and men alternating: no two
  // walkers of the house alike up to eight (the index runs on across storeys).
  const people = model && walkerBody(model, index, wear);
  const clip = (name: string) => (people ? findClip(people, name) : null);
  const walkClip = clip(PEOPLE_CLIPS.walk);
  const idleClip = clip(PEOPLE_CLIPS.idle);
  if (people && walkClip && idleClip) {
    group = new THREE.Group();
    const person = clonePerson(people);
    person.scale.setScalar((1.75 / people.height) * heightScale);
    group.add(person);
    const mixer = new THREE.AnimationMixer(person);
    const action = (source: ThreeNS.AnimationClip | null, once = false) => {
      if (!source) return null;
      const next = mixer.clipAction(source);
      if (once) {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      }
      return next;
    };
    const present = (list: Array<ThreeNS.AnimationAction | null>) =>
      list.filter((entry): entry is ThreeNS.AnimationAction => entry !== null);
    const walk = mixer.clipAction(walkClip);
    // #1195: the talk is for chats now, not a stop on its own.
    const stand = present([action(idleClip)]);
    const interact = action(clip(PEOPLE_CLIPS.interact), true);
    const pickUp = action(clip(PEOPLE_CLIPS.pickUp), true);
    const down = action(clip(PEOPLE_CLIPS.sitDown), true);
    const up = action(clip(PEOPLE_CLIPS.standUp), true);
    const sitIdleClip = clip(PEOPLE_CLIPS.sitIdle);
    const sitIdle = present([action(sitIdleClip)]);
    const sit = down && up && sitIdle.length > 0 ? { down, up, idle: sitIdle } : null;
    // #1194: the everyday clips, when the body has them (people-rb-clips.glb).
    const extra = everydayActions(THREE, mixer, people, {});
    walk.play();
    // Desynchronise the walkers so their steps don't land in unison.
    walk.time = Math.random() * walkClip.duration;
    anim = {
      mixer,
      walk,
      stand,
      activities: [],
      interact,
      pickUp,
      sit,
      current: walk,
      extra,
      face: createPersonFace(THREE, person),
      reading: findReadingBones(person),
      tableSit: tableSitFrames(people),
      steps: stepMotions(THREE, people),
      sitHipBack: people.sitHipBack,
      sitSurfaceHeight: people.sitSurfaceHeight,
      child: isChildBody(people.name),
      walkClipSpeed: people.walkClipSpeed,
      strollClipSpeed: people.strollClipSpeed,
      bodyName: people.name,
    };
  } else {
    const figure = buildHumanFigure(THREE, {
      top: new THREE.MeshStandardMaterial({ color: pick(palette), roughness: 0.8 }),
      skin: new THREE.MeshStandardMaterial({ color: skinPalette[(index * 2) % skinPalette.length] ?? 0xe0ac8a, roughness: 0.65 }),
      bottom: new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.85 }),
      shoes: new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.6 }),
      hair: new THREE.MeshStandardMaterial({ color: pick(hairPalette), roughness: 0.9 }),
    });
    group = figure.group;
    rig = figure.rig;
    group.scale.setScalar(heightScale);
  }
  group.userData.type = NPC_TAG;
  // #670: a walker casts no shadow (its steps would recompute the static
  // shadow map); a soft disc under its feet grounds it instead.
  group.traverse((node) => {
    node.castShadow = false;
  });
  // #906: what a tap finds, and the thought bubble over the head.
  const id = nextWalkerId++;
  group.userData.walkerId = id;
  const bubble = bubbles ? buildNeedBubble(THREE, bubbles) : null;
  if (bubble) group.add(bubble.sprite);
  // #1205: the newspaper it may read on the sofa, hidden till then.
  const paper = anim && props ? createNewspaper(THREE, props) : null;
  if (paper) group.add(paper);

  // Spawn in free space (never inside the sofa or the stair flight), and
  // not on the player (#585) when there is room elsewhere.
  let spawn = randomFreeCell(nav, Math.random);
  for (let i = 0; avoid && i < SPAWN_TRIES && Math.hypot(cellX(nav, spawn) - avoid.x, cellZ(nav, spawn) - avoid.z) < SPAWN_CLEARANCE; i++) {
    spawn = randomFreeCell(nav, Math.random);
  }
  const position = { x: cellX(nav, spawn), z: cellZ(nav, spawn) };
  group.position.set(position.x, floorY, position.z);
  group.rotation.y = Math.random() * Math.PI * 2;
  contacts?.attach(group);
  scene.add(group);

  const speed = 0.6 + Math.random() * 0.5;
  if (anim) anim.walk.timeScale = speed / (anim.walkClipSpeed ?? PERSON_MEASURES.female.walkClipSpeed);
  if (anim) paceStroll(anim, speed);

  const npc: NpcState = {
    group,
    position,
    speed,
    scale: heightScale,
    mode: 'walk',
    phase: Math.random() * Math.PI * 2,
    pause: 0,
    repaintSettle: 0,
    seat: null,
    target: { x: 0, z: 0 },
    lift: 0,
    rig,
    anim,
    path: new Float32Array(MAX_PATH_POINTS * 2),
    pathLength: 0,
    pathIndex: 0,
    destination: -1,
    goal: { x: 0, z: 0 },
    arrivalHeading: Number.NaN,
    standHeading: Number.NaN,
    stuck: 0,
    body: createNpcBody(position.x, position.z, floorY, floorIndex),
    needs: randomNeeds(Math.random),
    seeking: null,
    using: null,
    asleep: false,
    id,
    nameSeed: index,
    ...(wear ? { wear } : {}),
    ...(bubble ? { bubble } : {}),
    ...(paper ? { paper } : {}),
  };
  planRoute(npc, nav, Math.random, others);
  return npc;
}

/**
 * Give a walker a new destination it can reach and the route there. Leaves
 * it with an empty route when its patch of floor has nowhere else to go.
 */
export function planRoute(
  npc: NpcState,
  nav: NpcNav,
  random: () => number,
  others: readonly NpcState[] = [],
  player: PlayerBody | null = null
): void {
  npc.pathLength = 0;
  npc.pathIndex = 0;
  npc.destination = -1;
  npc.stuck = 0;
  npc.arrivalHeading = Number.NaN;
  npc.seeking = null;
  npc.nextChore = null;
  npc.nextCareSpot = null;
  const from = standingCell(npc, nav);
  if (from < 0) return;
  const destination = pickDestination(
    nav,
    from,
    random,
    (x, z) =>
      others.some((other) => other !== npc && claims(other, x, z)) ||
      (player !== null && Math.hypot(player.x - x, player.z - z) < PERSONAL_SPACE)
  );
  if (destination < 0) return;
  routeTo(npc, nav, from, destination);
  if (npc.pathLength === 0) return;
  npc.destination = destination;
  npc.goal.x = cellX(nav, destination);
  npc.goal.z = cellZ(nav, destination);
  npc.arrivalHeading = nav.heading[destination] ?? Number.NaN;
}

/**
 * At the end of its route but short of its destination (the route was
 * longer than the path buffer): route on from here. False when it is there,
 * or the rest can't be routed.
 */
function continueRoute(npc: NpcState, nav: NpcNav): boolean {
  if (npc.destination < 0) return false;
  if (Math.hypot(npc.goal.x - npc.position.x, npc.goal.z - npc.position.z) < WAYPOINT_REACHED) return false;
  const from = standingCell(npc, nav);
  if (from < 0) return false;
  routeTo(npc, nav, from, npc.destination);
  return npc.pathLength > 0;
}

/** The free cell a walker routes from: its own, or the nearest when a face pushed it just off the free cells. */
function standingCell(npc: NpcState, nav: NpcNav): number {
  const under = cellAt(nav, npc.position.x, npc.position.z);
  return nav.walkable[under] === 1 ? under : nearestFreeCell(nav, npc.position.x, npc.position.z);
}

/** Fill the walker's route from `from` (its standing cell) to `destination`. */
function routeTo(npc: NpcState, nav: NpcNav, from: number, destination: number): void {
  // Off its own cell, route from the free cell's centre; the first waypoint is in reach.
  const own = from === cellAt(nav, npc.position.x, npc.position.z);
  npc.pathIndex = 0;
  npc.pathLength = findNpcPath(
    nav,
    own ? npc.position.x : cellX(nav, from),
    own ? npc.position.z : cellZ(nav, from),
    destination,
    npc.path
  );
}

/** Whether a walker stands at, or is heading for, a spot within arm's reach of (x, z). */
function claims(npc: NpcState, x: number, z: number): boolean {
  const atX = npc.destination >= 0 ? npc.goal.x : npc.position.x;
  const atZ = npc.destination >= 0 ? npc.goal.z : npc.position.z;
  return Math.hypot(atX - x, atZ - z) < PERSONAL_SPACE;
}

/**
 * The floor changed under the walkers: step any that now stand in
 * something into the nearest free space, and re-route every one, since its
 * route may run through the new sofa.
 */
export function rehomeNpcs(npcs: readonly NpcState[], nav: NpcNav, floorY: number, random: () => number = Math.random): void {
  for (const npc of npcs) {
    // #1125: the floor changed under it; its next stop says how its room feels.
    npc.roomMood = 0;
    // Garden walkers (#913): one cut off outside (a fence across the way
    // in, the lot gone), sitting or not, is brought in, not walked through a wall.
    if (cutOffOutside(nav, npc.position.x, npc.position.z) && bringIndoors(npc, nav, floorY)) {
      planRoute(npc, nav, random, npcs);
      continue;
    }
    // Stepping into, sitting in or stepping out of a seat: it stands inside
    // the seat's footprint on purpose. A seat that moved stands its sitter
    // up (stepNpcs), and the walker carries on from wherever that leaves it.
    if (inSeat(npc)) continue;
    // Heading for a seat: the route may run through the new furniture, so
    // it gives the seat up and heads somewhere afresh.
    npc.seat = null;
    if (!isFreeAt(nav, npc.position.x, npc.position.z)) {
      const cell = nearestFreeCell(nav, npc.position.x, npc.position.z);
      if (cell >= 0) {
        npc.position.x = cellX(nav, cell);
        npc.position.z = cellZ(nav, cell);
        // Garden walkers (#913): onto the ground under the new spot.
        npc.group.position.set(npc.position.x, floorY + npcGroundY(nav, npc.position.x, npc.position.z), npc.position.z);
        // Where the player bumps into it, even with no step to come (reduced motion).
        moveNpcBody(npc.body, npc.position.x, npc.position.z, floorY, npc.body.floorIndex);
      }
    }
    planRoute(npc, nav, random, npcs);
  }
}

/**
 * Garden walkers (#913): put a walker cut off outside on the nearest free
 * floor indoors, on its feet, with nothing in hand. False when the floor
 * has none.
 */
function bringIndoors(npc: NpcState, nav: NpcNav, floorY: number): boolean {
  const cell = nearestIndoorCell(nav, npc.position.x, npc.position.z);
  if (cell < 0) return false;
  npc.seat = null;
  npc.seeking = null;
  npc.using = null;
  npc.asleep = false;
  npc.lift = 0;
  npc.mode = 'pause';
  npc.pause = 0;
  npc.stuck = 0;
  npc.position.x = cellX(nav, cell);
  npc.position.z = cellZ(nav, cell);
  npc.group.position.set(npc.position.x, floorY, npc.position.z);
  moveNpcBody(npc.body, npc.position.x, npc.position.z, floorY, npc.body.floorIndex);
  standStill(npc, floorY, npc.anim?.stand[0]);
  return true;
}

/** True from stepping into a seat until stepping back out of it. */
function inSeat(npc: NpcState): boolean {
  return npc.mode !== 'walk' && npc.mode !== 'pause' && npc.mode !== 'blocked';
}

/** The item type of the standing spot for `need` nearest (x, z): what a walker that arrived there is using. */
function nearestSpotType(spots: readonly NeedSpot[], need: NeedKind, x: number, z: number): string | null {
  let best: NeedSpot | null = null;
  let bestGap = Number.POSITIVE_INFINITY;
  for (const spot of spots) {
    if (spot.need !== need || spot.seatKey !== null) continue;
    const gap = Math.hypot(spot.x - x, spot.z - z);
    if (gap < bestGap) {
      best = spot;
      bestGap = gap;
    }
  }
  return best?.itemType ?? null;
}

/**
 * Head for a free seat the walker can reach: true when it has one and a
 * route to its approach point. One seat per person; a seat whose approach
 * isn't free floor (a chair tucked under the table) is skipped.
 */
export function planSeat(
  npc: NpcState,
  nav: NpcNav,
  seats: NpcSeats,
  random: () => number,
  others: readonly NpcState[] = [],
  player: PlayerBody | null = null
): boolean {
  const from = standingCell(npc, nav);
  if (from < 0) return false;
  const region = nav.region[from];
  // Reservoir pick: a uniformly random eligible seat, without building a list.
  let chosen: NpcSeat | null = null;
  let eligible = 0;
  for (const seat of seats.values()) {
    // A chair tucked in at a table is only pulled out for a meal (#904).
    if (seat.mealOnly || !isFreeAt(nav, seat.approachX, seat.approachZ)) continue;
    const cell = cellAt(nav, seat.approachX, seat.approachZ);
    if (nav.region[cell] !== region) continue;
    if (others.some((other) => other !== npc && other.seat?.key === seat.key) || seatFull(npc, seat, others)) continue;
    // Nor where the player sits (#585).
    if (player && seatTakenByPlayer(player, player.floorIndex, seat.x, seat.z, bedOf(seat))) continue;
    eligible += 1;
    if (random() * eligible < 1) chosen = seat;
  }
  return chosen !== null && headForSeat(npc, nav, from, chosen);
}

/** Whether the item a seat is on already has as many people as it takes: a bed sleeps one, a double two (#907). */
function seatFull(npc: NpcState, seat: NpcSeat, others: readonly NpcState[]): boolean {
  let taken = 0;
  for (const other of others) if (other !== npc && other.seat?.itemId === seat.itemId) taken += 1;
  return taken >= seat.places;
}

/** Route from `from` to a seat's approach point and claim the seat; false when there is no way. */
function headForSeat(npc: NpcState, nav: NpcNav, from: number, seat: NpcSeat): boolean {
  // #1203: a chair at a table, sat down on from the side when the walker has the clips for it.
  const tableWay = canSitFromSide(npc, seat) && isFreeAt(nav, seat.tableIn!.x, seat.tableIn!.z);
  const cell = tableWay ? cellAt(nav, seat.tableIn!.x, seat.tableIn!.z) : cellAt(nav, seat.approachX, seat.approachZ);
  routeTo(npc, nav, from, cell);
  if (npc.pathLength === 0) return false;
  npc.stuck = 0;
  npc.seat = seat;
  npc.tableWay = tableWay;
  npc.seeking = null;
  npc.destination = cell;
  npc.goal.x = cellX(nav, cell);
  npc.goal.z = cellZ(nav, cell);
  npc.arrivalHeading = Number.NaN;
  return true;
}

/**
 * Head for something that meets the walker's most pressing need (#617):
 * the fridge or the stove, the bed or the sofa, a seat facing the TV or the
 * bookshelf, picked by `pickNeedSpot` among the spots it can reach that
 * nobody (walker or player) holds. `skip` is the need being met right now.
 * True when it set off; false leaves it to wander.
 */
export function planNeed(
  npc: NpcState,
  nav: NpcNav,
  seats: NpcSeats,
  spots: readonly NeedSpot[],
  random: () => number,
  others: readonly NpcState[] = [],
  player: PlayerBody | null = null,
  skip: NeedKind | null = null,
  bias: NeedBias = NO_BIAS
): boolean {
  if (spots.length === 0) return false;
  const from = standingCell(npc, nav);
  if (from < 0) return false;
  const region = nav.region[from];
  const reachable = (x: number, z: number): boolean => isFreeAt(nav, x, z) && nav.region[cellAt(nav, x, z)] === region;
  const usable = (spot: NeedSpot): boolean => {
    // A garden chore only while the garden wants it (#1121).
    if (spot.care && !gardenChoreWanted(spot)) return false;
    if (!reachable(spot.x, spot.z)) return false;
    if (spot.seatKey === null) {
      if (others.some((other) => other !== npc && claims(other, spot.x, spot.z))) return false;
      return player === null || Math.hypot(player.x - spot.x, player.z - spot.z) >= PERSONAL_SPACE;
    }
    return seatFree(npc, seats.get(spot.seatKey), others, player);
  };
  const spot = pickNeedSpot(npc.needs, spots, npc.position.x, npc.position.z, usable, random, skip, bias);
  if (!spot) return false;
  if (spot.seatKey !== null) {
    if (!headForSeat(npc, nav, from, seats.get(spot.seatKey)!)) return false;
  } else {
    const cell = cellAt(nav, spot.x, spot.z);
    routeTo(npc, nav, from, cell);
    if (npc.pathLength === 0) return false;
    npc.stuck = 0;
    npc.seat = null;
    npc.destination = cell;
    npc.goal.x = cellX(nav, cell);
    npc.goal.z = cellZ(nav, cell);
    npc.arrivalHeading = spot.heading;
  }
  npc.seeking = spot.need;
  npc.tvFor = spot.tv ?? null;
  npc.nextChore = spot.care ?? null;
  npc.nextCareSpot = spot.care ? spot : null;
  return true;
}

/** Whether a walker can take `seat`: only the rigged figure sits, one sitter per seat (#585). */
function seatFree(npc: NpcState, seat: NpcSeat | undefined, others: readonly NpcState[], player: PlayerBody | null): seat is NpcSeat {
  if (!seat || !npc.anim?.sit) return false;
  if (others.some((other) => other !== npc && other.seat?.key === seat.key) || seatFull(npc, seat, others)) return false;
  return !(player && seatTakenByPlayer(player, player.floorIndex, seat.x, seat.z, bedOf(seat)));
}

/**
 * The harvest to the kitchen (#1122): head for the nearest stove or oven the
 * walker can reach that nobody stands at, to cook what it picked. True
 * when it set off.
 */
export function planCook(
  npc: NpcState,
  nav: NpcNav,
  spots: readonly NeedSpot[],
  others: readonly NpcState[] = [],
  player: PlayerBody | null = null
): boolean {
  const from = standingCell(npc, nav);
  if (from < 0) return false;
  const region = nav.region[from];
  let best: NeedSpot | null = null;
  let bestGap = Number.POSITIVE_INFINITY;
  for (const spot of spots) {
    if (spot.seatKey !== null || !COOK_TYPES.has(spot.itemType) || !isFreeAt(nav, spot.x, spot.z)) continue;
    if (nav.region[cellAt(nav, spot.x, spot.z)] !== region || others.some((other) => other !== npc && claims(other, spot.x, spot.z))) continue;
    if (player && Math.hypot(player.x - spot.x, player.z - spot.z) < PERSONAL_SPACE) continue;
    const gap = Math.hypot(spot.x - npc.position.x, spot.z - npc.position.z);
    if (gap < bestGap) {
      best = spot;
      bestGap = gap;
    }
  }
  if (!best) return false;
  const cell = cellAt(nav, best.x, best.z);
  routeTo(npc, nav, from, cell);
  if (npc.pathLength === 0) return false;
  npc.stuck = 0;
  npc.seat = null;
  npc.destination = cell;
  npc.goal.x = cellX(nav, cell);
  npc.goal.z = cellZ(nav, cell);
  npc.arrivalHeading = best.heading;
  npc.seeking = 'hunger';
  npc.tvFor = null;
  npc.nextChore = 'cook';
  npc.nextCareSpot = null;
  return true;
}

/**
 * The dining-table chain (#904): a walker that fetched something from the
 * fridge or the stove takes it to a free chair at a table it can reach and
 * eats there, always at mealtimes and now and then between them
 * (`sitsToEat`). True when it set off for the chair.
 */
export function planMeal(
  npc: NpcState,
  nav: NpcNav,
  seats: NpcSeats,
  spots: readonly NeedSpot[],
  random: () => number,
  others: readonly NpcState[] = [],
  player: PlayerBody | null = null,
  hour = Number.NaN
): boolean {
  if (!npc.anim?.sit || !spots.some((spot) => spot.meal) || !sitsToEat(hour, random)) return false;
  const from = standingCell(npc, nav);
  if (from < 0) return false;
  const region = nav.region[from];
  const usable = (spot: NeedSpot): boolean =>
    isFreeAt(nav, spot.x, spot.z) && nav.region[cellAt(nav, spot.x, spot.z)] === region && seatFree(npc, seats.get(spot.seatKey ?? ''), others, player);
  const spot = pickMealSpot(spots, npc.position.x, npc.position.z, usable, random);
  if (!spot || !headForSeat(npc, nav, from, seats.get(spot.seatKey!)!)) return false;
  npc.seeking = 'hunger';
  return true;
}

function crossFadeTo(anim: NpcAnimation, next: ThreeNS.AnimationAction): void {
  if (anim.current === next) return;
  next.reset().play();
  anim.current.crossFadeTo(next, FADE_SECONDS, false);
  anim.current = next;
  anim.fadeEnds = anim.mixer.time + FADE_SECONDS;
}

/** The walk or, out on the lot, the stroll (#1194). */
/**
 * How much of its speed a walker covers: slower while it strolls, as long
 * as the stroll clip plays it (or it is the procedural figure), so the clip
 * and the ground agree.
 */
function stridePace(npc: NpcState): number {
  return npc.strolling && (!npc.anim || npc.anim.extra?.stroll) ? STROLL_PACE : 1;
}

function gaitOf(npc: NpcState): ThreeNS.AnimationAction {
  const anim = npc.anim!;
  return (npc.strolling ? anim.extra?.stroll : undefined) ?? anim.walk;
}

/**
 * Out on the lot the walk becomes a stroll, back indoors a walk again
 * (#1194): checked at each waypoint, not every frame.
 */
function followGait(npc: NpcState, nav: NpcNav): void {
  const out = nav.outdoor !== null && nav.outdoor !== undefined && !nav.outdoor.indoors(npc.position.x, npc.position.z);
  if (out === Boolean(npc.strolling)) return;
  npc.strolling = out;
  if (npc.anim && npc.mode === 'walk' && (npc.anim.current === npc.anim.walk || npc.anim.current === npc.anim.extra?.stroll)) crossFadeTo(npc.anim, gaitOf(npc));
}

/** A walker stops this close to another (m) at most to wave at the player, and no nearer than this. */
const GREET_RANGE = 3.2;
const GREET_MIN = 0.7;
/** Seconds before a walker waves at the player again. */
const GREET_COOLDOWN = 45;
/** Seconds a greeting's smile lasts. */
const GREET_SMILE = 3;
/** A chat starts only with this long (s) of the stop left: none on the way out. */
const CHAT_MIN_LEFT = 1.5;
/** Seconds of smile a chat ends with. */
const CHAT_SMILE = 1.5;

/**
 * In EXPLORE, the player walking up close (#1194): a walker standing about
 * with nothing in hand turns and waves, with a smile (#1196), once in a
 * while. True when it started.
 */
function greetPlayer(npc: NpcState, player: PlayerBody | null, nav: NpcNav): boolean {
  const wave = npc.anim?.extra?.wave;
  if (!wave || !player?.present || player.floorIndex !== npc.body.floorIndex) return false;
  if (npc.using || npc.asleep || npc.chat || (npc.greetCooldown ?? 0) > 0 || !Number.isNaN(player.seatX)) return false;
  const gap = Math.hypot(player.x - npc.position.x, player.z - npc.position.z);
  if (gap > GREET_RANGE || gap < GREET_MIN) return false;
  // Not through a wall: only a player it can see (review of #1194).
  if (sightBlocked(nav.colliders, npc.position.x, npc.position.z, player.x, player.z)) return false;
  npc.greetCooldown = GREET_COOLDOWN;
  npc.standHeading = headingTo(npc.position.x, npc.position.z, player.x, player.z);
  npc.phone = null;
  const length = wave.getClip().duration;
  npc.pause = Math.max(npc.pause, length + 0.3);
  // The wave ends in the stand clip, whatever the stop was playing (`stepWave`).
  npc.waveLeft = length;
  crossFadeTo(npc.anim!, wave);
  npc.repaintSettle = length + FADE_SECONDS;
  smile(npc, GREET_SMILE);
  return true;
}

/** A wave played out (#1194): back to standing, not the wave's last frame held. True when it ended now. */
function stepWave(npc: NpcState, delta: number): boolean {
  if (npc.waveLeft === undefined) return false;
  npc.waveLeft -= delta;
  if (npc.waveLeft > 0) return false;
  delete npc.waveLeft;
  const anim = npc.anim;
  if (anim && anim.current === anim.extra?.wave) standStill(npc, npc.group.position.y, anim.stand[0]);
  return true;
}

/** Starts a smile of `seconds` (#1196). */
function smile(npc: NpcState, seconds: number): void {
  const face = faceOf(npc);
  face.smileLength = seconds;
  face.smileLeft = seconds;
}

/**
 * Whether `other` is free to chat with: standing about at a stop, with
 * nothing in hand and no pressing need to go and meet (#1195).
 */
function chatFree(other: NpcState): boolean {
  return (
    other.mode === 'pause' &&
    !other.using &&
    !other.seeking &&
    !other.chat &&
    !other.asleep &&
    !other.step &&
    other.pause > CHAT_MIN_LEFT &&
    Boolean(other.anim?.extra?.talk && other.anim.extra.listen)
  );
}

/**
 * A walker just stopped (`chatTried` unset) next to another standing about:
 * now and then the two have a chat (#1195), face to face. True when one
 * started. One random draw per stop, and three more for the chat.
 */
function startNpcChat(npc: NpcState, npcs: readonly NpcState[], random: () => number, nav: NpcNav): boolean {
  if (npc.chatTried) return false;
  npc.chatTried = true;
  if (!chatFree(npc)) return false;
  let partner: NpcState | null = null;
  for (const other of npcs) {
    if (other === npc || !chatFree(other)) continue;
    if (!inChatRange(Math.hypot(other.position.x - npc.position.x, other.position.z - npc.position.z))) continue;
    // Never through a wall: a partition, or the shell between one indoors and one out (review of #1195).
    if (!sightBlocked(nav.colliders, npc.position.x, npc.position.z, other.position.x, other.position.z)) {
      partner = other;
      break;
    }
  }
  if (!partner || random() >= CHAT_CHANCE) return false;
  const link: NpcChat = { chat: startChat(random), members: [npc, partner] };
  for (const member of link.members) {
    const other = member === npc ? partner : npc;
    member.chat = link;
    member.phone = null;
    member.chatTried = true;
    member.standHeading = headingTo(member.position.x, member.position.z, other.position.x, other.position.z);
    // The chat decides when it is over (`endNpcChat`).
    member.pause = Number.POSITIVE_INFINITY;
  }
  playChatTurn(link);
  return true;
}

/** The speaker talks, the other listens. */
function playChatTurn(link: NpcChat): void {
  link.members.forEach((member, index) => {
    const action = index === link.chat.speaker ? member.anim?.extra?.talk : member.anim?.extra?.listen;
    // #1204: one still turning to face the other plays it once it has.
    if (member.anim && action && member.step?.kind === 'turn') member.step.after = action;
    else if (member.anim && action) {
      crossFadeTo(member.anim, action);
      member.repaintSettle = FADE_SECONDS;
    }
  });
}

/**
 * One step of a walker's chat: the first member steps the turn-taking; both
 * leave it if the other has gone (parked, removed, walked off). True when
 * the turn passed or the chat ended (a repaint).
 */
function stepNpcChat(npc: NpcState, npcs: readonly NpcState[], delta: number, random: () => number): boolean {
  const link = npc.chat!;
  const other = link.members[0] === npc ? link.members[1] : link.members[0];
  if (other.chat !== link || other.mode !== 'pause' || !npcs.includes(other)) {
    endNpcChat(link);
    return true;
  }
  if (link.members[0] !== npc) return false;
  const turned = stepChat(link.chat, delta, random);
  if (chatOver(link.chat)) {
    endNpcChat(link);
    // They part a moment apart.
    for (const member of link.members) member.pause = between(random, 0.4, 1.6);
    return true;
  }
  if (turned) playChatTurn(link);
  return turned;
}

/** The chat is over: both go back to standing (and set off once their pause runs out), smiling. */
function endNpcChat(link: NpcChat): void {
  for (const member of link.members) {
    if (member.chat !== link) continue;
    member.chat = null;
    if (!Number.isFinite(member.pause)) member.pause = 0.5;
    smile(member, CHAT_SMILE);
    pleaseNpc(member);
    if (member.anim && member.mode === 'pause') standStill(member, member.group.position.y, member.anim.stand[0]);
  }
}

/**
 * #1205: the paper shows while the walker sits reading (the clip, in the
 * seat) and follows its hands; up from the seat, or onto anything else, it
 * is put away at once.
 */
function holdPaper(npc: NpcState, paper: ThreeNS.Object3D, delta: number): void {
  const anim = npc.anim;
  const reading = npc.mode === 'seated' && anim !== null && anim.current === anim.extra?.sitRead && Boolean(anim.reading);
  // #1205 review: the forearms come up at the elbows to hold it up to read, clear of the legs.
  if (anim) {
    anim.readLift = easeToward(anim.readLift ?? 0, reading ? 1 : 0, delta, READ_LIFT_EASE);
    if (anim.readLift > 1e-3) {
      liftForearms(npc, anim.readLift * READ_FOREARM_LIFT);
      // And the eyes down to the page, not over it.
      bowHead(npc, anim.readLift * READ_HEAD_BOW, 0);
    }
  }
  paper.visible = reading;
  if (reading) holdNewspaper(paper, npc.group, anim!.reading!);
}

/** #1205 review: seconds the forearms take to come up to the paper or down again. */
const READ_LIFT_EASE = 0.15;

/** Bend both elbows up by `angle`, about the walker's left axis, over the clip's pose. */
function liftForearms(npc: NpcState, angle: number): void {
  const anim = npc.anim;
  if (!anim) return;
  if (anim.readArms === undefined) {
    const person = anim.mixer.getRoot() as ThreeNS.Object3D;
    const left = person.getObjectByName('Bip01_L_Forearm');
    const right = person.getObjectByName('Bip01_R_Forearm');
    anim.readArms = left && right ? [left, right] : null;
  }
  const arms = anim.readArms;
  if (!arms) return;
  const scratch = turnScratch(arms[0]);
  const group = npc.group.getWorldQuaternion(scratch.group);
  // A forearm reaching forward turns up about the walker's left (+x) by a negative angle.
  for (const arm of arms) turnAbout(arm, arm.getWorldQuaternion(scratch.world), group, scratch, 1, 0, -angle);
}

/** A walker's face state, made on first use. */
function faceOf(npc: NpcState): NpcFace {
  if (!npc.face) npc.face = { time: hash01(npc.id ?? 0, 1) * 10, pose: restingFace(), smileLeft: 0, smileLength: 0, blinks: blinkCycle(npc.id ?? 0) };
  return npc.face;
}

const faceScratch: FacePose = restingFace();
/** How fast the mouth follows its syllables, and a smile its target (s). */
const MOUTH_EASE = 0.04;
const SMILE_EASE = 0.2;
/** A friendly look while chatting. */
const CHAT_SMILE_LEVEL = 0.25;

/** Whether the walker is talking now: its turn in a chat, or on a call (in phrases with pauses). */
function speaking(npc: NpcState, time: number): boolean {
  if (npc.chat) return npc.chat.members[npc.chat.chat.speaker] === npc;
  if (npc.phone !== 'call') return false;
  // On a call it listens as much as it talks: 2.5 s spells.
  return hash01(npc.id ?? 0, Math.floor(time / 2.5)) < 0.55;
}

/**
 * The walker's face, one step on (#1196): a blink now and then (shut while
 * it sleeps), the mouth moving while it talks, a smile after a greeting or
 * a chat. Decorative, so it only runs with the walk step, which reduced
 * motion turns off. Allocation-free.
 */
function driveFace(npc: NpcState, delta: number, hour = Number.NaN): void {
  // #1209: the expression, on the face shapes; its eyelids join the blinks below.
  const lids = expressFace(npc, delta, hour, false);
  const bones = npc.anim?.face;
  if (!bones) return;
  const face = faceOf(npc);
  face.time += delta;
  const seed = npc.id ?? 0;
  const pose = face.pose;
  pose.blink = npc.asleep ? 1 : Math.max(lids, blinkAt(face.time, seed, face.blinks));
  pose.squint = npc.asleep ? 0 : (npc.expression?.face.squint ?? 0);
  if (speaking(npc, face.time)) mouthAt(face.time, seed, faceScratch);
  else {
    faceScratch.jaw = 0;
    faceScratch.round = 0;
  }
  pose.jaw = easeToward(pose.jaw, faceScratch.jaw, delta, MOUTH_EASE);
  pose.round = easeToward(pose.round, faceScratch.round, delta, MOUTH_EASE);
  let smiling = npc.chat ? CHAT_SMILE_LEVEL : 0;
  if (face.smileLeft > 0) {
    face.smileLeft = Math.max(0, face.smileLeft - delta);
    smiling = Math.max(smiling, smileAt(face.smileLength - face.smileLeft, face.smileLength));
  }
  // #1209: the pleased shape's smile takes over from the bones'.
  if (walkerFaces) smiling = walkerFaces.boneSmileUnder(smiling, npc.expression?.face.smile ?? 0);
  pose.smile = easeToward(pose.smile, smiling, delta, SMILE_EASE);
  poseFace(bones, pose);
  // #1206 review: asleep in its seat (there is no lying clip), it nods off.
  face.doze = easeToward(face.doze ?? 0, npc.asleep && npc.mode === 'seated' ? 1 : 0, delta, DOZE_EASE);
  if (face.doze > 1e-3) nodOff(npc, face.doze);
}

/**
 * #1209: the walker's expression now, eased onto its face shapes, or put
 * there at once when `still` (reduced motion), by three/walker-faces once
 * it has loaded. Returns how far its eyelids hang (tired eyes), for the blinks.
 */
function expressFace(npc: NpcState, delta: number, hour: number, still: boolean): number {
  const anim = npc.anim;
  if (!anim || !walkerFaces) return 0;
  expressionDoing.asleep = npc.asleep;
  expressionDoing.seated = inSeat(npc);
  expressionDoing.seeking = npc.seeking;
  expressionDoing.using = npc.using;
  expressionDoing.chore = npc.chore ?? null;
  const wants = bubbleNeed(npc.needs, npc.stranded ?? 0, expressionDoing);
  const face = walkerFaces.expressWalker(npc, anim, anim.mixer.getRoot() as ThreeNS.Object3D, { hour, energy: npc.needs.energy, wants }, delta, still);
  return npc.asleep ? 0 : face.lids;
}
const expressionDoing: WalkerDoing = { asleep: false, seated: false, seeking: null, using: null, chore: null };

/** #1209: a meal or a chat leaves the walker pleased for a while. */
function pleaseNpc(npc: NpcState): void {
  walkerFaces?.pleaseWalker(npc);
}

let walkerFaces: typeof import('../three/walker-faces') | null = null;
let walkerFacesLoad: Promise<unknown> | null = null;
/**
 * #1209: the expressions' code, in a chunk of its own, loaded once the
 * walkers start; until then faces show no expression. Exposed for tests.
 */
export function loadWalkerFaces(): Promise<unknown> {
  return (walkerFacesLoad ??= import('../three/walker-faces').then((module) => {
    walkerFaces = module;
  }));
}

/**
 * #1209, reduced motion: the walkers don't step, so each face is put in its
 * expression for the hour at once, with no easing and no blinks: the
 * shapes, and the eyelids half down when tired. True when anything changed.
 */
export function settleExpressions(storeys: ReadonlyMap<string, StoreyWalkers>, hour: number): boolean {
  let changed = false;
  for (const storey of storeys.values()) {
    for (const npc of storey.npcs) {
      const anim = npc.anim;
      if (!anim) continue;
      const before = npc.expression?.now;
      const lids = expressFace(npc, 0, hour, true);
      if (npc.expression?.now !== before) changed = true;
      if (anim.face) {
        const face = faceOf(npc);
        face.pose.blink = npc.asleep ? 1 : lids;
        face.pose.squint = npc.asleep ? 0 : (npc.expression?.face.squint ?? 0);
        if (poseFace(anim.face, face.pose)) changed = true;
      }
    }
  }
  return changed;
}

const dozeScratch = { pitch: 0, roll: 0 };
/** Scratch turns for `turnAbout`, made from the first bone's (the runtime module isn't at hand here). */
let boneTurns: { turn: ThreeNS.Quaternion; world: ThreeNS.Quaternion; group: ThreeNS.Quaternion; axis: ThreeNS.Vector3 } | null = null;

function turnScratch(bone: ThreeNS.Object3D): NonNullable<typeof boneTurns> {
  return (boneTurns ??= { turn: bone.quaternion.clone(), world: bone.quaternion.clone(), group: bone.quaternion.clone(), axis: bone.position.clone() });
}

/**
 * Turns the neck and the head, half each, forward and to the side by
 * `level` of a doze, about the walker's own left and forward axes: over
 * the clip's pose, which the next mixer update writes again.
 * Allocation-free once the bones are found.
 */
function nodOff(npc: NpcState, level: number): void {
  const { pitch, roll } = dozeAngles(level, npc.id ?? 0, dozeScratch);
  bowHead(npc, pitch, roll);
}

/** Turn the neck and the head, half each, forward by `pitch` and to the side by `roll` (radians), over the clip's pose. */
function bowHead(npc: NpcState, pitch: number, roll: number): void {
  const anim = npc.anim;
  if (!anim) return;
  if (anim.dozeBones === undefined) {
    const person = anim.mixer.getRoot() as ThreeNS.Object3D;
    const neck = person.getObjectByName('Bip01_Neck');
    const head = person.getObjectByName('Bip01_Head');
    anim.dozeBones = neck && head ? [neck, head] : null;
  }
  const bones = anim.dozeBones;
  if (!bones) return;
  const scratch = turnScratch(bones[0]);
  for (const bone of bones) {
    // A turn about a world axis, in the bone's own frame: Q' = Q · (W⁻¹ R W).
    const world = bone.getWorldQuaternion(scratch.world);
    const group = npc.group.getWorldQuaternion(scratch.group);
    turnAbout(bone, world, group, scratch, 1, 0, pitch / 2);
    turnAbout(bone, bone.getWorldQuaternion(scratch.world), group, scratch, 0, 1, roll / 2);
  }
}

/** Turn `bone` by `angle` about its walker's left (`left` 1) or forward (`forward` 1) axis; `world`: the bone's world turn. */
function turnAbout(
  bone: ThreeNS.Object3D,
  world: ThreeNS.Quaternion,
  group: ThreeNS.Quaternion,
  scratch: NonNullable<typeof boneTurns>,
  left: number,
  forward: number,
  angle: number
): void {
  if (angle === 0) return;
  scratch.axis.set(left, 0, forward).applyQuaternion(group).applyQuaternion(world.invert()).normalize();
  bone.quaternion.multiply(scratch.turn.setFromAxisAngle(scratch.axis, angle));
  bone.updateMatrixWorld(true);
}

/** Turn a walker toward a heading at `TURN_RATE`; true when it turned. */
function turnToward(group: ThreeNS.Group, heading: number, delta: number): boolean {
  const current = group.rotation.y;
  const diff = Math.atan2(Math.sin(heading - current), Math.cos(heading - current));
  if (Math.abs(diff) < 1e-3) return false;
  const maxTurn = TURN_RATE * delta;
  group.rotation.y = current + Math.max(-maxTurn, Math.min(maxTurn, diff));
  return true;
}

/** How far round the feet the ground is sampled for its slope (#670). */
const CONTACT_SLOPE_REACH = 0.25;

/**
 * How big a walker's ground patches stay where it stands (#670): whole
 * indoors and on level ground, smaller on the lot's slope or by a porch step.
 */
function contactSlopeScale(nav: NpcNav, x: number, z: number, groundY: number): number {
  if (!nav.outdoor) return 1;
  const r = CONTACT_SLOPE_REACH;
  const rise = Math.max(
    Math.abs(npcGroundY(nav, x + r, z) - groundY),
    Math.abs(npcGroundY(nav, x - r, z) - groundY),
    Math.abs(npcGroundY(nav, x, z + r) - groundY),
    Math.abs(npcGroundY(nav, x, z - r) - groundY)
  );
  return figureSlopeScale(rise / r);
}

/**
 * How far a walker's sun streak may run (#670): nowhere indoors or on a
 * storey with no lot (upstairs, where the roof and walls shade the floor and
 * a streak past the slab's edge would hang in the air); outdoors, up to the
 * house's footprint along the streak, so it never climbs a wall.
 */
export function streakReach(nav: NpcNav, x: number, z: number, sun: FigureSun): number {
  const lot = nav.outdoor;
  if (!lot || sun.strength <= 0 || sun.length <= 0 || lot.indoors(x, z)) return 0;
  const dx = Math.sin(sun.yaw);
  const dz = Math.cos(sun.yaw);
  for (let t = STREAK_REACH_STEP; t < sun.length; t += STREAK_REACH_STEP) {
    if (lot.indoors(x + dx * t, z + dz * t)) return t - STREAK_REACH_STEP;
  }
  return sun.length;
}

/** The step the streak's reach is walked out in, in metres. */
const STREAK_REACH_STEP = 0.1;
/** A walker's slope and streak reach are worked out again only past this move (or a new sun). */
const CONTACT_CELL = 0.15;

/** What a walker's ground patches were last worked out from (#670). */
interface ContactMemo {
  nav: NpcNav;
  cx: number;
  cz: number;
  sun: FigureSun;
  slope: number;
  reach: number;
}
const contactMemos = new WeakMap<NpcState, ContactMemo>();

/**
 * A walker's ground patches where it stands now (#670). The slope samples
 * and the streak's reach are worked out only when it reaches a new
 * CONTACT_CELL, the sun moves or the floor is re-planned.
 */
function groundContact(npc: NpcState, nav: NpcNav, storeyY: number): void {
  const { x, z } = npc.position;
  const groundY = npcGroundY(nav, x, z);
  const sun = figureSunOf(npc.group);
  const cx = Math.floor(x / CONTACT_CELL);
  const cz = Math.floor(z / CONTACT_CELL);
  let memo = contactMemos.get(npc);
  if (!memo || memo.nav !== nav || memo.cx !== cx || memo.cz !== cz || memo.sun !== sun) {
    memo = { nav, cx, cz, sun, slope: contactSlopeScale(nav, x, z, groundY), reach: streakReach(nav, x, z, sun) };
    contactMemos.set(npc, memo);
  }
  groundFigureContact(npc.group, storeyY + groundY, memo.slope, memo.reach);
}

/** The clear noon sun's intensity: a streak's full strength. */
const NOON_SUN = computeSkyProfile(12).sun.intensity;

/**
 * The walkers' sun streak (#670) for the hour and weather, from the same sky
 * profile that places the sun light: as dark as that light is strong against
 * a clear noon, so it pales with a low sun and under cloud as placed people's
 * real shadows do, and gone over twilight. No clock: none.
 */
export function walkerSun(hour: number, weather: Weather, site: SunSite | null = null): FigureSun {
  if (!Number.isFinite(hour)) return NO_FIGURE_SUN;
  const time = ((hour % 24) + 24) % 24;
  const sky = computeSiteSkyProfile(time, weather, site);
  return figureSun(sky.sun.position, ((1 - sky.twilight) * sky.sun.intensity) / NOON_SUN);
}

const stepScratch: WalkerPosition = { x: 0, z: 0 };
const targetScratch: WalkerPosition = { x: 0, z: 0 };

/**
 * Advances every NPC one frame and reports the biggest change: a walker that
 * moved (NPC_MOVED_REPAINT) or a rigged one idling needs a repaint, and procedural
 * walkers standing still need nothing.
 * Allocation-free: routes are planned into each walker's own buffer.
 */
export function stepNpcs(
  npcs: readonly NpcState[],
  delta: number,
  nav: NpcNav,
  storeyY: number,
  random: () => number = Math.random,
  seats: NpcSeats = EMPTY_SEATS,
  player: PlayerBody | null = null,
  spots: readonly NeedSpot[] = NO_SPOTS,
  hour = Number.NaN,
  pet: NpcBody | null = null,
  visitor: NpcBody | null = null
): NpcChange {
  let change: NpcChange = NPC_STILL;
  for (const npc of npcs) {
    // Garden walkers (#913): out on the lot the feet are on its ground (the slope, the porch steps).
    const floorY = storeyY + npcGroundY(nav, npc.position.x, npc.position.z);
    // Needs run down all the time and are met while using something (#617).
    decayNeeds(npc.needs, delta);
    if (npc.using && (npc.mode === 'pause' || npc.mode === 'seated')) refillNeed(npc.needs, npc.using, delta);
    // A rigged figure breathes and shifts its weight even while standing, so
    // it needs frames whenever it exists; the procedural one only when moving.
    if (npc.greetCooldown) npc.greetCooldown = Math.max(0, npc.greetCooldown - delta);
    if (npc.anim) {
      // #1204: the legs a held foot moved last frame, back as the clip has them, for the mixer to write over.
      if (npc.feetHeld) restoreFeetLegs(npc.anim);
      npc.anim.mixer.update(delta);
      // #1196: blinks, the talking mouth and the smile, over whatever the clip does.
      driveFace(npc, delta, hour);
      // #1205: the newspaper in the hands while it reads.
      if (npc.paper) holdPaper(npc, npc.paper, delta);
      if (change === NPC_STILL) change = NPC_REPAINT;
    }
    dropVanishedSeat(npc, seats, floorY, nav);
    // #1204: a step something else cut short.
    if (npc.step && !stepLive(npc, npc.step)) dropStep(npc);

    switch (npc.mode) {
      case 'pause':
      case 'blocked':
      case 'seated': {
        // #1204: a quarter turn to face what it stopped by (or who it talks to); the stop waits for it.
        const turning = npc.step?.kind === 'turn' ? npc.step : null;
        if (turning) {
          change = NPC_MOVED_REPAINT;
          if (!turnStepOn(npc, turning, nav, player, true)) break;
          const anim = npc.anim;
          if (anim) crossFadeTo(anim, turning.after ?? anim.stand[0] ?? anim.walk);
          npc.repaintSettle = Math.max(npc.repaintSettle, FADE_SECONDS);
          break;
        }
        npc.pause -= delta;
        if (npc.repaintSettle > 0) {
          npc.repaintSettle -= delta;
          change = NPC_MOVED_REPAINT;
        }
        // Turn to look at whatever it stopped by.
        if (npc.mode === 'pause' && !Number.isNaN(npc.standHeading)) {
          if (beginTurnTo(npc, npc.standHeading)) {
            npc.pause += delta;
            change = NPC_MOVED_REPAINT;
            break;
          }
          if (turnToward(npc.group, npc.standHeading, delta)) {
            // #1204: a small turn on the spot: the feet go with the clip, not held.
            npc.feetKeep = 0;
            change = NPC_MOVED_REPAINT;
          }
        }
        if (npc.mode === 'pause' && npc.anim) {
          // #1195: a chat with another walker standing by, turn by turn.
          if (npc.chat) {
            if (stepNpcChat(npc, npcs, delta, random)) change = NPC_MOVED_REPAINT;
          } else if (stepWave(npc, delta) || greetPlayer(npc, player, nav)) change = NPC_MOVED_REPAINT;
          else if (npc.waveLeft === undefined && npc.pause > CHAT_MIN_LEFT && !npc.using && startNpcChat(npc, npcs, random, nav)) change = NPC_MOVED_REPAINT;
        }
        // Asleep (#907): up at morning, or when the player comes for the bed or the sofa.
        if (npc.asleep && npc.pause > 0 && (!isSleepHour(hour) || playerWantsSeat(npc, player))) npc.pause = 0;
        if (npc.pause > 0) break;
        // A use that ran its course meets the need (#617).
        if (npc.using) refillNeed(npc.needs, npc.using, Number.POSITIVE_INFINITY);
        // #1209: a meal leaves it pleased.
        if (npc.using === 'hunger') pleaseNpc(npc);
        if (npc.mode === 'seated') standUp(npc, npc.seat ? seats.get(npc.seat.key) : undefined);
        else {
          if (npc.mode === 'blocked' && wayAheadBlocked(npc, npcs, player, pet, visitor)) {
            // Still in the way: head somewhere else, preferably not straight
            // back at whatever stopped it.
            npc.seat = null;
            planRoute(npc, nav, random, npcs, player);
            for (let retry = 0; retry < UNBLOCK_TRIES && wayAheadBlocked(npc, npcs, player, pet, visitor); retry++) {
              planRoute(npc, nav, random, npcs, player);
            }
          }
          startWalking(npc);
        }
        change = NPC_MOVED_REPAINT;
        break;
      }
      case 'sitDown':
      case 'standUp': {
        npc.pause -= delta;
        const seat = npc.seat;
        const goal = seat ? sitLift(npc, seat) : 0;
        const sit = npc.anim?.sit;
        // #1203: the table clips, from the side: they carry the body themselves.
        const fromSide = npc.anim !== null && (npc.anim.current === npc.anim.extra?.sitDownTable || npc.anim.current === npc.anim.extra?.standUpTable);
        const playing = fromSide ? npc.anim!.current : sit ? (npc.mode === 'sitDown' ? sit.down : sit.up) : null;
        const total = playing ? playing.getClip().duration : 0;
        const progress = total > 0 ? clamp(1 - npc.pause / total, 0, 1) : 1;
        const drawn = npc.mode === 'sitDown' ? progress : 1 - progress;
        npc.lift = goal * drawn;
        npc.group.position.y = floorY + npc.lift;
        // Drawn in under a table as it sits, out again as it gets up.
        // From the side the clips carry the body: the group stands still, at
        // the start spot to sit down, at the seated place to get up.
        const scoot = seat ? sitScoot(npc, seat) * (fromSide ? (npc.mode === 'standUp' ? 1 : 0) : drawn) : 0;
        npc.group.position.x = npc.position.x + (seat ? Math.sin(seat.rotation) * scoot : 0);
        npc.group.position.z = npc.position.z + (seat ? Math.cos(seat.rotation) * scoot : 0);
        change = NPC_MOVED_REPAINT;
        if (npc.pause > 0) break;
        // #1203: the table sit-down done, the group moves to where the body already is, the seated loop on.
        if (npc.mode === 'sitDown' && fromSide && seat) cutToSeated(npc, seat);
        // #1203: the table stand-up done: the group moves to where the body stands, the idle on.
        if (npc.mode === 'standUp' && fromSide && seat) {
          cutToStanding(npc, seat, floorY, nav);
          break;
        }
        if (npc.mode === 'sitDown' && npc.anim && sit) {
          npc.mode = 'seated';
          // In the seat for a need: resting, or watching TV (#617).
          npc.using = npc.seeking;
          // #910: watching TV from the sofa switches it on.
          npc.watching = npc.using === 'fun' ? (npc.tvFor ?? null) : null;
          npc.seeking = null;
          // At night a rest in a bed or on the sofa is a sleep (#907).
          npc.asleep = npc.using === 'energy' && isSleepHour(hour);
          const sitFor = npc.asleep ? SLEEP_SECONDS : npc.using ? SEATED_USE_SECONDS : SEATED_SECONDS;
          npc.pause = between(random, sitFor[0], sitFor[1]);
          // #1194: at the table or the desk, the arms on the top; on the sofa, now and then the phone.
          const seated = seatedClip(
            { using: npc.using, watchingTv: Boolean(npc.watching), asleep: npc.asleep, atTop: Boolean(npc.seat?.atTop), ...(npc.seat ? { seatType: npc.seat.itemType } : {}) },
            random
          );
          // #1205: the newspaper only with a paper to hold.
          const chosen = seated === 'sitRead' && !npc.paper ? undefined : seated === 'sitIdle' ? undefined : npc.anim.extra?.[seated];
          npc.phone = chosen && seated === 'sitPhone' ? 'text' : null;
          crossFadeTo(npc.anim, chosen ?? randomOf(sit.idle, random));
          npc.repaintSettle = FADE_SECONDS;
        } else {
          leaveSeat(npc, floorY, nav);
        }
        break;
      }
      case 'turn': {
        const seat = npc.seat;
        change = NPC_MOVED_REPAINT;
        if (!seat) {
          npc.mode = 'pause';
          npc.pause = 0;
          break;
        }
        // #1203: from the side, facing along the table to play the table sit-down.
        const side = npc.tableWay ? tablePlaces(npc, seat) : null;
        const facing = side ? side.start.yaw : seat.rotation;
        // #1204: a quarter turn with the clip; it steps a little, so it walks back onto the spot after.
        const turning = npc.step?.kind === 'turn' ? npc.step : null;
        if (turning) {
          // On the seat's spot, inside its footprint as the settle walks it: no colliders.
          if (!turnStepOn(npc, turning, nav, player, false)) break;
          if (Math.hypot(npc.target.x - npc.position.x, npc.target.z - npc.position.z) >= SEAT_SPOT_REACHED) {
            npc.mode = 'settle';
            crossFadeTo(npc.anim!, gaitOf(npc));
            break;
          }
        } else if (beginTurnTo(npc, facing)) break;
        if (turnToward(npc.group, facing, delta)) break;
        npc.group.rotation.y = facing;
        const down = side ? npc.anim?.extra?.sitDownTable : npc.anim?.sit?.down;
        if (npc.anim?.sit && down) {
          npc.mode = 'sitDown';
          npc.pause = down.getClip().duration;
          crossFadeTo(npc.anim, down);
        } else {
          leaveSeat(npc, floorY, nav);
        }
        break;
      }
      case 'settle':
      case 'leaveSeat': {
        // The last stretch into a seat and back out crosses its footprint, so
        // it is walked straight, not routed. The spot matters: stopping short
        // leaves the feet off the mark, or the walker still inside the chair.
        const dx = npc.target.x - npc.position.x;
        const dz = npc.target.z - npc.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance < SEAT_SPOT_REACHED) {
          change = NPC_MOVED_REPAINT;
          if (npc.mode === 'settle' && npc.seat) {
            npc.stuck = 0;
            npc.mode = 'turn';
            standStill(npc, floorY, npc.anim?.stand[0]);
          } else {
            // Up from a seat: walk somewhere before sitting again.
            npc.seat = null;
            arriveAtStop(npc, nav, floorY, random, npcs, null, player, spots, hour);
          }
          break;
        }
        // The stroll's own pace: its feet don't slide (#1194).
        const stride = Math.min(distance, npc.speed * stridePace(npc) * delta);
        // The player stands in the way (#585): stand and wait; a player who
        // stays gets walked round, out to free floor clear of it.
        if (player && bumpsPlayer(npc, player, npc.position.x + (dx / distance) * stride, npc.position.z + (dz / distance) * stride)) {
          if (npc.stuck === 0) standStill(npc, floorY, npc.anim?.stand[0]);
          // Repaints through the fade into standing, then rests.
          if (npc.stuck < FADE_SECONDS) change = NPC_MOVED_REPAINT;
          npc.stuck += delta;
          if (npc.stuck > STUCK_SECONDS) stepAroundPlayer(npc, nav, player);
          break;
        }
        if (npc.stuck > 0) {
          npc.stuck = 0;
          if (npc.anim) crossFadeTo(npc.anim, gaitOf(npc));
        }
        change = NPC_MOVED_REPAINT;
        npc.position.x += (dx / distance) * stride;
        npc.position.z += (dz / distance) * stride;
        turnToward(npc.group, Math.atan2(dx, dz), delta);
        npc.group.position.x = npc.position.x;
        npc.group.position.z = npc.position.z;
        // Garden walkers (#913): onto the ground under the new spot.
        if (nav.outdoor) npc.group.position.y = storeyY + npcGroundY(nav, npc.position.x, npc.position.z);
        break;
      }
      case 'walk': {
        // #1204: a quarter turn before setting off, then the start.
        const turning = npc.step?.kind === 'turn' ? npc.step : null;
        if (turning) {
          change = NPC_MOVED_REPAINT;
          if (turnStepOn(npc, turning, nav, player, true) && npc.anim && !setOff(npc, false)) crossFadeTo(npc.anim, gaitOf(npc));
          break;
        }
        // #1204: the stop played out: it stands where it ended, on the spot or as near as STOP_SLACK.
        if (npc.step?.kind === 'stop' && stepEnded(npc.step)) {
          npc.step = null;
          npc.pathIndex = npc.pathLength;
          arriveAtStop(npc, nav, floorY, random, npcs, seats, player, spots, hour);
          change = NPC_MOVED_REPAINT;
          break;
        }
        // The player sat down in the seat it was heading for (#585): pick again.
        if (npc.seat && player && seatTakenByPlayer(player, player.floorIndex, npc.seat.x, npc.seat.z, bedOf(npc.seat))) {
          npc.seat = null;
          npc.seeking = null;
          npc.pathLength = 0;
          npc.pathIndex = 0;
          npc.destination = -1;
        }
        while (npc.pathIndex < npc.pathLength) {
          const wx = npc.path[npc.pathIndex * 2]!;
          const wz = npc.path[npc.pathIndex * 2 + 1]!;
          if (Math.hypot(wx - npc.position.x, wz - npc.position.z) >= WAYPOINT_REACHED) break;
          npc.pathIndex += 1;
          // #1194: out on the lot it strolls, indoors it walks.
          followGait(npc, nav);
        }

        // #1204: the stop plays out with its own travel, past the route's last waypoint too.
        if (npc.step?.kind === 'stop') {
          stopStepOn(npc, npc.step, nav, player, delta);
          change = NPC_MOVED_REPAINT;
          break;
        }
        if (npc.pathIndex >= npc.pathLength && !continueRoute(npc, nav)) {
          if (npc.seat) {
            // At the seat's approach point: shuffle in to where the feet go.
            npc.mode = 'settle';
            npc.stuck = 0;
            // #1203: from the side, to where the table sit-down starts.
            const side = npc.tableWay ? tablePlaces(npc, npc.seat) : null;
            if (side) {
              npc.target.x = side.start.x;
              npc.target.z = side.start.z;
            } else sitFeet(npc, npc.seat, npc.target);
          } else arriveAtStop(npc, nav, floorY, random, npcs, seats, player, spots, hour);
          change = NPC_MOVED_REPAINT;
          break;
        }

        if (wayAheadBlocked(npc, npcs, player, pet, visitor)) {
          // Someone (or the pet, #1123) is in the way: stop, wait, try again.
          npc.mode = 'blocked';
          npc.pause = between(random, BLOCKED_SECONDS[0], BLOCKED_SECONDS[1]);
          npc.stuck = 0;
          standStill(npc, floorY, npc.anim?.stand[0]);
          change = NPC_MOVED_REPAINT;
          break;
        }

        change = NPC_MOVED_REPAINT;

        const wx = npc.path[npc.pathIndex * 2]!;
        const wz = npc.path[npc.pathIndex * 2 + 1]!;
        const dx = wx - npc.position.x;
        const dz = wz - npc.position.z;
        const distance = Math.hypot(dx, dz);
        // #1204: setting off and stopping, the clip's own travel; the last strides before a stop, fitted to it.
        const stopping = npc.step ? null : planStop(npc);
        if (stopping) {
          stopStepOn(npc, stopping, nav, player, delta);
          break;
        }
        const step = npc.step;
        if (step?.kind === 'start') fadeStartIntoWalk(npc, step);
        const ahead = step ? Math.max(0, stepMoved(npc, step).forward) : npc.speed * stridePace(npc) * delta * (npc.approach ?? 1);
        if (step?.kind === 'start' && stepEnded(step)) npc.step = null;
        const stride = Math.min(ahead, distance);
        targetScratch.x = npc.position.x + (dx / distance) * stride;
        targetScratch.z = npc.position.z + (dz / distance) * stride;
        // The route keeps clear of everything; the resolver is the guarantee
        // (a corner brushed between grid cells slides instead of clipping).
        const moved = moveWalkerTo(npc, nav, player, targetScratch.x, targetScratch.z, true);
        npc.stuck = moved < stride * STUCK_PROGRESS ? npc.stuck + delta : 0;
        if (npc.stuck > STUCK_SECONDS) {
          npc.seat = null;
          planRoute(npc, nav, random, npcs, player);
        }

        turnToward(npc.group, Math.atan2(dx, dz), delta);
        npc.group.position.x = npc.position.x;
        npc.group.position.z = npc.position.z;
        // Garden walkers (#913): onto the ground under the new spot.
        if (nav.outdoor && !npc.rig) npc.group.position.y = storeyY + npcGroundY(nav, npc.position.x, npc.position.z);

        if (npc.rig) {
          // Swing limbs about hips/shoulders; a small bob at each footfall.
          npc.phase += delta * npc.speed * 7;
          poseWalk(npc.rig, npc.phase);
          npc.group.position.y = floorY + Math.abs(Math.cos(npc.phase)) * 0.025;
        }
        break;
      }
      default: {
        const unreachable: never = npc.mode;
        throw new Error(`Unknown walker mode ${String(unreachable)}`);
      }
    }

    // #1204: the feet held on the floor through a step, and until each lifts after it.
    // A pose change only: the steps that move the walker say so themselves.
    if (npc.anim && (npc.step || npc.approach !== undefined || npc.feetHeld)) {
      holdFeet(npc, delta);
      if (change === NPC_STILL) change = NPC_REPAINT;
    }
    // Where the player's resolve and seat lookup find it (#585).
    moveNpcBody(npc.body, npc.position.x, npc.position.z, floorY, npc.body.floorIndex);
    const sitting = inSeat(npc) ? npc.seat : null;
    npc.body.seatX = sitting ? sitting.x : Number.NaN;
    npc.body.seatZ = sitting ? sitting.z : Number.NaN;
    npc.body.bedId = sitting ? bedOf(sitting) : null;
    // #670: the disc under the feet stays on the ground through a seat's lift
    // and the stride's bob, shrinks on a slope or a step, and the sun streak
    // keeps outdoors.
    groundContact(npc, nav, storeyY);
    // #906: a bubble over a walker whose most pressing need nothing it can reach meets.
    if (refreshBubble(npc) && change === NPC_STILL) change = NPC_REPAINT;
  }
  return change;
}

/**
 * Arrived at a stop: face whatever it came to see while it stands for a
 * moment (now and then dancing or reaching for something instead), and
 * plan where it goes next: what meets its most pressing need (#617), or
 * else sometimes one of `seats` (null: not a seat). At something that meets
 * a need it uses it instead: reaches into the fridge, takes a book, watches
 * the TV. It sets off after the pause. The hour (#907) tilts the pick: to
 * bed at night, to the kitchen at mealtimes.
 */
function arriveAtStop(
  npc: NpcState,
  nav: NpcNav,
  floorY: number,
  random: () => number,
  npcs: readonly NpcState[],
  seats: NpcSeats | null,
  player: PlayerBody | null,
  spots: readonly NeedSpot[],
  hour: number
): void {
  npc.standHeading = npc.arrivalHeading;
  refreshStranded(npc, nav, spots);
  // #1125: the room it stopped in colours its mood a little.
  npc.roomMood = moodShiftHere(nav, npc.position.x, npc.position.z);
  // Arrived where it set out for (not dropped short of a seat it lost).
  npc.using = npc.destination >= 0 ? npc.seeking : null;
  // A garden chore reached (#1121, #1122) is done now; the walker shows it through the stop.
  const care = npc.careSpot ?? null;
  const reached = care !== null && npc.destination >= 0 && Math.hypot(care.x - npc.position.x, care.z - npc.position.z) < CHORE_REACH;
  // Picking feeds no one: the harvest is cooked, then eaten, and those fill the walker (#1122).
  if (reached && care.care === 'harvest') npc.using = null;
  // #910: the TV it came to watch standing, before the next trip is planned.
  const tv = npc.using === 'fun' ? (npc.tvFor ?? null) : null;
  npc.seeking = null;
  const using = npc.using;
  if (reached) gardenChoreDone(care);
  else if (npc.chore !== 'cook' || npc.destination < 0) npc.chore = null;
  npc.nextChore = null;
  npc.nextCareSpot = null;
  // A harvest is carried to the stove and cooked there (#1122), then eaten as any meal.
  const toCook = reached && care.care === 'harvest' && planCook(npc, nav, spots, npcs, player);
  // Food from the fridge is eaten at the table when a chair there is free (#904).
  const toMeal = !toCook && using === 'hunger' && seats !== null && planMeal(npc, nav, seats, spots, random, npcs, player, hour);
  const toNeed = !toCook && !toMeal && planNeed(npc, nav, seats ?? EMPTY_SEATS, spots, random, npcs, player, using, needBias(hour));
  const toSeat =
    !toCook &&
    !toMeal &&
    !toNeed &&
    Boolean(npc.anim?.sit) &&
    seats !== null &&
    seats.size > 0 &&
    random() < SEAT_CHANCE &&
    planSeat(npc, nav, seats, random, npcs, player);
  if (!toCook && !toMeal && !toNeed && !toSeat) planRoute(npc, nav, random, npcs, player);
  // planNeed and planRoute leave what this stop is for alone.
  npc.using = using;
  npc.watching = tv;
  npc.mode = 'pause';
  npc.phone = null;
  // A stop's chance at a chat comes once, when it arrives (#1195).
  npc.chatTried = false;
  if (using) {
    // #1194: cook at the stove, reach into the fridge, wash at the basin or
    // the shower (#904), take a book; a screen, used standing, has no clip:
    // just a while in front of it.
    const itemType = nearestSpotType(spots, using, npc.position.x, npc.position.z);
    const choice = npc.chore === 'cook' ? 'work' : clipForUse(itemType, using);
    const work = choice === 'work' ? npc.anim?.extra?.work : undefined;
    const use = work ?? (choice === 'pickUp' ? npc.anim?.pickUp : choice === 'interact' || choice === 'work' ? npc.anim?.interact : null);
    if (work) {
      npc.pause = between(random, LOOP_SECONDS.work[0], LOOP_SECONDS.work[1]);
      standStill(npc, floorY, work);
      npc.repaintSettle = npc.pause;
    } else if (use) {
      npc.pause = use.getClip().duration + 0.3;
      standStill(npc, floorY, use);
      npc.repaintSettle = npc.pause;
    } else {
      npc.pause = between(random, STAND_USE_SECONDS[0], STAND_USE_SECONDS[1]);
      standStill(npc, floorY, npc.anim?.stand[0]);
    }
  } else {
    // #1194: mostly the idle; now and then a look round, a yawn (more when
    // tired or late), a call or a look at the phone.
    const choice = npc.anim?.extra ? standingClip(npc.needs.energy, isSleepHour(hour), random) : 'idle';
    const action = choice === 'idle' ? undefined : npc.anim?.extra?.[choice];
    if (action && choice === 'yawn') {
      npc.pause = action.getClip().duration + 0.3;
      standStill(npc, floorY, action);
      npc.repaintSettle = npc.pause;
    } else if (action && choice !== 'idle' && choice !== 'yawn') {
      const [low, high] = LOOP_SECONDS[choice];
      npc.pause = between(random, low, high);
      npc.phone = choice === 'phoneTalk' ? 'call' : choice === 'phoneText' ? 'text' : null;
      standStill(npc, floorY, action);
      npc.repaintSettle = npc.pause;
    } else {
      npc.pause = 1.5 + random() * 3;
      standStill(npc, floorY, npc.anim ? randomOf(npc.anim.stand, random) : undefined);
    }
  }
}

function standStill(npc: NpcState, floorY: number, action: ThreeNS.AnimationAction | undefined): void {
  // #1204: a quarter turn under way ends first, then this plays; a start or a stop is cut short.
  if (npc.step?.kind === 'turn' && action) {
    npc.step.after = action;
    return;
  }
  npc.step = null;
  delete npc.approach;
  if (npc.anim && action) {
    crossFadeTo(npc.anim, action);
    npc.repaintSettle = FADE_SECONDS;
  } else if (npc.rig) {
    poseWalk(npc.rig, 0, 0);
    npc.group.position.y = floorY;
  }
}

/** The player, on its feet on the sleeper's storey, came up to the sleeper's spot (#907). */
function playerWantsSeat(npc: NpcState, player: PlayerBody | null): boolean {
  const seat = npc.seat;
  if (!player?.present || !seat || player.floorIndex !== npc.body.floorIndex || !Number.isNaN(player.seatX)) return false;
  return Math.hypot(player.x - seat.x, player.z - seat.z) < PLAYER_WAKE_GAP;
}

function startWalking(npc: NpcState): void {
  // #1195: off it goes; the other walker in the chat stays a moment.
  if (npc.chat) endNpcChat(npc.chat);
  npc.phone = null;
  delete npc.waveLeft;
  // The trip planned at the last stop is under way (#1121).
  npc.chore = npc.nextChore ?? null;
  npc.careSpot = npc.nextCareSpot ?? null;
  npc.nextChore = null;
  npc.nextCareSpot = null;
  npc.using = null;
  // #1125: the room it stopped in moves its mood only while it is there.
  npc.roomMood = 0;
  npc.watching = null;
  npc.mode = 'walk';
  npc.pause = 0;
  npc.stuck = 0;
  npc.step = null;
  delete npc.approach;
  if (npc.anim && npc.pathIndex < npc.pathLength && !setOff(npc, true)) crossFadeTo(npc.anim, gaitOf(npc));
}

/** #1204: a walker given a new place at once (spawned, moved storeys) further than this (m) lets its feet go. */
const FEET_JUMP = 0.3;
/** #1204: a turn fades in from the stand clip over this (s). */
const TURN_FADE = 0.2;
/** #1204: how far (m) from the spot the stop's own travel may end and still be played (its steps stretched to it). */
const STOP_SLACK = 0.12;

/** #1204: the step clips a walker can play now: a rigged body that has them, walking (the garden's stroll has no start or stop). */
function stepsFor(npc: NpcState): StepMotions | null {
  const anim = npc.anim;
  if (!anim?.steps || !anim.extra?.walkStart || npc.strolling) return null;
  return anim.steps;
}

/** The person under the walker's group: its scale turns clip units into metres. */
function personOf(anim: NpcAnimation): ThreeNS.Object3D {
  return anim.mixer.getRoot() as ThreeNS.Object3D;
}

/** Metres left along the walker's route. */
function routeLeft(npc: NpcState): number {
  let length = 0;
  let x = npc.position.x;
  let z = npc.position.z;
  for (let i = npc.pathIndex; i < npc.pathLength; i++) {
    const wx = npc.path[i * 2]!;
    const wz = npc.path[i * 2 + 1]!;
    length += Math.hypot(wx - x, wz - z);
    x = wx;
    z = wz;
  }
  return length;
}

/** The turn (radians, −π..π) from `from` to `to`. */
function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Starts a step clip at clip time `at`, faded in from whatever plays over `fade` seconds. */
function beginStep(npc: NpcState, kind: NpcStep['kind'], action: ThreeNS.AnimationAction, root: RootTrack, at: number, fade: number): NpcStep {
  const anim = npc.anim!;
  action.reset().play();
  action.time = at;
  action.timeScale = kind === 'turn' ? TURN_PACE : anim.walk.timeScale;
  if (anim.current !== action) anim.current.crossFadeTo(action, fade, false);
  anim.current = action;
  anim.fadeEnds = anim.mixer.time + fade;
  const step: NpcStep = { kind, action, root, at, turnScale: 1, heading: Number.NaN, stride: 1, after: null };
  npc.step = step;
  npc.feetHeld = true;
  return step;
}

/**
 * #1204: a quarter turn to `heading` when the turn is one the clips cover
 * (lib/npc-steps TURN_MIN..TURN_MAX), the clip's turn scaled to it; what
 * was playing plays again after. False, and nothing starts, otherwise.
 */
function beginTurnTo(npc: NpcState, heading: number): boolean {
  const steps = stepsFor(npc);
  const anim = npc.anim;
  if (!steps || !anim?.extra?.turnLeft || !anim.extra.turnRight || Number.isNaN(heading)) return false;
  const angle = turnBetween(npc.group.rotation.y, heading);
  const turn = quarterTurnFor(angle, wholeTurn(steps.turnLeft), wholeTurn(steps.turnRight));
  if (!turn) return false;
  const after = anim.current === anim.walk || anim.current === anim.extra.stroll ? null : anim.current;
  const step = beginStep(npc, 'turn', anim.extra[turn.clip]!, steps[turn.clip].root, 0, TURN_FADE);
  step.turnScale = turn.scale;
  step.heading = heading;
  step.after = after;
  return true;
}

/**
 * #1204: setting off along the route with the start clip, after a quarter
 * turn when the route leads off to the side (`turnFirst`). False when the
 * route is too short for it, or turns off too sharply: the walk then fades
 * in as before.
 */
function setOff(npc: NpcState, turnFirst: boolean): boolean {
  const steps = stepsFor(npc);
  const anim = npc.anim;
  if (!steps || !anim?.extra?.walkStart || routeLeft(npc) < steps.startTravel * personOf(anim).scale.x + START_ROOM) return false;
  // Toward the first waypoint that is not underfoot.
  let heading = Number.NaN;
  for (let i = npc.pathIndex; i < npc.pathLength && Number.isNaN(heading); i++) {
    const dx = npc.path[i * 2]! - npc.position.x;
    const dz = npc.path[i * 2 + 1]! - npc.position.z;
    if (Math.hypot(dx, dz) > WAYPOINT_REACHED * 2) heading = Math.atan2(dx, dz);
  }
  if (Number.isNaN(heading)) return false;
  if (setsOffStraight(turnBetween(npc.group.rotation.y, heading))) {
    beginStep(npc, 'start', anim.extra.walkStart, steps.start.root, 0, TURN_FADE);
    return true;
  }
  return turnFirst && beginTurnTo(npc, heading);
}

/**
 * #1204: whether the step still plays (nothing else took over: a cut, a
 * new body, which keeps the clip but swaps the action). A mode that has no
 * use for it ends it.
 */
function stepLive(npc: NpcState, step: NpcStep): boolean {
  const anim = npc.anim;
  if (!anim) return false;
  const mode = npc.mode;
  if (step.kind === 'turn' ? mode !== 'walk' && mode !== 'pause' && mode !== 'blocked' && mode !== 'turn' : mode !== 'walk') return false;
  if (anim.current.getClip() === step.action.getClip()) {
    step.action = anim.current;
    return true;
  }
  // A start fading into the walk.
  return step.kind === 'start' && step.after !== null && anim.current === anim.walk;
}

/** #1204: ends a step that no longer plays; if its clip is still on, the walk or the stand takes over. */
function dropStep(npc: NpcState): void {
  const step = npc.step;
  npc.step = null;
  delete npc.approach;
  const anim = npc.anim;
  if (!step || !anim || anim.current.getClip() !== step.action.getClip()) return;
  const walking = npc.mode === 'walk' || npc.mode === 'settle' || npc.mode === 'leaveSeat';
  crossFadeTo(anim, walking ? gaitOf(npc) : (step.after ?? anim.stand[0] ?? anim.walk));
}

const stepScratchRoot = { forward: 0, side: 0, turn: 0 };

/** #1204: how the step's root moved since the last frame, in metres along and across the walker's facing, and its turn. */
function stepMoved(npc: NpcState, step: NpcStep): { forward: number; side: number; turn: number } {
  const now = Math.min(step.action.time, step.root.duration);
  rootStep(step.root, step.at, now, stepScratchRoot);
  step.at = now;
  const size = personOf(npc.anim!).scale.x * step.stride;
  stepScratchRoot.forward *= size;
  stepScratchRoot.side *= size;
  stepScratchRoot.turn *= step.turnScale;
  return stepScratchRoot;
}

const stepEnded = (step: NpcStep): boolean => step.at >= step.root.duration - 1e-4;

const moveToScratch: WalkerPosition = { x: 0, z: 0 };

/**
 * Moves the walker toward (x, z) as a walk step does: round the colliders
 * (`collide`), inside the nav's box (the lot's rectangle on a garden nav,
 * #913), never into the player (#585: it stays put). Sets `npc.position`
 * only; returns how far it moved.
 */
function moveWalkerTo(npc: NpcState, nav: NpcNav, player: PlayerBody | null, x: number, z: number, collide: boolean): number {
  moveToScratch.x = x;
  moveToScratch.z = z;
  stepScratch.x = x;
  stepScratch.z = z;
  // The route keeps clear of everything; the resolver is the guarantee
  // (a corner brushed between grid cells slides instead of clipping).
  if (collide) resolveWalkerStep(nav.colliders, npc.position, moveToScratch, NPC_RADIUS, stepScratch, nav.collisionOptions);
  let nx = Math.max(nav.minX, Math.min(nav.maxX, stepScratch.x));
  let nz = Math.max(nav.minZ, Math.min(nav.maxZ, stepScratch.z));
  if (player && bumpsPlayer(npc, player, nx, nz)) {
    nx = npc.position.x;
    nz = npc.position.z;
  }
  const moved = Math.hypot(nx - npc.position.x, nz - npc.position.z);
  npc.position.x = nx;
  npc.position.z = nz;
  return moved;
}

/**
 * #1204: one frame of a quarter turn: the group turns, and steps a little,
 * as the clip does (the steps scaled down with a smaller turn), round the
 * colliders when `collide`. When it is over the walker faces the heading
 * exactly and the step is cleared. True when it ended.
 */
function turnStepOn(npc: NpcState, step: NpcStep, nav: NpcNav, player: PlayerBody | null, collide: boolean): boolean {
  const moved = stepMoved(npc, step);
  const yaw = npc.group.rotation.y;
  const travel = Math.min(1, step.turnScale);
  const side = moved.side * travel;
  const forward = moved.forward * travel;
  moveWalkerTo(npc, nav, player, npc.position.x + side * Math.cos(yaw) + forward * Math.sin(yaw), npc.position.z - side * Math.sin(yaw) + forward * Math.cos(yaw), collide);
  npc.group.position.x = npc.position.x;
  npc.group.position.z = npc.position.z;
  npc.group.rotation.y = yaw + moved.turn;
  if (!stepEnded(step)) return false;
  npc.group.rotation.y = step.heading;
  npc.step = null;
  return true;
}

/**
 * #1204: one frame of a stop: the walker goes on by the clip's own travel,
 * toward the next waypoint while there is one (turning to it), else along
 * its heading, past the route's end: the route counts a waypoint reached
 * 15 cm short (WAYPOINT_REACHED), the stop was fitted to end on it.
 */
function stopStepOn(npc: NpcState, step: NpcStep, nav: NpcNav, player: PlayerBody | null, delta: number): void {
  // Back as well as forward: the clip settles its weight back a little at the end.
  const ahead = stepMoved(npc, step).forward;
  let heading = npc.group.rotation.y;
  if (npc.pathIndex < npc.pathLength) {
    const dx = npc.path[npc.pathIndex * 2]! - npc.position.x;
    const dz = npc.path[npc.pathIndex * 2 + 1]! - npc.position.z;
    if (Math.hypot(dx, dz) > 1e-3) {
      heading = Math.atan2(dx, dz);
      turnToward(npc.group, heading, delta);
    }
  }
  moveWalkerTo(npc, nav, player, npc.position.x + Math.sin(heading) * ahead, npc.position.z + Math.cos(heading) * ahead, true);
  npc.group.position.x = npc.position.x;
  npc.group.position.z = npc.position.z;
}

/** Whether a looping clip's time went past `mark` between `before` and `now`. */
function passed(before: number | undefined, now: number, mark: number): boolean {
  if (before === undefined) return false;
  if (now >= before) return before < mark && mark <= now;
  // Looped round.
  return mark > before || mark <= now;
}

/**
 * #1204: near the end of a route, the stop: the last strides are stretched
 * or shrunk (lib/npc-steps `approachStride`) so the walk reaches the stop's
 * entry step just where the stop's own travel ends on the spot; the stop
 * then plays from that step, and is returned. Where none fits (a short
 * route, or the spot too close), the walk runs on and stands with the old
 * fade.
 */
function planStop(npc: NpcState): NpcStep | null {
  const steps = stepsFor(npc);
  const anim = npc.anim;
  const walk = anim?.walk;
  if (!steps || !anim?.extra?.walkStop || !walk || anim.current !== walk || npc.seat || npc.destination < 0) {
    delete npc.approach;
    if (walk) npc.walkTimeBefore = walk.time;
    return null;
  }
  const last = npc.pathLength - 1;
  const endsThere = last >= 0 && Math.hypot(npc.path[last * 2]! - npc.goal.x, npc.path[last * 2 + 1]! - npc.goal.z) < WAYPOINT_REACHED;
  const length = walk.getClip().duration;
  const metresPerClipSecond = anim.walkClipSpeed ?? PERSON_MEASURES.female.walkClipSpeed;
  const cycle = length * metresPerClipSecond;
  const stop = steps.stopTravel * personOf(anim).scale.x;
  const left = endsThere ? routeLeft(npc) : Number.POSITIVE_INFINITY;
  const before = npc.walkTimeBefore;
  npc.walkTimeBefore = walk.time;
  if (left > stop + cycle * 4) {
    delete npc.approach;
    return null;
  }
  const { stopFrom, stopWalkAt } = steps.joins;
  if (before !== undefined && passed(before, walk.time, stopWalkAt) && Math.abs(left - stop) <= STOP_SLACK) {
    // The clip time the walker's place matches: the walk's time this frame, less the step it has not taken yet.
    const behind = (walk.time - before + length) % length;
    const at = stopFrom + ((walk.time - stopWalkAt + length) % length);
    const step = beginStep(npc, 'stop', anim.extra.walkStop, steps.stop.root, at, STEP_FADE);
    step.at = Math.max(0, at - behind);
    step.stride = left / Math.max(1e-6, stopAhead(steps.stop.root, step.at) * personOf(anim).scale.x);
    delete npc.approach;
    return step;
  }
  const toEntry = (((stopWalkAt - walk.time) % length) + length) % length;
  const toEntryMetres = toEntry * metresPerClipSecond;
  // Fitted; or, about to reach the entry step close enough as it is, unchanged.
  const stride = approachStride(left, toEntryMetres, cycle, stop) ?? (Math.abs(left - toEntryMetres - stop) <= STOP_SLACK ? 1 : null);
  if (stride === null) delete npc.approach;
  else npc.approach = stride;
  return null;
}

/**
 * #1204: the start's end: the walk fades in at the step that matches the
 * start's last frame (lib/npc-steps STEP_JOINS), timed so the two meet as
 * the start ends.
 */
function fadeStartIntoWalk(npc: NpcState, step: NpcStep): void {
  const anim = npc.anim!;
  const steps = anim.steps;
  if (!steps || step.after) return;
  const left = (step.root.duration - step.action.time) / Math.max(1e-6, step.action.timeScale);
  if (left > STEP_FADE) return;
  const walk = anim.walk;
  const length = walk.getClip().duration;
  walk.reset().play();
  walk.time = (((steps.joins.startWalkAt - left * walk.timeScale) % length) + length) % length;
  step.action.crossFadeTo(walk, left, false);
  anim.current = walk;
  anim.fadeEnds = anim.mixer.time + left;
  step.after = walk;
}

/** #1204: the legs back as the clip had them before the feet were held (three/walker-feet `restoreLegs`). */
function restoreFeetLegs(anim: NpcAnimation): void {
  const feet = walkerFeet(personOf(anim));
  if (feet) restoreLegs(feet);
}

/**
 * #1204: the feet held on the floor while a step plays, and after it until
 * each has lifted (three/walker-feet); a walker moved at once lets go.
 */
function holdFeet(npc: NpcState, delta: number): void {
  const anim = npc.anim;
  if (!anim || !npc.group.visible) return;
  const feet = walkerFeet(personOf(anim));
  if (!feet) return;
  const at = (npc.feetAt ??= { x: npc.group.position.x, z: npc.group.position.z });
  if (Math.hypot(npc.group.position.x - at.x, npc.group.position.z - at.z) > FEET_JUMP) releaseFeet(feet);
  at.x = npc.group.position.x;
  at.z = npc.group.position.z;
  // On its feet: held through a step, then for FEET_KEEP; sitting down, lying, anything else: let go.
  const standing = npc.mode === 'walk' || npc.mode === 'pause' || npc.mode === 'blocked' || npc.mode === 'turn';
  const stepping = Boolean(npc.step) || npc.approach !== undefined;
  npc.feetKeep = stepping ? FEET_KEEP : Math.max(0, (npc.feetKeep ?? 0) - delta);
  const hold = !standing || npc.feetKeep <= 0 ? 'none' : stepping ? 'new' : 'keep';
  npc.feetHeld = lockFeet(npc.group, personOf(anim), feet, npc.group.position.y, delta, hold);
}

/**
 * Up out of the seat. `current`: the seat as the floor has it now (#1203
 * review): a walker that sat down from the side gets up to the other side
 * only if that way is still free, not by what was free when it sat down.
 */
function standUp(npc: NpcState, current?: NpcSeat): void {
  npc.asleep = false;
  npc.phone = null;
  // #1205: the newspaper is put away first.
  if (npc.paper) npc.paper.visible = false;
  // #910: up off the sofa, the TV goes off.
  npc.watching = null;
  npc.mode = 'standUp';
  npc.pause = 0;
  if (!npc.anim?.sit) return;
  // #1203: sat down from the side, up to the other side when that is free.
  const side = npc.tableWay && current?.tableOut ? npc.anim.extra?.standUpTable : undefined;
  if (side && current) npc.seat = current;
  const up = side && tablePlaces(npc, current!) ? side : npc.anim.sit.up;
  npc.pause = up.getClip().duration;
  crossFadeTo(npc.anim, up);
}

/** #1203: whether a walker sits on `seat` from the side: a seat with the way, a body with the clips. */
function canSitFromSide(npc: NpcState, seat: NpcSeat): boolean {
  const anim = npc.anim;
  return Boolean(seat.tableIn && anim?.sit && anim.extra?.sitDownTable && anim.extra.sitTable && anim.tableSit);
}

/** #1203: the group's places for the table clips at `seat`, at the walker's size; null without them. */
function tablePlaces(npc: NpcState, seat: NpcSeat): TablePlaces | null {
  const anim = npc.anim;
  if (!anim?.tableSit) return null;
  // Worked out once per seat (#1203 review: not every frame of the turn).
  const kept = npc.tablePlan;
  if (kept && kept.seat === seat && kept.frames === anim.tableSit) return kept.places;
  const person = anim.mixer.getRoot() as ThreeNS.Object3D;
  const places = tableSitPlaces(seat, seat.rotation, person.scale.x, anim.tableSit);
  npc.tablePlan = { seat, frames: anim.tableSit, places };
  return places;
}

type TablePlaces = { start: GroupPlace; seated: GroupPlace; exit: GroupPlace };

/**
 * Switch to `action` at once, no fade (#1203): at a cut the two clips'
 * frames are the same pose, so the group moves under it and nothing shows.
 * Posed now, for the frame about to be drawn.
 */
function cutTo(anim: NpcAnimation, action: ThreeNS.AnimationAction): void {
  anim.mixer.stopAllAction();
  action.reset().play();
  anim.current = action;
  delete anim.fadeEnds;
  anim.mixer.update(0);
}

/**
 * #1203: the table sit-down has played: the hips are on the seat with the
 * body turned to the table. The group moves to the seated place (facing the
 * seat's way) as the seated loop starts in the very same pose; its feet
 * spot is the regular one, so the regular stand-up (drawn out) still works.
 */
function cutToSeated(npc: NpcState, seat: NpcSeat): void {
  const anim = npc.anim;
  const places = tablePlaces(npc, seat);
  const seated = anim?.extra?.sitTable;
  if (!anim || !places || !seated) return;
  cutTo(anim, seated);
  npc.group.position.x = places.seated.x;
  npc.group.position.z = places.seated.z;
  npc.group.rotation.y = places.seated.yaw;
  // Where the feet would stand for the regular way up, the group drawn in from there.
  sitFeet(npc, seat, npc.position);
  const scoot = sitScoot(npc, seat);
  npc.position.x = places.seated.x - Math.sin(seat.rotation) * scoot;
  npc.position.z = places.seated.z - Math.cos(seat.rotation) * scoot;
}

/**
 * #1203: the table stand-up has played: the walker stands beside the chair
 * to the sitter's left. The group moves under it, the idle on, and it is
 * out of the seat there.
 */
function cutToStanding(npc: NpcState, seat: NpcSeat, floorY: number, nav: NpcNav): void {
  const anim = npc.anim;
  const places = tablePlaces(npc, seat);
  const idle = anim?.stand[0];
  if (!anim || !places || !idle) return;
  cutTo(anim, idle);
  npc.position.x = places.exit.x;
  npc.position.z = places.exit.z;
  npc.group.position.set(places.exit.x, floorY, places.exit.z);
  npc.group.rotation.y = places.exit.yaw;
  npc.lift = 0;
  npc.using = null;
  npc.stuck = 0;
  npc.tableWay = false;
  // A step back from the table, onto free floor; the nearest, if something was put there meanwhile.
  npc.mode = 'leaveSeat';
  const out = seat.tableOut && isFreeAt(nav, seat.tableOut.x, seat.tableOut.z) ? seat.tableOut : null;
  const cell = out ? -1 : nearestFreeCell(nav, npc.position.x, npc.position.z);
  npc.target.x = out ? out.x : cell >= 0 ? cellX(nav, cell) : npc.position.x;
  npc.target.z = out ? out.z : cell >= 0 ? cellZ(nav, cell) : npc.position.z;
  crossFadeTo(anim, gaitOf(npc));
}

/**
 * On its feet in front of the seat: step straight back out to the approach
 * point, or, when that isn't free floor any more (the seat was moved onto
 * it, or something put there) or the seat was given up, to the nearest spot
 * that is.
 */
function leaveSeat(npc: NpcState, floorY: number, nav: NpcNav): void {
  npc.mode = 'leaveSeat';
  npc.stuck = 0;
  npc.using = null;
  npc.lift = 0;
  npc.group.position.y = floorY;
  const seat = npc.seat;
  if (seat && isFreeAt(nav, seat.approachX, seat.approachZ)) {
    npc.target.x = seat.approachX;
    npc.target.z = seat.approachZ;
  } else {
    const cell = nearestFreeCell(nav, npc.position.x, npc.position.z);
    npc.target.x = cell >= 0 ? cellX(nav, cell) : npc.position.x;
    npc.target.z = cell >= 0 ? cellZ(nav, cell) : npc.position.z;
  }
  if (npc.anim) crossFadeTo(npc.anim, gaitOf(npc));
}

/** The seat was moved or deleted: give it up, standing first if sat on it. */
function dropVanishedSeat(npc: NpcState, seats: NpcSeats, floorY: number, nav: NpcNav): void {
  const seat = npc.seat;
  if (!seat) return;
  const current = seats.get(seat.key);
  if (current && current.x === seat.x && current.z === seat.z && current.rotation === seat.rotation) return;
  // Whatever it was heading there for, it isn't getting it there.
  npc.seeking = null;
  if (npc.mode === 'seated') standUp(npc);
  else if (npc.mode === 'walk') {
    // Still on its way, on free floor: stop where it is and pick somewhere else.
    npc.seat = null;
    npc.pathLength = 0;
    npc.pathIndex = 0;
    npc.destination = -1;
  } else if (npc.mode === 'settle' || npc.mode === 'turn') {
    // Stepping in, inside the seat's old footprint, which the moved seat may
    // still cover (turned in place): step out to the nearest free floor.
    npc.seat = null;
    leaveSeat(npc, floorY, nav);
  } else if (npc.mode === 'sitDown' && npc.anim && npc.anim.current === npc.anim.extra?.sitDownTable) {
    // #1203 review: sitting down from the side, the chair gone: no seat to
    // land on. Back up on its feet where it stood, then to free floor.
    npc.seat = null;
    npc.tableWay = false;
    leaveSeat(npc, floorY, nav);
  }
  // Mid regular sit-down, stand-up or leaving: finish with the old seat's numbers.
}

/**
 * The look-ahead along the route: another person (a walker, or the
 * player) close by and roughly in front. Furniture, partitions and placed people need no look-ahead: the
 * route already keeps clear of them, and a change to the floor re-routes
 * every walker (`rehomeNpcs`). Allocation-free.
 */
export function wayAheadBlocked(
  npc: NpcState,
  npcs: readonly NpcState[],
  player: PlayerBody | null = null,
  pet: NpcBody | null = null,
  visitor: NpcBody | null = null
): boolean {
  if (npc.pathIndex >= npc.pathLength) return false;
  const dx = npc.path[npc.pathIndex * 2]! - npc.position.x;
  const dz = npc.path[npc.pathIndex * 2 + 1]! - npc.position.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return false;
  const ux = dx / distance;
  const uz = dz / distance;
  for (const other of npcs) {
    if (other === npc) continue;
    const ox = other.position.x - npc.position.x;
    const oz = other.position.z - npc.position.z;
    const gap = Math.hypot(ox, oz);
    if (gap < 1e-6 || gap > BLOCKING_GAP) continue;
    if ((ox * ux + oz * uz) / gap > NPC_VIEW_COS) return true;
  }
  // The player is a person too (#585).
  if (player) {
    const ox = player.x - npc.position.x;
    const oz = player.z - npc.position.z;
    const gap = Math.hypot(ox, oz);
    if (gap < 1e-6 || (gap <= BLOCKING_GAP && (ox * ux + oz * uz) / gap > NPC_VIEW_COS)) return true;
  }
  // The pet on its storey (#1123): nobody steps on it. A visitor on the lot (the delivery, #1207) is a person too.
  return bodyAhead(npc, pet, ux, uz) || bodyAhead(npc, visitor, ux, uz);
}

/** Whether a body is close by and roughly ahead of a walker heading (ux, uz). */
function bodyAhead(npc: NpcState, body: NpcBody | null, ux: number, uz: number): boolean {
  if (!body) return false;
  const ox = body.collider.cx - npc.position.x;
  const oz = body.collider.cz - npc.position.z;
  const gap = Math.hypot(ox, oz);
  return gap < 1e-6 || (gap <= BLOCKING_GAP && (ox * ux + oz * uz) / gap > NPC_VIEW_COS);
}

/**
 * Held too long by the player on the straight stretch into or out of a
 * seat (#585): give the seat up and step out to the nearest free floor
 * clear of the player instead.
 */
/** The bed a seat is on, null for any other seat: a bed seats one party (`lib/npc-bodies`). */
function bedOf(seat: NpcSeat): string | null {
  return isBedType(seat.itemType) ? seat.itemId : null;
}

function stepAroundPlayer(npc: NpcState, nav: NpcNav, player: PlayerBody): void {
  let best = -1;
  let bestGap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < nav.freeCount; i++) {
    const cell = nav.free[i]!;
    const x = cellX(nav, cell);
    const z = cellZ(nav, cell);
    if (Math.hypot(player.x - x, player.z - z) < PLAYER_GAP + NPC_RADIUS) continue;
    const gap = Math.hypot(npc.position.x - x, npc.position.z - z);
    if (gap < bestGap) {
      best = cell;
      bestGap = gap;
    }
  }
  npc.seat = null;
  npc.seeking = null;
  npc.using = null;
  npc.mode = 'leaveSeat';
  npc.stuck = 0;
  if (best >= 0) {
    npc.target.x = cellX(nav, best);
    npc.target.z = cellZ(nav, best);
  }
  if (npc.anim) crossFadeTo(npc.anim, gaitOf(npc));
}

/** Whether a walker stands within reach of the player's body. */
function onPlayer(npc: NpcState, player: PlayerBody): boolean {
  return Math.hypot(player.x - npc.position.x, player.z - npc.position.z) < PLAYER_GAP;
}

/**
 * Show the walkers of a shown storey that were held back because they
 * stood on the player (#585), now that it has moved off. True when one
 * appeared.
 */
function revealHeld(npcs: readonly NpcState[], player: PlayerBody | null): boolean {
  let revealed = false;
  for (const npc of npcs) {
    if (npc.group.visible || (player && onPlayer(npc, player))) continue;
    npc.group.visible = true;
    revealed = true;
  }
  return revealed;
}

/** Whether moving to (x, z) takes the walker into the player, closer than it already is. */
function bumpsPlayer(npc: NpcState, player: PlayerBody, x: number, z: number): boolean {
  const after = Math.hypot(player.x - x, player.z - z);
  return after < PLAYER_GAP && after < Math.hypot(player.x - npc.position.x, player.z - npc.position.z);
}

/** How far in front of the hips the sitting clip wants the feet: the body's thigh, at its height. */
function sitHipBack(npc: NpcState): number {
  return (npc.anim?.sitHipBack ?? PERSON_MEASURES.female.sitHipBack) * npc.scale;
}

/**
 * How far the body slides forward while it sits down (and back while it
 * gets up): at a table or a desk the feet can't stand where the clip wants
 * them, under the top (`NpcSeat.standRoom`), so the walker stands clear of
 * it and is drawn in as it sits, its legs ending under the table.
 */
function sitScoot(npc: NpcState, seat: NpcSeat): number {
  return Math.max(0, sitHipBack(npc) - (seat.standRoom ?? Number.POSITIVE_INFINITY));
}

/** Where the feet stand so the sitting clip lands the hips on the seat, into `out`. */
function sitFeet(npc: NpcState, seat: NpcSeat, out: { x: number; z: number }): void {
  const forward = sitHipBack(npc) - sitScoot(npc, seat);
  out.x = seat.x + Math.sin(seat.rotation) * forward;
  out.z = seat.z + Math.cos(seat.rotation) * forward;
}

/** Lift the root so the hips meet a seat higher (or lower) than the clip's (`lib/seat-surface` `sitLift`; a child on the cushion, #1197). */
export function sitLift(npc: Pick<NpcState, 'anim' | 'scale'>, seat: Pick<NpcSeat, 'seatHeight' | 'sink'>): number {
  // Into a sofa's cushions (`NpcSeat.sink`): the feet reach the floor.
  return seatSitLift(seat.seatHeight, seat.sink ?? 0, (npc.anim?.sitSurfaceHeight ?? PERSON_MEASURES.female.sitSurfaceHeight) * npc.scale, npc.anim?.child === true);
}

function randomOf<T>(list: readonly T[], random: () => number): T {
  return list[Math.floor(random() * list.length)] ?? list[0]!;
}

function between(random: () => number, min: number, max: number): number {
  return min + random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
