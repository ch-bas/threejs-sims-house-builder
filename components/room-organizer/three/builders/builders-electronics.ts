import { type CctvModel, getCctvModel } from '../../lib/cctv-models';
import { CAMERA_BRACKET_ARM } from '../../lib/constants';
import { type BuilderContext, EDGE, material, mergeParts, mesh, softBox } from '../builder-utils';
import { cameraMountHeight } from '../camera-vision';
import { markTvScreen } from '../tv-screens';
import { markPhotoSurface } from '../user-image-textures';
import { rodGeometry } from './builders-decor-ii';
import type * as ThreeNS from 'three';

export function buildTV({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();

  const base = mesh(
    THREE,
    new THREE.BoxGeometry(item.width, item.height * 0.6, item.depth),
    material(THREE, baseColor, hasCollision, opacity, { roughness: 0.6, metalness: 0 })
  );
  base.position.y = item.height * 0.3;
  group.add(base);

  const screen = mesh(
    THREE,
    new THREE.BoxGeometry(item.width * 0.7, item.height * 0.8, item.depth * 0.1),
    // Lit in place when switched on in EXPLORE (#910).
    markTvScreen(material(THREE, hasCollision ? 0xff0000 : 0x1a1a1a, hasCollision, opacity, { roughness: 0.1, metalness: 0 }))
  );
  // 1 cm forward of the bezel, so the two back faces aren't coplanar (#388).
  screen.position.set(0, item.height * 0.9, -item.depth * 0.35 + 0.01);
  group.add(screen);

  const bezel = mesh(
    THREE,
    new THREE.BoxGeometry(item.width * 0.75, item.height * 0.85, item.depth * 0.08),
    material(THREE, 0x333333, hasCollision, opacity, { roughness: 0.5, metalness: 1 })
  );
  bezel.position.set(0, item.height * 0.9, -item.depth * 0.36);
  group.add(bezel);
  // The player's own photo (#1111) over the screen, which looks along −z: on
  // the bezel's front face (the screen box sits 1 cm behind it), framed by
  // the bezel's rim. Only the part above the stand (0.6 × height) shows: the
  // screen's lowest 10 % is inside the stand, which reaches further forward.
  if (item.photoRef) {
    markPhotoSurface(group, {
      width: item.width * 0.7, height: item.height * 0.7, x: 0, y: item.height * 0.95, z: -item.depth * 0.4,
      facing: 'back', roughness: 0.3, opacity,
    });
  }

  return group;
}

export function buildComputer({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const bodyMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.5, metalness: 0 });
  const screenMat = material(THREE, 0x1a1a1a, hasCollision, opacity, { roughness: 0.1, metalness: 0, emissive: 0x0d47a1, emissiveIntensity: 0.4 });

  const tower = mesh(THREE, new THREE.BoxGeometry(item.width * 0.4, item.height * 0.8, item.depth * 0.7), bodyMat);
  tower.position.set(-item.width * 0.25, item.height * 0.4, 0);
  group.add(tower);

  const monitor = mesh(THREE, new THREE.BoxGeometry(item.width * 0.85, item.height * 0.6, item.depth * 0.1), screenMat);
  monitor.position.set(item.width * 0.1, item.height * 0.85, item.depth * 0.1);
  group.add(monitor);

  const stand = mesh(THREE, new THREE.BoxGeometry(item.width * 0.15, item.height * 0.25, item.depth * 0.3), bodyMat);
  stand.position.set(item.width * 0.1, item.height * 0.45, item.depth * 0.1);
  group.add(stand);
  return group;
}

/**
 * Antennas tilted by `tilt` that rise from `baseY` to the top of the item,
 * their feet at `xs` (#167: they reached 3–4× the item's height).
 */
