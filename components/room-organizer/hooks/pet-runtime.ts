/**
 * The pet's life in the scene (#1123), loaded with `import()` by
 * `use-pet.ts` only once a pet is about in EXPLORE: its figure, its nav and
 * its step on the frame budget. No React.
 *
 * The placed pet is hidden while this runs (moved to a layer the camera, the
 * shadow map and the pointer never see) and the figure walks from its spot:
 * it trots after the people (walkers and the player), eats at its bowl,
 * naps in its bed, in a patch of sun or up on the cat tree (`lib/pet-life`).
 * It walks the walkers' nav code (`lib/npc-path`), on its own storey only,
 * and out through a pet flap into the garden in garden hours. Like a
 * walker it is parked (hidden, frozen, no body) while its storey isn't
 * drawn, except out on the lot of the ground storey; the placed pet shows
 * meanwhile, and the figure comes back only once the player is off its spot
 * (#585). It is solid to the player, so it never stands in their way: it
 * steps aside when they come at it or stand on it, leaves a spot they stand
 * at, doesn't trail after someone standing still and never stops in a
 * doorway. It never edits the house: dispose shows the placed pet again
 * where it was.
 */

import { floorKeepOut } from '../lib/floor-keep-out';
import { type NpcBody, type NpcHandOff, PET_BODY_RADIUS, createPetBody, moveNpcBody } from '../lib/npc-bodies';
import { type NpcBuilding, gardenNavInput, gardenOpen, gardenSignature, onTheLot } from '../lib/npc-garden';
import {
  MAX_PATH_POINTS,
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
} from '../lib/npc-path';
import { isSleepHour } from '../lib/npc-schedule';
import {
  type LivingPet,
  type PetNeeds,
  type PetPerson,
  type PetPlan,
  type PetSpot,
  PET_SLEEP_SECONDS,
  PET_USE_SECONDS,
  choosePetPlan,
  decayPetNeeds,
  findPetSpots,
  freshPetNeeds,
  hasPetFlapOut,
  headingTo,
  nearestPerson,
  petNavItems,
  refillPetNeed,
  sunnySpots,
} from '../lib/pet-life';
import { floorElevation } from '../lib/storeys';
import { type WalkerPosition, resolveWalkerStep } from '../lib/walk-collision';
import { disposeObject } from '../three/builder-utils';
import { PET_WALKER_TAG } from '../three/camera-vision';
import { createFigureContacts, detachFigureContact, figureSunOf, groundFigureContact } from '../three/contact-shadow';
import { computeSiteSkyProfile, computeSkyProfile } from '../three/lighting';
import { type PetRig, buildPetFigure, poseEat, poseNap, poseStand, poseTrot } from '../three/pet-figure';
import { streakReach, walkerSun } from './use-npcs';
import type { InteriorWall, SunSite, Weather } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('../three/three-runtime');

/** What the runtime reads each sync and step, live. */
export interface PetInputs {
  /** The house as it is, the placed pet included. */
  building: NpcBuilding;
  pet: LivingPet;
  /** The storeys drawn now (#580). */
  shownFrom: number;
  shownTo: number;
  handOff: NpcHandOff;
  /** The hour of the day; NaN with no clock. */
  hour: number;
  weather: Weather;
  sunSite: SunSite | null;
}

export interface PetRuntime {
  /** Bring the pet in line with the house and the storeys drawn; true when the picture changed. */
  sync(): boolean;
  /** One step on the frame budget; true asks for a repaint. */
  step(delta: number): boolean;
  /** Take the pet out and show the placed one again. */
  dispose(): void;
}

type PetMode = 'walk' | 'pause' | 'blocked' | 'settle' | 'use' | 'leave';

