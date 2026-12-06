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
 * drawn, except out on the lot of the ground storey, and it never edits the
 * house: dispose shows the placed pet again where it was.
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
const NOON = computeSkyProfile(12).sun.intensity;
const EMPTY_WALLS: readonly InteriorWall[] = [];

/** The house's hidden pet: its meshes' layer masks before they were hidden. */
const HIDDEN_LAYER = 31;

export function createPetRuntime(
  THREE: ThreeModule,
  scene: ThreeNS.Scene,
  read: () => PetInputs,
  requestShadowUpdate: () => void,
  random: () => number = Math.random
): PetRuntime {
  const first = read();
  const figure = buildPetFigure(THREE, first.pet.item.color);
  const group = figure.group;
  const rig: PetRig = figure.rig;
  group.userData.type = 'pet-walker';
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

  /** The people on the pet's storey: the walkers drawn and the player. */
  const peopleScratch: PetPerson[] = [];
  const people = (): PetPerson[] => {
    const { handOff } = read();
    peopleScratch.length = 0;
    for (const other of handOff.bodies) {
      if (other.floorIndex === floorIndex) peopleScratch.push({ x: other.collider.cx, z: other.collider.cz });
    }
    const player = handOff.player;
    if (player.present && player.floorIndex === floorIndex) peopleScratch.push({ x: player.x, z: player.z });
    return peopleScratch;
  };

  const groundY = (): number => (nav ? npcGroundY(nav, position.x, position.z) : 0);

  const place = (): void => {
    const y = floorY + groundY();
    group.position.set(position.x, y + lift, position.z);
    moveNpcBody(body, position.x, position.z, y + lift, floorIndex);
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

  const startPause = (seconds: number): void => {
    mode = 'pause';
    timer = seconds;
    wag = WAG_SECONDS;
    pathLength = 0;
    pathIndex = 0;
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
    plan = choosePetPlan(needs, all, people(), position.x, position.z, inputs.hour, random, usable);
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
    switch (mode) {
      case 'walk': {
        // Following: aim again now and then, the person moves on.
        if (plan.kind === 'follow' && followFor > 0 && reaim <= 0) {
          reaim = FOLLOW_REAIM;
          aimAtPerson();
        } else if (plan.kind === 'follow' && followFor <= 0) {
          refillPetNeed(needs, 'follow');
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
        if (plan.kind === 'follow') refillPetNeed(needs, 'follow');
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

  function park(on: boolean): void {
    parked = on;
    group.visible = !on;
    const { handOff } = read();
    handOff.pet = on ? null : body;
  }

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
    let changed = hideStatic();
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
    if (wantParked !== parked) {
      park(wantParked);
      changed = true;
    }
    if (followSun()) changed = true;
    if (changed) place();
    return changed;
  };

  return {
    sync,
    step(delta) {
      // Its placed self may have been rebuilt under it.
      let changed = hidden !== null && hidden.parent !== scene && hideStatic();
      if (!parked && followSun()) {
        place();
        changed = true;
      }
      return step(delta) || changed;
    },
    dispose() {
      const { handOff } = read();
      if (handOff.pet === body) handOff.pet = null;
      restoreStatic();
      detachFigureContact(group);
      scene.remove(group);
      disposeObject(group);
      contacts.dispose();
    },
  };
}