function addAntennas(
  THREE: BuilderContext['THREE'],
  group: ThreeNS.Group,
  mat: ThreeNS.Material,
  item: BuilderContext['item'],
  baseY: number,
  xs: readonly number[],
  radius: number,
  tilt: number
): void {
  const rise = item.height - baseY - radius;
  if (rise <= 0) return;
  const length = rise / Math.cos(tilt);
  const geo = new THREE.CylinderGeometry(radius, radius, length, 8);
  xs.forEach((x, index) => {
    // Alternate the lean; rotation.z = θ turns the axis toward −x for θ > 0.
    const angle = index % 2 === 0 ? -tilt : tilt;
    const antenna = mesh(THREE, geo, mat);
    antenna.rotation.z = angle;
    antenna.position.set(x - (Math.sin(angle) * length) / 2, baseY + rise / 2, 0);
    group.add(antenna);
  });
}

export function buildWiFi({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const bodyHeight = item.height * 0.45;

  const body = mesh(
    THREE,
    new THREE.BoxGeometry(item.width, bodyHeight, item.depth),
    material(THREE, baseColor, hasCollision, opacity, { roughness: 0.4, metalness: 0 })
  );
  body.position.y = bodyHeight / 2;
  group.add(body);

  const antennaMat = material(THREE, 0x333333, hasCollision, opacity, { roughness: 0.5, metalness: 1 });
  addAntennas(THREE, group, antennaMat, item, bodyHeight, [-item.width * 0.3, item.width * 0.3], 0.01, 0.3);

  const ledGeo = new THREE.SphereGeometry(0.015, 8, 8);
  const ledMat = material(THREE, 0x00ff00, hasCollision, opacity, { emissive: 0x00ff00, emissiveIntensity: 0.8 });
  for (let i = 0; i < 3; i++) {
    const led = mesh(THREE, ledGeo, ledMat);
    led.position.set(-item.width * 0.2 + i * item.width * 0.2, bodyHeight * 0.5, item.depth / 2);
    group.add(led);
  }

  return group;
}

export function buildRouter({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const bodyHeight = item.height * 0.4;

  const body = mesh(
    THREE,
    new THREE.BoxGeometry(item.width, bodyHeight, item.depth),
    material(THREE, baseColor, hasCollision, opacity, { roughness: 0.4, metalness: 0 })
  );
  body.position.y = bodyHeight / 2;
  group.add(body);

  const antennaMat = material(THREE, 0x1a1a1a, hasCollision, opacity, { roughness: 0.6, metalness: 1 });
  const antennaXs = [-item.width * 0.35, -item.width * 0.15, item.width * 0.15, item.width * 0.35];
  addAntennas(THREE, group, antennaMat, item, bodyHeight, antennaXs, 0.008, 0.2);

  const ledMat = material(THREE, 0x00ff00, hasCollision, opacity, { emissive: 0x00ff00, emissiveIntensity: 0.6 });
  const ledGeo = new THREE.SphereGeometry(0.012, 8, 8);
  for (let i = 0; i < 5; i++) {
    const led = mesh(THREE, ledGeo, ledMat);
    led.position.set(-item.width * 0.3 + i * item.width * 0.15, bodyHeight * 0.6, item.depth / 2);
    group.add(led);
  }

  const portMat = material(THREE, 0xffd700, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  const portGeo = new THREE.BoxGeometry(0.02, 0.015, 0.01);
  for (let i = 0; i < 4; i++) {
    const port = mesh(THREE, portGeo, portMat);
    port.position.set(-item.width * 0.25 + i * item.width * 0.17, bodyHeight * 0.5, -item.depth / 2);
    group.add(port);
  }

  return group;
}

export function buildCCTV({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();

  const base = mesh(
    THREE,
    new THREE.CylinderGeometry(item.width * 0.3, item.width * 0.4, item.height * 0.2, 16),
    material(THREE, baseColor, hasCollision, opacity, { roughness: 0.5, metalness: 0 })
  );
  base.position.y = item.height * 0.1;
  group.add(base);

  const body = mesh(
    THREE,
    new THREE.CylinderGeometry(item.width * 0.5, item.width * 0.5, item.height * 0.6, 16),
    material(THREE, baseColor, hasCollision, opacity, { roughness: 0.4, metalness: 0 })
  );
  body.position.y = item.height * 0.55;
  body.rotation.z = Math.PI / 2;
  group.add(body);

  const lens = mesh(
    THREE,
    new THREE.CylinderGeometry(item.width * 0.3, item.width * 0.35, item.height * 0.15, 16),
    material(THREE, 0x1a1a1a, hasCollision, opacity, { roughness: 0.1, metalness: 0 })
  );
  lens.position.set(item.width * 0.3, item.height * 0.55, 0);
  lens.rotation.z = Math.PI / 2;
  group.add(lens);

  const led = mesh(
    THREE,
    new THREE.SphereGeometry(0.01, 8, 8),
    material(THREE, 0xff0000, hasCollision, opacity, { emissive: 0xff0000, emissiveIntensity: 0.8 })
  );
  led.position.set(-item.width * 0.3, item.height * 0.65, 0);
  group.add(led);

  const irMat = material(THREE, 0x1a1a1a, hasCollision, opacity, { roughness: 0.8 });
  const irGeo = new THREE.SphereGeometry(0.008, 8, 8);
  for (const offset of [-0.015, 0, 0.015]) {
    const ir = mesh(THREE, irGeo, irMat);
    ir.position.set(item.width * 0.35, item.height * 0.55, offset);
    group.add(ir);
  }

  return group;
}

/**
 * Wall-mounted security camera. Modelled in a local frame where the wall sits
 * at the back (−Z) and the lens faces into the room (+Z), so the matching
 * vision cone (which also fans toward +Z) aligns once the group is rotated.
 *
 * The silhouette follows the selected real model (lib/cctv-models): Dome / PTZ
 * models get a flat base ring + dark half-sphere glass dome; bullet, indoor and
 * battery models (Reolink, Nest, Ring, Arlo…) get a mount arm + ball joint and
 * a rounded cylindrical pod. A thin cable runs up the wall so the selection box
 * (which spans the full mount height) reads as a wall run rather than empty.
 */
export function buildSecurityCamera({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const bodyMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.35, metalness: 0 });
  const trimMat = material(THREE, 0x0e1116, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x05080d,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: hasCollision ? 0.5 : 0.45,
  });
  const ledMat = material(THREE, 0xff3b30, hasCollision, opacity, { emissive: 0xff3b30, emissiveIntensity: 0.9 });

  // The mount follows the item's storey-fitted height under a low ceiling (#277).
  const mountY = cameraMountHeight(item);
  const model = getCctvModel(item.cctvModelId);

  if (item.cameraBracket) {
    // Stand-off bracket. The group is yawed by item.rotation (the facing); an
    // anchor counter-rotates so the base plate, conduit and arm stay fixed to
    // the wall, and a pan pivot at the arm's end re-applies the facing so the
    // head points where the user aimed — like a real arm-mounted camera that
    // pans on its joint while the bracket stays bolted to the wall.
    const facing = item.rotation ?? 0;
    const wallRot = item.wallRotation ?? facing;
    const arm = CAMERA_BRACKET_ARM;

    const anchor = new THREE.Group();
    anchor.rotation.y = wallRot - facing; // anchor's local +Z → world inward normal
    group.add(anchor);

    // Conduit + base plate flush on the wall, an arm length behind the camera.
    const conduit = mesh(THREE, new THREE.BoxGeometry(0.03, mountY - 0.1, 0.03), trimMat);
    conduit.position.set(0, (mountY - 0.1) / 2, -arm);
    anchor.add(conduit);

    const plate = mesh(THREE, new THREE.BoxGeometry(0.12, 0.12, 0.025), trimMat);
    plate.position.set(0, mountY, -arm + 0.012);
    anchor.add(plate);

    const armMesh = mesh(THREE, new THREE.CylinderGeometry(0.022, 0.022, arm, 16), bodyMat);
    armMesh.rotation.x = Math.PI / 2;
    armMesh.position.set(0, mountY, -arm / 2);
    anchor.add(armMesh);

    const knuckle = mesh(THREE, new THREE.SphereGeometry(0.045, 16, 16), trimMat);
    knuckle.position.set(0, mountY, 0);
    anchor.add(knuckle);

    const pivot = new THREE.Group();
    pivot.rotation.y = facing - wallRot; // undo the anchor so the head faces `facing`
    anchor.add(pivot);
    pivot.add(selectCameraHead(model, { THREE, mountY, wallZ: -0.045, bodyMat, trimMat, glassMat, ledMat }));

    return group;
  }

  // Flush mount: the head sits directly against the wall at the group's back.
  const wallZ = -item.depth / 2;
  const cable = mesh(THREE, new THREE.BoxGeometry(0.03, mountY - 0.1, 0.03), trimMat);
  cable.position.set(0, (mountY - 0.1) / 2, wallZ);
  group.add(cable);

  group.add(selectCameraHead(model, { THREE, mountY, wallZ, bodyMat, trimMat, glassMat, ledMat }));

  return group;
}

/** Pick the head silhouette matching the camera's real-world model type. */
function selectCameraHead(model: CctvModel | undefined, params: HeadParams): ThreeNS.Group {
  switch (model?.type) {
    case 'PTZ':
      return buildPtzHead(params);
    case 'Bullet':
      return buildBulletHead(params);
    case 'Indoor':
      return buildPodHead(params);
    case 'Battery':
      return buildSpotlightHead(params);
    case 'Dome':
    default:
      return buildDomeHead(params);
  }
}

interface HeadParams {
  THREE: typeof import('../three-runtime');
  mountY: number;
  wallZ: number;
  bodyMat: ThreeNS.Material;
  trimMat: ThreeNS.Material;
  glassMat: ThreeNS.Material;
  ledMat: ThreeNS.Material;
}

/** Hikvision-style dome: flat base ring + dark half-sphere glass dome facing +Z. */
function buildDomeHead({ THREE, mountY, wallZ, bodyMat, trimMat, glassMat, ledMat }: HeadParams): ThreeNS.Group {
  const head = new THREE.Group();

  // Flat base ring flush to the wall (cylinder axis rotated onto Z).
  const base = mesh(THREE, new THREE.CylinderGeometry(0.14, 0.15, 0.04, 36), bodyMat);
  base.rotation.x = Math.PI / 2;
  base.position.set(0, mountY, wallZ + 0.02);
  head.add(base);

  // Dark semi-transparent glass dome — a sphere cut in half, curve facing +Z.
  const dome = mesh(THREE, new THREE.SphereGeometry(0.13, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  dome.rotation.x = Math.PI / 2;
  dome.position.set(0, mountY, wallZ + 0.04);
  head.add(dome);

  // Lens barrel + glossy element visible through the glass.
  const barrel = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.055, 0.05, 24), trimMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, mountY, wallZ + 0.07);
  head.add(barrel);

  const element = mesh(
    THREE,
    new THREE.SphereGeometry(0.035, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x16242e, roughness: 0.05, metalness: 0 })
  );
  element.position.set(0, mountY, wallZ + 0.1);
  head.add(element);

  // Status LED on the base rim.
  const led = mesh(THREE, new THREE.SphereGeometry(0.01, 10, 10), ledMat);
  led.position.set(0.1, mountY - 0.1, wallZ + 0.04);
  head.add(led);

  return head;
}

/** Nest-style indoor pod: short mount arm + ball joint + rounded cylindrical body. */
function buildPodHead({ THREE, mountY, wallZ, bodyMat, trimMat, glassMat, ledMat }: HeadParams): ThreeNS.Group {
  const head = new THREE.Group();

  // Wall foot.
  const foot = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.06, 0.03, 24), bodyMat);
  foot.rotation.x = Math.PI / 2;
  foot.position.set(0, mountY, wallZ + 0.015);
  head.add(foot);

  // Mount arm reaching into the room + ball joint.
  const arm = mesh(THREE, new THREE.CylinderGeometry(0.02, 0.02, 0.14, 16), trimMat);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, mountY, wallZ + 0.09);
  head.add(arm);

  const ball = mesh(THREE, new THREE.SphereGeometry(0.034, 18, 16), trimMat);
  ball.position.set(0, mountY, wallZ + 0.16);
  head.add(ball);

  // Rounded cylindrical pod, tilted slightly downward, lens on the +Z face.
  const pod = new THREE.Group();
  pod.position.set(0, mountY, wallZ + 0.16);
  pod.rotation.x = 0.22;

  const body = mesh(THREE, new THREE.CylinderGeometry(0.06, 0.06, 0.17, 28), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0, 0.11);
  pod.add(body);

  // Rounded back cap (half sphere) so the cylinder reads as a pod, not a tube.
  const backCap = mesh(THREE, new THREE.SphereGeometry(0.06, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
  backCap.rotation.x = -Math.PI / 2;
  backCap.position.set(0, 0, 0.025);
  pod.add(backCap);

  // Front bezel + glass lens.
  const bezel = mesh(THREE, new THREE.CylinderGeometry(0.058, 0.055, 0.012, 28), trimMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, 0.2);
  pod.add(bezel);

  const lens = mesh(THREE, new THREE.SphereGeometry(0.04, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0, 0.2);
  pod.add(lens);

  // Recording LED beside the lens.
  const led = mesh(THREE, new THREE.SphereGeometry(0.008, 10, 10), ledMat);
  led.position.set(0.035, 0.035, 0.19);
  pod.add(led);

  head.add(pod);
  return head;
}

/** Classic bullet: long horizontal barrel with a sun-shroud visor and a mount knuckle. */
function buildBulletHead({ THREE, mountY, wallZ, bodyMat, trimMat, glassMat, ledMat }: HeadParams): ThreeNS.Group {
  const head = new THREE.Group();
  const barrelLen = 0.34;
  const barrelZ = wallZ + 0.06 + barrelLen / 2;
  const frontZ = wallZ + 0.06 + barrelLen;

  // Wall plate + knuckle dropping to the barrel.
  const plate = mesh(THREE, new THREE.BoxGeometry(0.1, 0.13, 0.03), bodyMat);
  plate.position.set(0, mountY, wallZ + 0.015);
  head.add(plate);

  const knuckle = mesh(THREE, new THREE.BoxGeometry(0.04, 0.11, 0.04), trimMat);
  knuckle.position.set(0, mountY - 0.06, wallZ + 0.12);
  head.add(knuckle);

  // Long barrel pointing into the room.
  const barrel = mesh(THREE, new THREE.CylinderGeometry(0.06, 0.06, barrelLen, 28), bodyMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, mountY, barrelZ);
  head.add(barrel);

  // Sun-shroud — an open half-cylinder hood over the top, overhanging the lens.
  const shroud = mesh(
    THREE,
    new THREE.CylinderGeometry(0.075, 0.075, barrelLen * 0.92, 28, 1, true, Math.PI / 2, Math.PI),
    bodyMat
  );
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0, mountY, barrelZ + 0.05);
  head.add(shroud);

  // Front bezel + dark glass lens.
  const bezel = mesh(THREE, new THREE.CylinderGeometry(0.063, 0.058, 0.02, 28), trimMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, mountY, frontZ);
  head.add(bezel);

  const lens = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.05, 0.012, 24), glassMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, mountY, frontZ + 0.006);
  head.add(lens);

  const led = mesh(THREE, new THREE.SphereGeometry(0.008, 10, 10), ledMat);
  led.position.set(0.045, mountY - 0.045, frontZ - 0.02);
  head.add(led);

  return head;
}