/** Trotting speed (m/s), a little quicker than a walker. */
const SPEED = 0.95;
const TURN_RATE = 8;
const WAYPOINT_REACHED = 0.12;
/** Close enough to the spot in a bed, at a bowl, on a perch. */
const SPOT_REACHED = 0.02;
/** It stops this far from the person it follows, and sets off again past `FOLLOW_SLACK` more. */
const FOLLOW_GAP = 0.85;
const FOLLOW_SLACK = 0.6;
/** How long it keeps after someone before thinking again (s). */
const FOLLOW_SECONDS = [8, 16] as const;
/** How often a follow re-aims at the person (s). */
const FOLLOW_REAIM = 0.8;
/** A person or walker this close and ahead stops it (m), as a walker stops (#585). */
const BLOCKING_GAP = 0.55;
const VIEW_COS = 0.5;
/** Never closer than this to anyone's middle (m): its body and theirs. */
const PERSON_GAP = 0.42;
const PAUSE_SECONDS = [2, 5] as const;
const BLOCKED_SECONDS = [0.5, 1.1] as const;
const STUCK_SECONDS = 1.5;
/** The tail wags this long at a stop, then it stands still (and costs no frames). */
const WAG_SECONDS = 1.6;
/** The player this close wakes a napping pet (m). */
const WAKE_GAP = 1.0;
/** A spot is usable when its approach lands within this of free floor the pet can reach (m). */
const APPROACH_SNAP = 0.45;
/**
 * The player coming at it this close, or standing this close (`TOUCH_GAP`),
 * makes it step aside: the pet never stands in the player's way.
 */
const YIELD_GAP = 0.7;
const TOUCH_GAP = 0.6;
/** The player counts as coming at it above this speed (m/s). */
const YIELD_SPEED = 0.15;
/** Between two step-asides (s). */
const YIELD_COOLDOWN = 0.5;
/** How far it steps aside (m), tried in turn, and the turns off straight away from the player (rad). */
const YIELD_REACH = [1.3, 0.9] as const;
const YIELD_TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8] as const;
/** A person who stood within this of where they stood when it last followed them hasn't moved: it doesn't follow them again (m). */
const STILL_GAP = 0.5;
/** Within this of a door's middle, past half its width, is the doorway: no stops there (m). */
const DOORWAY_GAP = 0.6;
/** How far it walks out of a doorway before it stops (m), in eight directions. */
const DOORWAY_STEP = [0.9, 1.3] as const;
const NOON = computeSkyProfile(12).sun.intensity;
const EMPTY_WALLS: readonly InteriorWall[] = [];

/** The house's hidden pet: its meshes' layer masks before they were hidden. */
const HIDDEN_LAYER = 31;

