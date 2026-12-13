import { DEFAULT_FLOOR_PLAN_OPACITY } from '../lib/constants';
import { shownBalconies, standingCovers } from '../lib/extensions';
import { facadeColorOf, withPorchFacade } from '../lib/facade';
import { floorKeepOut } from '../lib/floor-keep-out';
import { drawnFloorPlanImage, storeyIsTraced } from '../lib/floor-plan-fit';
import { laidGrounds, stackStandY } from '../lib/grounds';
import { itemModelRef, modelRefsOf } from '../lib/model-ref';
import { droppedShutters, hangsOnWallFace, openingOutsideSide, openingWallContext } from '../lib/opening-walls';
import { personSeatPose } from '../lib/person-seat';
import { partyWallsHoldRidge } from '../lib/roof-shape';
import { lowestGround } from '../lib/site';
import { restElevation } from '../lib/stacking';
import { stairwellRailSegments } from '../lib/stairwell-rail';
import { storeyPlan } from '../lib/storey-plans';
import { buildingHeight, floorElevation, interiorWallHeight, itemForStorey, storeyHeight, underRoof } from '../lib/storeys';
import { ENTRANCE_WALL_ID, entranceGeometry, entranceWallCut } from '../lib/street';
import { zoneFloorPatches } from '../lib/zones';
import { disposeObject } from './builder-utils';
import { buildEntrance } from './entrance';
import { buildBalcony, buildCovers } from './extensions';
import { createFurnitureModel } from './furniture-builders';
import { stripDetailMaps } from './furniture-materials';
import { buildGroundPatches } from './ground-patches';
import { fitModelNow, loadImportedModel } from './imported-models';
import { renderInteriorWalls } from './interior-walls';
import { OUTSIDE_FACE_ATTRIBUTE } from './outdoor-lamps';
import { getPeopleModel, loadMorePeople } from './people-model';
import { openingOnHiddenWall, revealSetbacks } from './reveals';
import { buildRoof, gableWallsOf } from './roof';
import { ROOM_OBJECT_TAGS, buildRoom, loadFloorPlanImage } from './room-builder';
import { buildStairwellRail } from './stairwell-rail';
import { stripRelief } from './surface-maps';
import { withoutLowShellDetail } from './texture-settings';
import { classifyOpeningOwners, computeFloorOpenings, computeWallOpenings } from './wall-openings';
import type { RoomLayout } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * Load what `buildExportBuilding` reads asynchronously, so the build that
 * follows is complete: the traced floor plan, which buildRoom would
 * otherwise paint in after the export has been written and disposed.
 */
export async function prepareExportBuilding(THREE: ThreeModule, layout: RoomLayout): Promise<void> {
  // An underlay (#920) never reaches the 3D floor, so the file never carries
  // it. Every traced storey's (#936).
  const images = new Set(layout.floors.flatMap((_, index) => drawnFloorPlanImage(layout, index) ?? []));
  await Promise.all([...images].map((image) => loadFloorPlanImage(THREE, image)));
  // Imported models (#1179): the file carries each one that can be had here; a missing one stays its box.
  await Promise.all(modelRefsOf(layout).map((ref) => loadImportedModel(THREE, ref)));
  // People in their own bodies, not the stand-ins, when the first file is in.
  if (getPeopleModel()) await loadMorePeople(THREE);
}

/**
 * The whole building as a standalone graph for the GLB export (#373): every
 * storey's shell, interior walls and furniture, and the roof with its
 * dormers, built from the layout rather than cloned from the live scene. The
 * live scene only holds what the view shows (the active storey, the walls
 * the cutaway left up, the roof in "Up" mode, ghosted storeys in "All
 * floors"); this is the building whatever the view.
 *
 * Built with the same builders and inputs as the scene effects, but solid
 * (no ghosting), uncut, untinted (no collision red) and never added to the
 * live scene. Editor aids — the snap grid — are left out; so are the
 * site and scenery (ground, terrain, neighbours), lights and overlays, all
 * but the garden surfaces drawn on the lot (#924).
 *
 * Nodes are named: the root after the house, one group per storey after the
 * floor, furniture after the item, and the shell parts by their builders.
 * The caller owns the result and frees it with `disposeObject`.
 */
export function buildExportBuilding(THREE: ThreeModule, layout: RoomLayout): ThreeNS.Group {
  // The file is the house, whatever quality tier the view is on (#758).
  return withoutLowShellDetail(() => buildBuilding(THREE, layout));
}