/** PTZ speed-dome: bracket arm carrying a chunky pendant housing + tinted glass bubble. */
function buildPtzHead({ THREE, mountY, wallZ, bodyMat, trimMat, glassMat, ledMat }: HeadParams): ThreeNS.Group {
  const head = new THREE.Group();
  const domeZ = wallZ + 0.26;

  // Bracket reaching out from the wall.
  const bracket = mesh(THREE, new THREE.BoxGeometry(0.07, 0.07, 0.22), bodyMat);
  bracket.position.set(0, mountY, wallZ + 0.11);
  head.add(bracket);

  // Top housing collar.
  const collar = mesh(THREE, new THREE.CylinderGeometry(0.17, 0.17, 0.09, 32), bodyMat);
  collar.position.set(0, mountY - 0.045, domeZ);
  head.add(collar);

  // Chunky tinted glass bubble (lower half-sphere) — the speed-dome.
  const bubble = mesh(THREE, new THREE.SphereGeometry(0.17, 32, 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), glassMat);
  bubble.position.set(0, mountY - 0.09, domeZ);
  head.add(bubble);

  // Inner lens module aimed forward-down inside the bubble.
  const lensModule = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.065, 0.11, 20), trimMat);
  lensModule.rotation.x = Math.PI / 2 - 0.55;
  lensModule.position.set(0, mountY - 0.13, domeZ + 0.06);
  head.add(lensModule);

  const led = mesh(THREE, new THREE.SphereGeometry(0.012, 10, 10), ledMat);
  led.position.set(0.12, mountY - 0.05, domeZ);
  head.add(led);

  return head;
}