export function createPetRuntime(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  read: () => PetInputs,
  requestShadowUpdate: () => void,
  random: () => number = Math.random,
  /** Told when the figure shows (true) and the placed pet hides, and back. */
  onWalking: (walking: boolean) => void = () => {}
): PetRuntime {
  const first = read();
  const figure = buildPetFigure(THREE, first.pet.item.color);
  const group = figure.group;
  const rig: PetRig = figure.rig;
  group.userData.type = PET_WALKER_TAG;
  const contacts = createFigureContacts(THREE);
  contacts.attach(group);
  group.visible = false;
  scene.add(group);

  const floorIndex = first.pet.floorIndex;
  const position: WalkerPosition = { x: first.pet.item.position?.x ?? 0, z: first.pet.item.position?.z ?? 0 };
  const scratch: WalkerPosition = { x: 0, z: 0 };
  const resolved: WalkerPosition = { x: 0, z: 0 };
  const target: WalkerPosition = { x: 0, z: 0 };
  const path = new Float32Array(MAX_PATH_POINTS * 2);
  const needs: PetNeeds = freshPetNeeds(random);
  const body: NpcBody = createPetBody(position.x, position.z, 0, floorIndex);

  let nav: NpcNav | null = null;
  let signature: string | null = null;
  let spots: PetSpot[] = [];
  let spotItems: unknown = null;
  let floorY = 0;
  let shown = false;
  let parked = true;
  let placed = false;
  let mode: PetMode = 'pause';
  let timer = 0.5;
  let stuck = 0;
  let wag = 0;
  let phase = 0;
  let lift = 0;
  let pathLength = 0;
  let pathIndex = 0;
  let destination = -1;
  let plan: PetPlan = { kind: 'wander', spot: null, person: -1 };
  let followFor = 0;
  let reaim = 0;
  let asleep = false;
  let settleFrom = 0;
  let sunKey = '';
  /** A heading to turn to at a stop; NaN keeps the current one. */
  let targetHeading = Number.NaN;
  /** Its storey is drawn again but the player stands where it would show (#585): it waits. */
  let held = false;
  /** On the way out of the player's way. */
  let yielding = false;
  let yieldCooldown = 0;
  let playerX = Number.NaN;
  let playerZ = Number.NaN;
  /** Where the person it last followed stood when it gave up following. */
  let followedX = Number.NaN;
  let followedZ = Number.NaN;
  /** The storey's doorways, flat: x, z, reach. */
  let doorways: number[] = [];

  // The placed pet, hidden from the camera, the shadow map and the pointer.
  let hidden: ThreeNS.Object3D | null = null;
  const masks = new Map<ThreeNS.Object3D, number>();
  const hideStatic = (): boolean => {
    if (hidden && hidden.parent === scene) return false;
    restoreStatic();
    const id = read().pet.item.id;
    const found = scene.children.find((child) => child.userData.type === 'furniture' && child.userData.id === id) ?? null;
    if (!found) return false;
    hidden = found;
    found.traverse((node) => {
      masks.set(node, node.layers.mask);
      node.layers.set(HIDDEN_LAYER);
    });
    requestShadowUpdate();
    return true;
  };
  function restoreStatic(): void {
    if (!hidden) return;
    for (const [node, mask] of masks) node.layers.mask = mask;
    masks.clear();
    hidden = null;
    requestShadowUpdate();
  }

  const turnToward = (heading: number, delta: number): boolean => {
    const current = group.rotation.y;
    const diff = Math.atan2(Math.sin(heading - current), Math.cos(heading - current));
    if (Math.abs(diff) < 1e-3) return false;
    const most = TURN_RATE * delta;
    group.rotation.y = current + Math.max(-most, Math.min(most, diff));
    return true;
  };

  const between = (range: readonly [number, number]): number => range[0] + random() * (range[1] - range[0]);

  /** The people on the pet's storey: the walkers drawn and the player. Pooled: no allocation per step. */
  const peoplePool: PetPerson[] = [];
  const peopleScratch: PetPerson[] = [];
  const addPerson = (x: number, z: number): void => {
    let person = peoplePool[peopleScratch.length];
    if (!person) {
      person = { x: 0, z: 0 };
      peoplePool.push(person);
    }
    person.x = x;
    person.z = z;
    peopleScratch.push(person);
  };
  const people = (): PetPerson[] => {
    const { handOff } = read();
    peopleScratch.length = 0;
    for (const other of handOff.bodies) {
      if (other.floorIndex === floorIndex) addPerson(other.collider.cx, other.collider.cz);
    }
    const player = handOff.player;
    if (player.present && player.floorIndex === floorIndex) addPerson(player.x, player.z);
    return peopleScratch;
  };

  const inDoorway = (x: number, z: number): boolean => {
    for (let i = 0; i < doorways.length; i += 3) {
      if (Math.hypot(doorways[i]! - x, doorways[i + 1]! - z) < doorways[i + 2]!) return true;
    }
    return false;
  };

  /** The player on the pet's storey, or null. */
  const playerHere = (): NpcHandOff['player'] | null => {
    const player = read().handOff.player;
    return player.present && player.floorIndex === floorIndex ? player : null;
  };

  const groundY = (): number => (nav ? npcGroundY(nav, position.x, position.z) : 0);

  const place = (): void => {
    const y = floorY + groundY();
    group.position.set(position.x, y + lift, position.z);
    moveNpcBody(body, position.x, position.z, y + lift, floorIndex);
    // Up on a bed or a perch, or busy at a spot, it is in nobody's way: walkers pass (#1123).
    const { handOff } = read();
    if (handOff.pet === body) handOff.petSettled = mode === 'use' || lift > 0.05;
    if (nav) groundFigureContact(group, y, 1, streakReach(nav, position.x, position.z, figureSunOf(group)));
  };

  const routeTo = (cell: number): boolean => {
    pathIndex = 0;
    pathLength = 0;
    destination = -1;
    stuck = 0;
    if (!nav || cell < 0) return false;
    pathLength = findNpcPath(nav, position.x, position.z, cell, path);
    if (pathLength === 0) return false;
    destination = cell;
    return true;
  };

  /** Free floor the pet can reach near (x, z), -1 for none. */
  const reachableNear = (x: number, z: number): number => {
    if (!nav) return -1;
    const cell = nearestFreeCell(nav, x, z);
    const from = cellAt(nav, position.x, position.z);
    if (cell < 0 || nav.region[cell] !== nav.region[from]) return -1;
    if (!nav.outdoorOpen && cell >= nav.inner) return -1;
    return Math.hypot(cellX(nav, cell) - x, cellZ(nav, cell) - z) <= APPROACH_SNAP ? cell : -1;
  };

  const usable = (spot: PetSpot): boolean => {
    if (reachableNear(spot.approachX, spot.approachZ) < 0) return false;
    // Not where the player stands: it would only have to step aside again.
    const player = playerHere();
    if (player && Math.hypot(player.x - spot.approachX, player.z - spot.approachZ) < YIELD_GAP) return false;
    // A patch of sun is lain on: it has to be open floor.
    return spot.kind !== 'sun' || (nav !== null && isFreeAt(nav, spot.x, spot.z));
  };

  /** The sun of the hour as the scene has it (#1106's true sun when the house has a site). */
  const sunnyNow = (): PetSpot[] => {
    const inputs = read();
    if (!Number.isFinite(inputs.hour)) return [];
    const sky = computeSiteSkyProfile(((inputs.hour % 24) + 24) % 24, inputs.weather, inputs.sunSite);
    const [x, y, z] = sky.sun.position;
    const length = Math.hypot(x, y, z) || 1;
    const floor = inputs.building.floors[floorIndex];
    if (!floor) return [];
    return sunnySpots(floor.items, { width: inputs.building.width, height: inputs.building.height, cutout: inputs.building.cutout }, {
      x: x / length,
      y: y / length,
      z: z / length,
      strength: ((1 - sky.twilight) * sky.sun.intensity) / NOON,
    });
  };

  /** Free floor out of any doorway and clear of the player, tried around (x, z) at `reaches`; -1 for none. */
  const clearCellAround = (x: number, z: number, reaches: readonly number[], awayX: number, awayZ: number, turns: readonly number[]): number => {
    if (!nav) return -1;
    const player = playerHere();
    for (const reach of reaches) {
      for (const turn of turns) {
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const cell = reachableNear(x + (awayX * cos - awayZ * sin) * reach, z + (awayX * sin + awayZ * cos) * reach);
        if (cell < 0) continue;
        const cx = cellX(nav, cell);
        const cz = cellZ(nav, cell);
        if (inDoorway(cx, cz)) continue;
        if (player && Math.hypot(cx - player.x, cz - player.z) < YIELD_GAP + 0.2) continue;
        return cell;
      }
    }
    return -1;
  };

  const ALL_WAYS = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, Math.PI] as const;

  const startPause = (seconds: number): void => {
    pathLength = 0;
    pathIndex = 0;
    // Never a stop in a doorway: on out of it first.
    if (inDoorway(position.x, position.z)) {
      const heading = group.rotation.y;
      const cell = clearCellAround(position.x, position.z, DOORWAY_STEP, Math.sin(heading), Math.cos(heading), ALL_WAYS);
      if (cell >= 0 && routeTo(cell)) {
        if (plan.kind !== 'follow') plan = { kind: 'wander', spot: null, person: -1 };
        mode = 'walk';
        return;
      }
    }
    mode = 'pause';
    timer = seconds;
    wag = WAG_SECONDS;
  };

  /** Out of the player's way: a few steps away from them, to the side if need be; false when there is nowhere to go. */
  const stepAside = (player: NpcHandOff['player']): boolean => {
    const ox = position.x - player.x;
    const oz = position.z - player.z;
    const gap = Math.max(1e-3, Math.hypot(ox, oz));
    const cell = clearCellAround(position.x, position.z, YIELD_REACH, ox / gap, oz / gap, YIELD_TURNS);
    if (cell < 0 || !routeTo(cell)) return false;
    if (mode === 'use' && plan.spot) refillPetNeed(needs, plan.kind);
    plan = { kind: 'wander', spot: null, person: -1 };
    mode = 'walk';
    asleep = false;
    lift = 0;
    yielding = true;
    poseStand(rig);
    return true;
  };

  /** Whether it should get out of the player's way now: they stand on it or come at it, and it isn't up on something. */
  const playerComing = (delta: number): NpcHandOff['player'] | null => {
    const player = playerHere();
    const lastX = playerX;
    const lastZ = playerZ;
    playerX = player ? player.x : Number.NaN;
    playerZ = player ? player.z : Number.NaN;
    if (!player || yielding || lift > 0.05) return null;
    const ox = position.x - player.x;
    const oz = position.z - player.z;
    const gap = Math.hypot(ox, oz);
    if (gap >= YIELD_GAP) return null;
    if (gap < TOUCH_GAP) return player;
    const mx = player.x - lastX;
    const mz = player.z - lastZ;
    // NaN (no last position) fails both tests.
    return Math.hypot(mx, mz) > YIELD_SPEED * delta && mx * ox + mz * oz > 0 ? player : null;
  };

  /** Think again: what to do next, and set off. */
  const replan = (): void => {
    if (!nav) return;
    const inputs = read();
    const from = cellAt(nav, position.x, position.z);
    // Out in a closed garden: home first.
    if (from >= nav.inner && !nav.outdoorOpen) {
      plan = { kind: 'wander', spot: null, person: -1 };
      if (routeTo(nearestIndoorCell(nav, position.x, position.z))) {
        mode = 'walk';
        return;
      }
    }
    const all = [...spots, ...sunnyNow()];
    const around = people();
    plan = choosePetPlan(needs, all, around, position.x, position.z, inputs.hour, random, usable);
    // Not after the same person again while they haven't moved: once was enough.
    const person = plan.kind === 'follow' ? around[plan.person] : undefined;
    if (person && Math.hypot(person.x - followedX, person.z - followedZ) < STILL_GAP) plan = { kind: 'wander', spot: null, person: -1 };
    if (plan.spot) {
      if (routeTo(reachableNear(plan.spot.approachX, plan.spot.approachZ))) {
        mode = 'walk';
        return;
      }
      plan = { kind: 'wander', spot: null, person: -1 };
    }
    if (plan.kind === 'follow') {
      followFor = between(FOLLOW_SECONDS);
      reaim = 0;
      if (aimAtPerson()) return;
      plan = { kind: 'wander', spot: null, person: -1 };
    }
    const cell = from >= 0 && nav.walkable[from] === 1 ? from : nearestFreeCell(nav, position.x, position.z);
    if (routeTo(cell >= 0 ? pickDestination(nav, cell, random) : -1)) {
      mode = 'walk';
      return;
    }
    startPause(between(PAUSE_SECONDS));
  };

  /** Head for a spot just short of the nearest person; false when nobody is about or out of reach. */
  const aimAtPerson = (): boolean => {
    if (!nav) return false;
    const around = people();
    const index = nearestPerson(around, position.x, position.z);
    const person = around[index];
    if (!person) return false;
    const gap = Math.hypot(person.x - position.x, person.z - position.z);
    if (gap <= FOLLOW_GAP + FOLLOW_SLACK) {
      // Close enough: sit and watch them a moment.
      startPause(between(PAUSE_SECONDS) * 0.6);
      targetHeading = headingTo(position.x, position.z, person.x, person.z);
      return true;
    }
    const k = FOLLOW_GAP / gap;
    const cell = reachableNear(person.x + (position.x - person.x) * k, person.z + (position.z - person.z) * k);
    if (cell < 0 || !routeTo(cell)) return false;
    mode = 'walk';
    return true;
  };

  const settleInto = (spot: PetSpot): void => {
    mode = 'settle';
    target.x = spot.x;
    target.z = spot.z;
    settleFrom = Math.max(SPOT_REACHED, Math.hypot(spot.x - position.x, spot.z - position.z));
    stuck = 0;
  };

  const startUse = (spot: PetSpot): void => {
    mode = 'use';
    const kind = plan.kind === 'eat' || plan.kind === 'perch' ? plan.kind : 'nap';
    asleep = kind === 'nap' && isSleepHour(read().hour);
    timer = between(asleep ? PET_SLEEP_SECONDS : PET_USE_SECONDS[kind]);
    targetHeading = spot.heading;
    if (kind === 'eat') poseEat(rig, 0);
    else poseNap(rig);
  };

  const leaveSpot = (): void => {
    const spot = plan.spot;
    refillPetNeed(needs, plan.kind);
    asleep = false;
    if (!spot) {
      startPause(0.3);
      return;
    }
    mode = 'leave';
    target.x = spot.approachX;
    target.z = spot.approachZ;
    settleFrom = Math.max(SPOT_REACHED, Math.hypot(target.x - position.x, target.z - position.z));
    poseStand(rig);
  };

  /** Someone (a walker or the player) close ahead of a move toward (dx, dz). */
  const blockedAhead = (dx: number, dz: number): boolean => {
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) return false;
    for (const person of people()) {
      const ox = person.x - position.x;
      const oz = person.z - position.z;
      const gap = Math.hypot(ox, oz);
      if (gap > 1e-6 && gap <= BLOCKING_GAP && (ox * dx + oz * dz) / (gap * length) > VIEW_COS) return true;
    }
    return false;
  };

  /** Whether moving to (x, z) takes it into someone, closer than it already is. */
  const bumps = (x: number, z: number): boolean => {
    for (const person of people()) {
      const after = Math.hypot(person.x - x, person.z - z);
      if (after < PERSON_GAP && after < Math.hypot(person.x - position.x, person.z - position.z)) return true;
    }
    return false;
  };

  /** A straight move toward `target` (into or out of a spot); true when there. */
  const straightTo = (delta: number, toLift: number): boolean => {
    const dx = target.x - position.x;
    const dz = target.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < SPOT_REACHED) {
      lift = toLift;
      return true;
    }
    const stride = Math.min(distance, SPEED * 0.7 * delta);
    const nx = position.x + (dx / distance) * stride;
    const nz = position.z + (dz / distance) * stride;
    if (bumps(nx, nz)) return false;
    position.x = nx;
    position.z = nz;
    turnToward(Math.atan2(dx, dz), delta);
    phase += delta * SPEED * 14;
    poseTrot(rig, phase);
    return false;
  };

  const walkStep = (delta: number): boolean => {
    if (!nav) return false;
    while (pathIndex < pathLength) {
      const wx = path[pathIndex * 2]!;
      const wz = path[pathIndex * 2 + 1]!;
      if (Math.hypot(wx - position.x, wz - position.z) >= WAYPOINT_REACHED) break;
      pathIndex += 1;
    }
    if (pathIndex >= pathLength) {
      // A long route stopped short: on from here.
      if (destination >= 0 && Math.hypot(cellX(nav, destination) - position.x, cellZ(nav, destination) - position.z) >= WAYPOINT_REACHED && routeTo(destination)) return true;
      yielding = false;
      if (plan.spot && plan.kind !== 'follow') settleInto(plan.spot);
      else if (plan.kind === 'follow' && followFor > 0) {
        if (!aimAtPerson()) startPause(between(PAUSE_SECONDS));
      } else startPause(between(PAUSE_SECONDS));
      poseStand(rig);
      return true;
    }
    const wx = path[pathIndex * 2]!;
    const wz = path[pathIndex * 2 + 1]!;
    const dx = wx - position.x;
    const dz = wz - position.z;
    if (blockedAhead(dx, dz)) {
      mode = 'blocked';
      timer = between(BLOCKED_SECONDS);
      poseStand(rig);
      return true;
    }
    const distance = Math.hypot(dx, dz);
    const stride = Math.min(SPEED * delta, distance);
    scratch.x = position.x + (dx / distance) * stride;
    scratch.z = position.z + (dz / distance) * stride;
    resolveWalkerStep(nav.colliders, position, scratch, PET_BODY_RADIUS, resolved, nav.collisionOptions);
    let nx = Math.max(nav.minX, Math.min(nav.maxX, resolved.x));
    let nz = Math.max(nav.minZ, Math.min(nav.maxZ, resolved.z));
    if (bumps(nx, nz)) {
      nx = position.x;
      nz = position.z;
    }
    const moved = Math.hypot(nx - position.x, nz - position.z);
    position.x = nx;
    position.z = nz;
    stuck = moved < stride * 0.25 ? stuck + delta : 0;
    if (stuck > STUCK_SECONDS) replan();
    turnToward(Math.atan2(dx, dz), delta);
    phase += delta * SPEED * 14;
    poseTrot(rig, phase);
    return true;
  };

  /** Company had: and where the person stood, so it doesn't go straight back to them. */
  const endFollow = (): void => {
    refillPetNeed(needs, 'follow');
    const around = people();
    const person = around[nearestPerson(around, position.x, position.z)];
    followedX = person ? person.x : Number.NaN;
    followedZ = person ? person.z : Number.NaN;
  };

  const step = (delta: number): boolean => {
    if (parked || !nav) return false;
    const inputs = read();
    const open = gardenOpen(inputs.weather, inputs.hour);
    if (nav.outdoor && nav.outdoorOpen !== open) nav.outdoorOpen = open;
    decayPetNeeds(needs, delta);
    let changed = false;
    if (plan.kind === 'follow') {
      followFor -= delta;
      reaim -= delta;
    }
    // Out of the player's way first: the pet never blocks them (#1123).
    if (yieldCooldown > 0) yieldCooldown -= delta;
    const coming = playerComing(delta);
    if (coming && yieldCooldown <= 0) {
      yieldCooldown = YIELD_COOLDOWN;
      if (stepAside(coming)) changed = true;
    }
    switch (mode) {
      case 'walk': {
        // Following: aim again now and then, the person moves on.
        if (plan.kind === 'follow' && followFor > 0 && reaim <= 0) {
          reaim = FOLLOW_REAIM;
          aimAtPerson();
        } else if (plan.kind === 'follow' && followFor <= 0) {
          endFollow();
          replan();
        }
        changed = mode === 'walk' ? walkStep(delta) : true;
        break;
      }
      case 'pause':
      case 'blocked': {
        timer -= delta;
        if (!Number.isNaN(targetHeading) && turnToward(targetHeading, delta)) changed = true;
        if (wag > 0) {
          wag -= delta;
          poseStand(rig, wag > 0 ? Math.sin(wag * 14) * 0.5 : 0);
          changed = true;
        }
        if (timer > 0) break;
        targetHeading = Number.NaN;
        if (plan.kind === 'follow' && followFor > 0 && aimAtPerson()) {
          changed = true;
          break;
        }
        if (plan.kind === 'follow') endFollow();
        replan();
        changed = true;
        break;
      }
      case 'settle': {
        const spot = plan.spot;
        if (!spot) {
          startPause(0.3);
          break;
        }
        const left = Math.hypot(target.x - position.x, target.z - position.z);
        // A hop up onto the bed or the perch as it closes in.
        lift = spot.lift * Math.max(0, Math.min(1, 1 - left / settleFrom));
        if (straightTo(delta, spot.lift)) startUse(spot);
        changed = true;
        break;
      }
      case 'use': {
        timer -= delta;
        if (!Number.isNaN(targetHeading) && turnToward(targetHeading, delta)) changed = true;
        if (plan.kind === 'eat') {
          phase += delta * 9;
          poseEat(rig, phase);
          changed = true;
        }
        // Up at morning, or when the player comes close.
        const player = inputs.handOff.player;
        const near = player.present && player.floorIndex === floorIndex && Math.hypot(player.x - position.x, player.z - position.z) < WAKE_GAP;
        if (asleep && (!isSleepHour(inputs.hour) || near)) timer = 0;
        if (timer > 0) break;
        leaveSpot();
        changed = true;
        break;
      }
      case 'leave': {
        const left = Math.hypot(target.x - position.x, target.z - position.z);
        lift = (plan.spot?.lift ?? 0) * Math.max(0, Math.min(1, left / settleFrom));
        if (straightTo(delta, 0)) {
          plan = { kind: 'wander', spot: null, person: -1 };
          startPause(between(PAUSE_SECONDS) * 0.5);
          poseStand(rig);
        }
        changed = true;
        break;
      }
      default: {
        const unreachable: never = mode;
        throw new Error(`Unknown pet mode ${String(unreachable)}`);
      }
    }
    // Out on the lot with its storey not drawn: back indoors it parks.
    if (!shown && !onTheLot(nav, position.x, position.z)) {
      park(true);
      return true;
    }
    if (changed) place();
    return changed;
  };

  /**
   * Parked, the figure hides and the placed pet shows where it was placed
   * (and its contact patch comes back); out again, the other way round.
   */
  function park(on: boolean): void {
    parked = on;
    held = false;
    group.visible = !on;
    const { handOff } = read();
    handOff.pet = on ? null : body;
    handOff.petSettled = false;
    if (on) restoreStatic();
    else hideStatic();
    onWalking(!on);
  }

  /** The player stands where the figure would show (#585). */
  const onThePlayer = (): boolean => {
    const player = playerHere();
    return player !== null && Math.hypot(player.x - position.x, player.z - position.z) < TOUCH_GAP;
  };

  /** Show the figure, unless the player stands on its spot: then it waits for them to move off. */
  const unpark = (): void => {
    if (onThePlayer()) {
      held = true;
      return;
    }
    park(false);
  };

  /** The sun streak follows the hour, the weather and the site; true when it turned. */
  const followSun = (): boolean => {
    const { hour, weather, sunSite } = read();
    const key = `${hour}|${weather}|${sunSite ? `${sunSite.latitude}:${sunSite.day}:${sunSite.bearing}` : ''}`;
    if (key === sunKey) return false;
    sunKey = key;
    return contacts.setSun(walkerSun(hour, weather, sunSite));
  };

  const sync = (): boolean => {
    const inputs = read();
    const { building } = inputs;
    const floor = building.floors[floorIndex];
    let changed = !parked && hideStatic();
    if (!floor) {
      if (!parked) {
        park(true);
        changed = true;
      }
      return changed;
    }
    const footprint = { width: building.width, height: building.height, cutout: building.cutout };
    const items = petNavItems(floor.items, floorIndex, footprint);
    const keepOut = floorKeepOut(building, floorIndex);
    const interiorWalls = floor.interiorWalls ?? EMPTY_WALLS;
    // Out through the flap (#1123): the ground storey's garden with each flap as a door.
    const flap = floorIndex === 0 && hasPetFlapOut(floor.items, footprint);
    const key = `${building.width}:${building.height}|${npcNavSignature({ items, interiorWalls, keepOut })}|${flap ? gardenSignature(building) : ''}`;
    if (key !== signature) {
      signature = key;
      // The doorways, its flaps' included: it never stops in one.
      doorways = [];
      for (const item of items) {
        if (item.type === 'door' && item.position) doorways.push(item.position.x, item.position.z, Math.max(DOORWAY_GAP, item.width / 2 + 0.15));
      }
      const floors = building.floors.map((entry, index) => (index === floorIndex ? { ...entry, items } : entry));
      const outdoor = flap ? gardenNavInput({ ...building, floors }, floorIndex) : null;
      nav = buildNpcNav({ items, interiorWalls, keepOut, roomWidth: building.width, roomDepth: building.height, outdoor });
      if (nav) nav.outdoorOpen = gardenOpen(inputs.weather, inputs.hour);
      // Wherever it stood, back on free floor; and think again.
      if (nav && nav.freeCount > 0) {
        if (cutOffOutside(nav, position.x, position.z)) {
          const home = nearestIndoorCell(nav, position.x, position.z);
          if (home >= 0) {
            position.x = cellX(nav, home);
            position.z = cellZ(nav, home);
          }
        }
        if (!isFreeAt(nav, position.x, position.z) && mode !== 'use' && mode !== 'settle' && mode !== 'leave') {
          const cell = nearestFreeCell(nav, position.x, position.z);
          if (cell >= 0) {
            position.x = cellX(nav, cell);
            position.z = cellZ(nav, cell);
          }
        }
        if (placed) {
          lift = 0;
          poseStand(rig);
          replan();
        }
      }
      changed = true;
    }
    if (floor.items !== spotItems) {
      spotItems = floor.items;
      spots = findPetSpots(floor.items);
    }
    const y = floorElevation(building.floors, floorIndex);
    if (y !== floorY) {
      floorY = y;
      changed = true;
    }
    if (!nav || nav.freeCount === 0) {
      if (!parked) {
        park(true);
        changed = true;
      }
      return changed;
    }
    if (!placed) {
      // First time out: from where it was placed, facing the way it faced.
      placed = true;
      if (!isFreeAt(nav, position.x, position.z)) {
        const cell = nearestFreeCell(nav, position.x, position.z);
        if (cell >= 0) {
          position.x = cellX(nav, cell);
          position.z = cellZ(nav, cell);
        }
      }
      // The placed pet's nose is at its -z; the figure's at +z.
      group.rotation.y = (inputs.pet.item.rotation ?? 0) + Math.PI;
      poseStand(rig);
      startPause(1 + random());
      changed = true;
    }
    const wasShown = shown;
    shown = floorIndex >= inputs.shownFrom && floorIndex <= inputs.shownTo;
    // Out on the lot of the ground storey the pet stays in sight, whichever storey is drawn.
    const out = !shown && floorIndex === 0 && nav.outdoor !== null && onTheLot(nav, position.x, position.z) && (!parked || !wasShown);
    const wantParked = !(shown || out);
    if (wantParked) {
      held = false;
      if (!parked) {
        park(true);
        changed = true;
      }
    } else if (parked) {
      unpark();
      if (!parked) changed = true;
    }
    if (followSun()) changed = true;
    if (changed) place();
    return changed;
  };

  return {
    sync,
    step(delta) {
      // Its placed self may have been rebuilt under it.
      let changed = !parked && (hidden === null || hidden.parent !== scene) && hideStatic();
      // Held back while the player stood on its spot: out once they move off (#585).
      if (parked && held && !onThePlayer()) {
        park(false);
        place();
        changed = true;
      }
      if (!parked && followSun()) {
        place();
        changed = true;
      }
      return step(delta) || changed;
    },
    dispose() {
      const { handOff } = read();
      if (handOff.pet === body) {
        handOff.pet = null;
        handOff.petSettled = false;
      }
      restoreStatic();
      onWalking(false);
      detachFigureContact(group);
      scene.remove(group);
      disposeObject(group);
      contacts.dispose();
    },
  };
}