function buildBuilding(THREE: ThreeModule, layout: RoomLayout): ThreeNS.Group {
  const root = new THREE.Group();
  root.name = layout.name.trim() || 'House';
  const width = layout.width;
  const depth = layout.height;
  const { cutout } = layout;

  const entrance = layout.entrance
    ? entranceGeometry(layout.entrance, {
        width,
        depth,
        cutout,
        floors: layout.floors,
        ...(layout.terrain ? { terrain: layout.terrain } : {}),
      })
    : null;

  layout.floors.forEach((floor, index) => {
    // The builders add to a Scene; build into a scratch one and move the
    // parts into the storey's group (their transforms are world-space and
    // the group sits at the origin).
    const scratch = new THREE.Scene();
    const floorY = floorElevation(layout.floors, index);
    const storeyH = storeyHeight(floor);

    // Shell, as the shell effect builds it.
    const wallOpenings = computeWallOpenings(floor.items, width, depth, storeyH, floor.interiorWalls ?? [], cutout);
    const entranceCut = entrance ? entranceWallCut(entrance, layout.floors, index) : null;
    if (entranceCut) {
      wallOpenings.set('north', [...(wallOpenings.get('north') ?? []), { id: 'entrance', ...entranceCut }]);
    }
    buildRoom(THREE, {
      scene: scratch,
      width,
      depth,
      cutout,
      floorColor: floor.floorColor,
      ...(floor.floorPattern ? { floorPattern: floor.floorPattern } : {}),
      ...(floor.wallPattern ? { wallPattern: floor.wallPattern } : {}),
      ...(floor.wallColors ? { wallColors: floor.wallColors } : {}),
      ...(floor.facade ? { facade: floor.facade } : {}),
      wallOpenings,
      ...(floor.hiddenWalls ? { hiddenWalls: floor.hiddenWalls } : {}),
      floorOpenings: computeFloorOpenings(index > 0 ? layout.floors[index - 1] : undefined),
      zonePatches: zoneFloorPatches(floor, floorKeepOut(layout, index)),
      floorPlanImage: drawnFloorPlanImage(layout, index),
      floorPlanOpacity: storeyPlan(layout, index).floorPlanOpacity ?? DEFAULT_FLOOR_PLAN_OPACITY,
      floorPlanFitMode: storeyPlan(layout, index).floorPlanFitMode ?? 'stretch',
      floorPlanTransform: storeyPlan(layout, index).floorPlanTransform,
      // The relief is a view effect; the file gets the flat plan.
      floorPlan3DEffect: false,
      yOffset: floorY,
      wallHeight: storeyH,
      groundY: lowestGround(layout.terrain),
    });
    const tracedGround = storeyIsTraced(layout, index);
    if (entrance && index === entrance.floorIndex && !tracedGround) {
      const northHidden = floor.hiddenWalls?.includes('north') ?? false;
      for (const group of buildEntrance(THREE, {
        geometry: entrance,
        // The porch is outdoors: it wears the facade where it faces it (#918).
        wallColor: floor.wallColors?.north ?? '#e8dcc4',
        facadeColor: facadeColorOf(floor, 'north'),
        wallTag: ROOM_OBJECT_TAGS.Wall,
        floorTag: ROOM_OBJECT_TAGS.Floor,
      })) {
        if (northHidden && group.userData.wallId === 'north') disposeObject(group);
        else scratch.add(group);
      }
    }

    // Interior walls, as the interior-wall effect builds them.
    // The porch back wall wears the facade on its street side (#918).
    const walls =
      entrance && index === entrance.floorIndex
        ? withPorchFacade(floor.interiorWalls ?? [], facadeColorOf(floor, 'north'), { x: (entrance.x0 + entrance.x1) / 2, z: entrance.frontZ })
        : floor.interiorWalls ?? [];
    if (walls.length > 0) {
      const wallHeight = interiorWallHeight(floor);
      const wallHeights =
        entrance && index === entrance.floorIndex
          ? new Map([[ENTRANCE_WALL_ID, Math.min(storeyH - 0.01, Math.max(wallHeight, entrance.topY - floorY))]])
          : undefined;
      renderInteriorWalls(THREE, scratch, walls, floorY, undefined, {
        openingCandidates: floor.items,
        roomWidth: width,
        roomDepth: depth,
        cutout,
        wallHeight,
        ...(wallHeights ? { wallHeights } : {}),
        storeyHeight: storeyH,
      });
    }

    // Balconies (#1117), as the shell effect builds them.
    for (const shown of shownBalconies(layout, index)) scratch.add(buildBalcony(THREE, shown));

    // The stairwell rail, as its effect builds it (#923).
    const rail = buildStairwellRail(THREE, stairwellRailSegments(layout, index), floorY);
    if (rail) scratch.add(rail);

    // Furniture, placed as the furniture effect places it: doors and windows
    // in an outer wall set back into its reveal, curtains in front of it (#758).
    const owners = classifyOpeningOwners(floor.items, width, depth, floor.interiorWalls ?? [], cutout);
    const revealContext = { width, depth, cutout, hiddenWalls: floor.hiddenWalls, noWalls: tracedGround };
    const setbacks = revealSetbacks(floor.items, owners, revealContext, storeyH);
    const wallContext = openingWallContext(layout, index);
    for (const item of floor.items) {
      const position = item.position;
      if (!position) continue;
      // A door or window in a wall the storey hides goes with it, as in the scene (#965).
      if (openingOnHiddenWall(owners.get(item.id), revealContext)) continue;
      const setback = setbacks.get(item.id) ?? 0;
      // A barn door's leaf and a window's shutters by the wall they are in (#1034).
      const outsideSide = hangsOnWallFace(item) ? openingOutsideSide(item, wallContext) : undefined;
      // A placed person on a seat sits on it, as in the scene (#1216).
      const seat = item.type === 'person' ? personSeatPose(item, floor.items) : null;
      const group = createFurnitureModel(THREE, itemForStorey(item, floor, underRoof(layout, index)), false, storeyH, setback, outsideSide, droppedShutters(item, wallContext), undefined, seat);
      fitModelNow(THREE, group, itemModelRef(item));
      stripDetailMaps(group);
      group.name = item.name;
      group.userData.type = ROOM_OBJECT_TAGS.Furniture;
      group.userData.id = item.id;
      group.userData.floorIndex = index;
      // A garden item on the ground or the deck under it, as the scene stands it (#665, #924).
      // On the surface it stands on (#1115), as the scene lifts it.
      group.position.set(position.x, (stackStandY(item, floor.items, index, layout) ?? floorY) + restElevation(item, floor.items), position.z);
      group.rotation.y = item.rotation ?? 0;
      group.scale.x = item.mirrored ? -1 : 1;
      scratch.add(group);
    }

    const storey = new THREE.Group();
    storey.name = floor.name.trim() || `Floor ${index + 1}`;
    storey.userData.type = 'storey';
    storey.userData.floorIndex = index;
    for (const child of [...scratch.children]) {
      // The snap grid is an editor aid, not part of the house.
      if ((child as ThreeNS.GridHelper).type === 'GridHelper') {
        scratch.remove(child);
        disposeObject(child);
        continue;
      }
      storey.add(child);
    }
    root.add(storey);
  });

  if (layout.roof && layout.roof.style !== 'none') {
    const scratch = new THREE.Scene();
    buildRoof(THREE, {
      scene: scratch, width, depth, cutout, baseY: buildingHeight(layout.floors), spec: layout.roof,
      terrace: partyWallsHoldRidge(layout.neighbours),
      gableWalls: gableWallsOf(layout.roof.style, layout.floors),
    });
    const roof = new THREE.Group();
    roof.name = 'Roof';
    for (const child of [...scratch.children]) roof.add(child);
    if (roof.children.length > 0) root.add(roof);
  }

  // Garden surfaces (#924): the one part of the lot that is drawn as part of
  // the house, in plain colours (the view's tiles follow world position).
  const grounds = laidGrounds(layout);
  if (grounds.length > 0) root.add(buildGroundPatches(THREE, grounds, { terrain: layout.terrain, halfDepth: depth / 2, textured: false }));
  // A pergola or a carport over a surface (#1117), as the lot builds it.
  const covers = buildCovers(THREE, standingCovers(layout));
  if (covers) root.add(covers);

  // The patterns' relief maps stay in the view: in the file they would be two
  // more images per pattern for a lighting detail (#757).
  root.traverse((node) => {
    const material = (node as ThreeNS.Mesh).material as ThreeNS.Material | ThreeNS.Material[] | undefined;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      stripRelief(m);
      writeMapsAsPng(m);
    }
    // Which face of a wall is outdoors is a lighting detail of the view (#814).
    (node as ThreeNS.Mesh).geometry.deleteAttribute(OUTSIDE_FACE_ATTRIBUTE);
  });

  return root;
}

/**
 * The people's textures come from WebP (assets/people-rb.glb), and
 * GLTFExporter writes a texture in the format it was loaded from, adding
 * `EXT_texture_webp` to the file's required extensions: a viewer without
 * it would refuse the house. The file gets PNG copies instead. The
 * material is the person's own (`clonePerson`), so the view keeps its maps;
 * the copies share the image and go with the export's disposal.
 */
function writeMapsAsPng(material: ThreeNS.Material): void {
  const slots = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(slots)) {
    const texture = slots[key] as ThreeNS.Texture | null | undefined;
    if (!texture || (texture as { isTexture?: boolean }).isTexture !== true || texture.userData.mimeType !== 'image/webp') continue;
    const copy = texture.clone();
    copy.userData.mimeType = 'image/png';
    slots[key] = copy;
  }
}