/** Battery spotlight cam (Ring/Arlo): wall-flush rounded body flanked by two spotlight lamps. */
function buildSpotlightHead({ THREE, mountY, wallZ, bodyMat, trimMat, glassMat, ledMat }: HeadParams): ThreeNS.Group {
  const head = new THREE.Group();
  const frontZ = wallZ + 0.02 + 0.13;
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff2cc, emissiveIntensity: 0.85 });

  // Wall plate.
  const plate = mesh(THREE, new THREE.BoxGeometry(0.16, 0.13, 0.03), bodyMat);
  plate.position.set(0, mountY, wallZ + 0.015);
  head.add(plate);

  // Rounded body protruding from the wall (capsule: cylinder + front dome).
  const body = mesh(THREE, new THREE.CylinderGeometry(0.07, 0.07, 0.13, 28), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, mountY, wallZ + 0.02 + 0.065);
  head.add(body);

  const dome = mesh(THREE, new THREE.SphereGeometry(0.07, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
  dome.rotation.x = Math.PI / 2;
  dome.position.set(0, mountY, frontZ);
  head.add(dome);

  // Lens on the front face.
  const lens = mesh(THREE, new THREE.SphereGeometry(0.035, 18, 14, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, mountY, frontZ + 0.02);
  head.add(lens);

  // Two spotlight lamps flanking the body, angled into the room.
  for (const dx of [-0.11, 0.11]) {
    const lamp = mesh(THREE, new THREE.CylinderGeometry(0.025, 0.03, 0.04, 20), trimMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(dx, mountY - 0.04, wallZ + 0.05);
    head.add(lamp);

    const glow = mesh(THREE, new THREE.CylinderGeometry(0.022, 0.022, 0.008, 20), spotMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.set(dx, mountY - 0.04, wallZ + 0.072);
    head.add(glow);
  }

  const led = mesh(THREE, new THREE.SphereGeometry(0.008, 10, 10), ledMat);
  led.position.set(0, mountY + 0.05, frontZ - 0.02);
  head.add(led);

  return head;
}

// ---------------------------------------------------------------------------
// Exercise gear (#621)
// ---------------------------------------------------------------------------

/** The dark rubber of a treadmill's belt and an exercise bike's saddle, grips and pedals. */
const RUBBER = 0x1c1c1c;
/** Brushed steel uprights and handrails. */
const STEEL = 0xb0b5b8;
/** The console's screen, unlit. */
const CONSOLE_SCREEN = 0x14202a;

/**
 * A treadmill (#621): a deck with its belt running along the item's depth,
 * a motor hood at the back (−z), two uprights to a console with a screen,
 * and handrails reaching forward over the belt. The frame takes the item's
 * colour; you step on at the front (+z) and run facing the console.
 */
export function buildTreadmill(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.45, metalness: 0 });
  const rubberMat = material(THREE, hasCollision ? 0xff0000 : RUBBER, hasCollision, opacity, { roughness: 0.95 });
  const steelMat = material(THREE, hasCollision ? 0xff0000 : STEEL, hasCollision, opacity, { roughness: 0.35, metalness: 1 });
  const screenMat = material(THREE, hasCollision ? 0xff0000 : CONSOLE_SCREEN, hasCollision, opacity, { roughness: 0.15 });

  const deckH = 0.2;
  const hoodD = Math.min(0.4, d * 0.22);
  const back = -d / 2;
  const deckFrom = back + hoodD - 0.02;
  const deckLen = d / 2 - deckFrom;
  const deckZ = deckFrom + deckLen / 2;
  const railW = 0.07;
  const deckW = w * 0.84;
  const consoleZ = back + 0.2;
  const frame = [
    // The deck's side rails, the motor hood, and the front roller cap.
    ...[-1, 1].map((s) => softBox(THREE, railW, deckH, deckLen, EDGE.wood).translate(s * (deckW / 2 - railW / 2), deckH / 2, deckZ)),
    softBox(THREE, deckW, deckH + 0.1, hoodD, 0.03).translate(0, (deckH + 0.1) / 2, back + hoodD / 2),
    softBox(THREE, deckW - 2 * railW, deckH * 0.8, 0.08, 0.02).translate(0, deckH * 0.4, d / 2 - 0.04),
    // The console at the top of the uprights, tilted to the runner.
    softBox(THREE, w * 0.8, 0.09, 0.26, 0.02).rotateX(0.5).translate(0, h - 0.09, consoleZ),
  ];
  group.add(mesh(THREE, mergeParts(THREE, frame), frameMat));

  const belt = softBox(THREE, deckW - 2 * railW, 0.03, deckLen - 0.1, 0.006).translate(0, deckH - 0.01, deckZ);
  const feet = [-1, 1].map((s) => softBox(THREE, 0.06, 0.03, 0.12, 0.008).translate(s * (deckW / 2 - railW / 2), 0.015, d / 2 - 0.14));
  group.add(mesh(THREE, mergeParts(THREE, [belt, ...feet]), rubberMat));

  // Uprights from the hood's sides to the console, handrails forward over the belt.
  const postX = w / 2 - 0.035;
  const postFoot = back + hoodD * 0.5;
  const railY = Math.min(h - 0.25, 1.05);
  const steel = [
    ...[-1, 1].map((s) => rodGeometry(THREE, [s * postX, deckH + 0.05, postFoot], [s * postX, h - 0.14, consoleZ - 0.04], 0.025, 10)),
    ...[-1, 1].map((s) => rodGeometry(THREE, [s * postX, railY, consoleZ], [s * postX, railY, consoleZ + Math.min(0.5, d * 0.26)], 0.018, 8)),
  ];
  group.add(mesh(THREE, mergeParts(THREE, steel), steelMat));

  // The screen, just proud of the console's sloping top.
  const screen = softBox(THREE, w * 0.4, 0.01, 0.15, 0.003).translate(0, 0.05, 0).rotateX(0.5).translate(0, h - 0.09, consoleZ);
  group.add(mesh(THREE, screen, screenMat));
  return group;
}

/**
 * An exercise bike (#621): a stabiliser bar at each end, a frame from a
 * saddle at the back (−z) to handlebars and a console at the front (+z),
 * a weighted flywheel under the handlebars and a crank with two pedals.
 * The frame takes the item's colour; the rider faces +z.
 */
export function buildExerciseBike(ctx: BuilderContext): ThreeNS.Group {
  const { THREE, item, hasCollision, baseColor, opacity } = ctx;
  const { width: w, depth: d, height: h } = item;
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.4, metalness: 0 });
  const rubberMat = material(THREE, hasCollision ? 0xff0000 : RUBBER, hasCollision, opacity, { roughness: 0.9 });
  const steelMat = material(THREE, hasCollision ? 0xff0000 : STEEL, hasCollision, opacity, { roughness: 0.3, metalness: 1 });
  const screenMat = material(THREE, hasCollision ? 0xff0000 : CONSOLE_SCREEN, hasCollision, opacity, { roughness: 0.15 });

  const back = -d / 2 + 0.04;
  const front = d / 2 - 0.04;
  const saddleY = Math.min(0.92, h * 0.7);
  const barY = h - 0.1;
  const crank: [number, number, number] = [0, 0.36, -0.02];
  const seatPost: [number, number, number] = [0, saddleY - 0.06, back + d * 0.2];
  const headTube: [number, number, number] = [0, barY - 0.08, front - d * 0.2];
  const consoleZ = headTube[2] + 0.04;
  const frame = [
    // Stabilisers across each end, and the spine between them.
    softBox(THREE, w - 0.04, 0.05, 0.07, 0.01).translate(0, 0.045, back),
    softBox(THREE, w - 0.04, 0.05, 0.07, 0.01).translate(0, 0.045, front),
    rodGeometry(THREE, [0, 0.07, back], crank, 0.03, 10),
    rodGeometry(THREE, crank, [0, 0.07, front], 0.03, 10),
    // The seat tube to the saddle, the down tube to the handlebars.
    rodGeometry(THREE, crank, seatPost, 0.028, 10),
    rodGeometry(THREE, crank, headTube, 0.03, 10),
    // The console on the head tube, tilted to the rider.
    softBox(THREE, 0.2, 0.03, 0.14, 0.01).rotateX(0.6).translate(0, barY + 0.03, consoleZ),
  ];
  group.add(mesh(THREE, mergeParts(THREE, frame), frameMat));

  // The flywheel: a disc on the front of the frame, its axle across x.
  const wheelR = Math.min(0.22, (front - crank[2]) * 0.45);
  const flywheel = new THREE.CylinderGeometry(wheelR, wheelR, 0.05, 28).rotateZ(Math.PI / 2).translate(0, wheelR + 0.12, front - wheelR - 0.05);
  const steel = mergeParts(THREE, [
    flywheel,
    // The handlebar across, its stem, and the saddle post's top.
    rodGeometry(THREE, [-(w / 2 - 0.08), barY, headTube[2]], [w / 2 - 0.08, barY, headTube[2]], 0.016, 8),
    rodGeometry(THREE, headTube, [0, barY, headTube[2]], 0.02, 8),
    rodGeometry(THREE, seatPost, [0, saddleY - 0.03, seatPost[2]], 0.018, 8),
    // The crank arms either side of the bottom bracket.
    ...[-1, 1].map((s) => rodGeometry(THREE, [s * 0.07, crank[1], crank[2]], [s * 0.07, crank[1] - s * 0.15, crank[2] + s * 0.04], 0.012, 6)),
  ]);
  group.add(mesh(THREE, steel, steelMat));

  const rubber = mergeParts(THREE, [
    // The saddle, the grips and the pedals.
    softBox(THREE, 0.17, 0.06, 0.26, 0.025).translate(0, saddleY, seatPost[2] - 0.03),
    ...[-1, 1].map((s) => rodGeometry(THREE, [s * (w / 2 - 0.08), barY, headTube[2]], [s * (w / 2 - 0.2), barY, headTube[2]], 0.021, 8)),
    ...[-1, 1].map((s) => softBox(THREE, 0.1, 0.025, 0.06, 0.008).translate(s * 0.13, crank[1] - s * 0.15, crank[2] + s * 0.04)),
  ]);
  group.add(mesh(THREE, rubber, rubberMat));

  const screen = softBox(THREE, 0.14, 0.008, 0.09, 0.002).translate(0, 0.019, 0).rotateX(0.6).translate(0, barY + 0.03, consoleZ);
  group.add(mesh(THREE, screen, screenMat));
  return group;
}
