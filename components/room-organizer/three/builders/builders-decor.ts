import {
  CURTAIN_PANEL_FRACTION,
  CURTAIN_PANEL_TOP_OFFSET,
  fitHungDecor,
  WALL_SHELF_BRACKET_DROP,
  WALL_SHELF_ORNAMENT_RISE,
} from '../../lib/mount-band';
import { type BuilderContext, material, mesh } from '../builder-utils';
import { markPhotoSurface } from '../user-image-textures';
import type * as ThreeNS from 'three';

/** Keeps a hung frame's back face off the wall plane it hangs on (#388). */
const HUNG_WALL_GAP = 0.01;

export function buildRug({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const mat = material(THREE, baseColor, hasCollision, opacity, { roughness: 1.0 });
  const border = material(THREE, 0x424242, hasCollision, opacity, { roughness: 1.0 });

  const rug = mesh(THREE, new THREE.BoxGeometry(item.width, 0.01, item.depth), mat);
  rug.position.y = 0.005;
  group.add(rug);

  const trim = mesh(THREE, new THREE.BoxGeometry(item.width * 0.92, 0.012, item.depth * 0.88), border);
  trim.position.y = 0.011;
  group.add(trim);
  // The player's own photo (#1111) lies on the trim's face.
  if (item.photoRef) {
    markPhotoSurface(group, { width: item.width * 0.92, height: item.depth * 0.88, x: 0, y: 0.017, z: 0, facing: 'up', roughness: 1, opacity });
  }
  return group;
}

export function buildPainting({ THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  // Fitted under a low storey's ceiling (#610).
  const { mount, height } = fitHungDecor(authored, storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.6 });
  const canvasMat = material(THREE, 0xfff3e0, hasCollision, opacity, { roughness: 0.8 });
  const centerY = item.height / 2 + mount;

  // Back to front (z): frame from just off the wall to 0.2 × depth, the
  // canvas proud of it to 0.35 × depth, paint up to 0.48 × depth. The gap
  // keeps the frame's back off the wall plane (#388, see #276).
  const frameDepth = item.depth * 0.7 - HUNG_WALL_GAP;
  const frame = mesh(THREE, new THREE.BoxGeometry(item.width, item.height, frameDepth), frameMat);
  frame.position.set(0, centerY, item.depth * 0.2 - frameDepth / 2);
  group.add(frame);

  const canvas = mesh(
    THREE,
    new THREE.BoxGeometry(item.width * 0.85, item.height * 0.85, item.depth * 0.2),
    canvasMat
  );
  canvas.position.set(0, centerY, item.depth * 0.25);
  group.add(canvas);

  // A few abstract blobs of paint, flattened onto the canvas face so they
  // stay inside the item's depth instead of poking through the wall (#388).
  const blobColors = [0xef5350, 0x42a5f5, 0xffca28];
  const blobRadius = Math.min(item.width, item.height) * 0.16;
  // Every blob is the same size — share one geometry; only the colour differs.
  const blobGeo = new THREE.SphereGeometry(blobRadius, 10, 10);
  const blobs: ThreeNS.Mesh[] = [];
  blobColors.forEach((color, i) => {
    const blob = mesh(
      THREE,
      blobGeo,
      material(THREE, color, hasCollision, opacity, { roughness: 0.7 })
    );
    blob.scale.z = (item.depth * 0.08) / blobRadius;
    blob.position.set(item.width * (i - 1) * 0.25, centerY + Math.sin(i) * item.height * 0.15, item.depth * 0.4);
    group.add(blob);
    blobs.push(blob);
  });
  // The player's own photo (#1111) on the canvas face, in place of the paint.
  if (item.photoRef) {
    markPhotoSurface(group, {
      width: item.width * 0.85, height: item.height * 0.85, x: 0, y: centerY, z: item.depth * 0.35,
      facing: 'front', roughness: 0.6, opacity, covers: blobs,
    });
  }
  return group;
}

export function buildVase({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const mat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.4 });

  const lower = mesh(THREE, new THREE.SphereGeometry(item.width * 0.45, 16, 16), mat);
  lower.position.y = item.height * 0.4;
  lower.scale.y = 1.2;
  group.add(lower);

  const neck = mesh(THREE, new THREE.CylinderGeometry(item.width * 0.15, item.width * 0.3, item.height * 0.3, 16), mat);
  neck.position.y = item.height * 0.85;
  group.add(neck);
  return group;
}

export function buildMirror({ THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  // Fitted under a low storey's ceiling (#610).
  const { mount, height } = fitHungDecor(authored, storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const frameMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.5 });
  const reflectMat = material(THREE, 0xb3e5fc, hasCollision, opacity, { roughness: 0.05, metalness: 1 });

  // Frame from just off the wall to 0.3 × depth, the glass proud of it.
  const frameDepth = item.depth * 0.8 - HUNG_WALL_GAP;
  const frame = mesh(THREE, new THREE.BoxGeometry(item.width, item.height, frameDepth), frameMat);
  frame.position.set(0, item.height / 2 + mount, item.depth * 0.3 - frameDepth / 2);
  group.add(frame);

  const surface = mesh(
    THREE,
    new THREE.BoxGeometry(item.width * 0.9, item.height * 0.9, item.depth * 0.25),
    reflectMat
  );
  surface.position.set(0, item.height / 2 + mount, item.depth * 0.325);
  group.add(surface);
  return group;
}

export function buildCurtains({ THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  // Fitted under a low storey's ceiling (#610).
  const { height } = fitHungDecor(authored, storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const rodMat = material(THREE, 0x37474f, hasCollision, opacity, { roughness: 0.4, metalness: 1 });
  const fabricMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.95 });

  // Rod across the top.
  const rodLength = item.width;
  const rod = mesh(
    THREE,
    new THREE.CylinderGeometry(0.025, 0.025, rodLength + 0.18, 12),
    rodMat
  );
  rod.rotation.z = Math.PI / 2;
  rod.position.y = item.height - 0.03;
  group.add(rod);

  // Finials at each end.
  for (const sign of [-1, 1] as const) {
    const finial = mesh(THREE, new THREE.SphereGeometry(0.05, 10, 8), rodMat);
    finial.position.set(sign * (rodLength / 2 + 0.09), item.height - 0.03, 0);
    group.add(finial);
  }

  // Two fabric panels — left and right — pulled to the sides so the window
  // between them is still visible. Each panel uses a tall thin geometry
  // with a few gathers along the bottom.
  const panelWidth = item.width * 0.45;
  const panelHeight = item.height * CURTAIN_PANEL_FRACTION;
  for (const sign of [-1, 1] as const) {
    const panel = new THREE.Group();
    const main = mesh(
      THREE,
      new THREE.BoxGeometry(panelWidth, panelHeight, item.depth * 0.4),
      fabricMat
    );
    main.position.y = -panelHeight / 2;
    panel.add(main);
    // A small valance hem along the bottom for that gathered-fabric look.
    const hem = mesh(
      THREE,
      new THREE.BoxGeometry(panelWidth * 1.05, panelHeight * 0.08, item.depth * 0.5),
      fabricMat
    );
    hem.position.y = -panelHeight * 0.96;
    panel.add(hem);
    panel.position.set(sign * (item.width / 2 - panelWidth / 2), item.height - CURTAIN_PANEL_TOP_OFFSET, 0);
    group.add(panel);
  }

  return group;
}

// Wall decor bakes its hanging height into the builder — furniture groups are
// placed at floor level, so a wall item that models itself from y=0 lies on
// the floor (#163). The heights live in lib/mount-band.ts (#471).

export function buildWallShelf({ THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  // Fitted under a low storey's ceiling (#610).
  const { mount, height } = fitHungDecor(authored, storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const woodMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.7 });
  const bracketMat = material(THREE, 0x424242, hasCollision, opacity, { roughness: 0.4, metalness: 1 });

  // The whole assembly (board, brackets below it, ornaments above) is modelled
  // around the board's underside at y=0, then hung as one unit — the brackets'
  // negative y only makes sense once the shelf is off the floor.
  const hung = new THREE.Group();
  hung.position.y = mount;
  group.add(hung);

  // Shelf board itself.
  const shelf = mesh(
    THREE,
    new THREE.BoxGeometry(item.width, item.height, item.depth),
    woodMat
  );
  shelf.position.y = item.height / 2;
  hung.add(shelf);

  // L-shaped brackets under the shelf, one near each end.
  const bracketHeight = 0.12;
  const bracketGeo = new THREE.BoxGeometry(0.02, bracketHeight, item.depth * 0.85);
  for (const sign of [-1, 1] as const) {
    const bracket = mesh(THREE, bracketGeo, bracketMat);
    bracket.position.set(sign * (item.width / 2 - 0.08), bracketHeight / 2 - WALL_SHELF_BRACKET_DROP, 0);
    hung.add(bracket);
  }

  // A couple of small ornaments on top — a book and a tiny plant for variety.
  const bookMat = material(THREE, 0x8e1c1c, hasCollision, opacity, { roughness: 0.85 });
  const book = mesh(THREE, new THREE.BoxGeometry(0.10, 0.14, 0.16), bookMat);
  book.position.set(-item.width * 0.30, item.height + 0.07, 0);
  hung.add(book);
  const book2 = mesh(
    THREE,
    new THREE.BoxGeometry(0.08, 0.18, 0.14),
    material(THREE, 0x1b4f72, hasCollision, opacity, { roughness: 0.85 })
  );
  book2.position.set(-item.width * 0.18, item.height + 0.09, 0);
  hung.add(book2);

  const potMat = material(THREE, 0xa0522d, hasCollision, opacity, { roughness: 0.85 });
  const pot = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10), potMat);
  pot.position.set(item.width * 0.30, item.height + 0.04, 0);
  hung.add(pot);
  const leafMat = material(THREE, 0x4caf50, hasCollision, opacity, { roughness: 0.9 });
  const leafRadius = 0.08;
  const leaf = mesh(THREE, new THREE.SphereGeometry(leafRadius, 10, 8), leafMat);
  // The tallest ornament: its top is the shelf's mount band top.
  leaf.position.set(item.width * 0.30, item.height + WALL_SHELF_ORNAMENT_RISE - leafRadius, 0);
  hung.add(leaf);

  return group;
}

export function buildWallClock({ THREE, item: authored, hasCollision, baseColor, opacity, storeyHeight }: BuilderContext): ThreeNS.Group {
  // Fitted under a low storey's ceiling (#610).
  const { mount, height } = fitHungDecor(authored, storeyHeight);
  const item = { ...authored, height };
  const group = new THREE.Group();
  const frameMat = material(THREE, 0x37474f, hasCollision, opacity, { roughness: 0.4, metalness: 1 });
  const faceMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.6 });
  const handMat = material(THREE, 0x111111, hasCollision, opacity, { roughness: 0.5 });

  // Same hanging rule as the shelf: the face is modelled around y=0..height,
  // then the whole clock is lifted so its centre sits at eye level.
  const hung = new THREE.Group();
  hung.position.y = mount;
  group.add(hung);

  const radius = Math.min(item.width, item.height) / 2;
  const ring = mesh(
    THREE,
    new THREE.CylinderGeometry(radius, radius, item.depth, 32),
    frameMat
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = item.height / 2;
  hung.add(ring);

  const face = mesh(
    THREE,
    new THREE.CylinderGeometry(radius * 0.9, radius * 0.9, item.depth * 0.5, 32),
    faceMat
  );
  face.rotation.x = Math.PI / 2;
  face.position.y = item.height / 2;
  face.position.z = item.depth * 0.26;
  hung.add(face);

  // Hour and minute hands pointing roughly to 10:10 — the universal
  // "happy clock" pose.
  const hour = mesh(
    THREE,
    new THREE.BoxGeometry(radius * 0.45, 0.012, 0.014),
    handMat
  );
  hour.position.set(-radius * 0.18, item.height / 2 + radius * 0.12, item.depth * 0.5);
  hour.rotation.z = Math.PI * 0.18;
  hung.add(hour);
  const minute = mesh(
    THREE,
    new THREE.BoxGeometry(radius * 0.62, 0.010, 0.012),
    handMat
  );
  minute.position.set(radius * 0.20, item.height / 2 + radius * 0.20, item.depth * 0.5);
  minute.rotation.z = -Math.PI * 0.18;
  hung.add(minute);

  // Tick marks at 12 / 3 / 6 / 9.
  const tickGeo = new THREE.BoxGeometry(0.03, 0.06, 0.01);
  const ticks: ReadonlyArray<readonly [number, number]> = [
    [0, radius * 0.78],
    [radius * 0.78, 0],
    [0, -radius * 0.78],
    [-radius * 0.78, 0],
  ];
  for (const [tx, ty] of ticks) {
    const tick = mesh(THREE, tickGeo, handMat);
    tick.position.set(tx, item.height / 2 + ty, item.depth * 0.5);
    hung.add(tick);
  }

  return group;
}

export function buildCandles({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const waxMat = material(THREE, baseColor, hasCollision, opacity, { roughness: 0.6 });
  const wickMat = material(THREE, 0x111111, hasCollision, opacity, { roughness: 0.9 });
  const flameMat = material(THREE, 0xffa726, hasCollision, opacity, { emissive: 0xffd54f, emissiveIntensity: 0.9, roughness: 0.2 });
  const trayMat = material(THREE, 0xb0a094, hasCollision, opacity, { roughness: 0.7 });

  const tray = mesh(
    THREE,
    new THREE.BoxGeometry(item.width, item.height * 0.08, item.depth),
    trayMat
  );
  tray.position.y = item.height * 0.04;
  group.add(tray);

  const candleSpecs: ReadonlyArray<readonly [number, number]> = [
    [-item.width * 0.30, 1.0],
    [0, 1.2],
    [item.width * 0.30, 0.85],
  ];
  // The candles differ in height per spec (leave that geometry per-iteration),
  // but the wick and flame are identical every candle — share one each.
  const wickGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.04, 6);
  const flameGeo = new THREE.ConeGeometry(0.025, 0.08, 8);
  for (const [px, heightMult] of candleSpecs) {
    const hCandle = item.height * 0.75 * heightMult;
    const candle = mesh(
      THREE,
      new THREE.CylinderGeometry(0.035, 0.04, hCandle, 12),
      waxMat
    );
    candle.position.set(px, item.height * 0.08 + hCandle / 2, 0);
    group.add(candle);
    const wick = mesh(THREE, wickGeo, wickMat);
    wick.position.set(px, item.height * 0.08 + hCandle + 0.02, 0);
    group.add(wick);
    const flame = mesh(THREE, flameGeo, flameMat);
    flame.position.set(px, item.height * 0.08 + hCandle + 0.08, 0);
    group.add(flame);
  }

  return group;
}

export function buildBooksStack({ THREE, item, hasCollision, baseColor, opacity }: BuilderContext): ThreeNS.Group {
  const group = new THREE.Group();
  const covers = [baseColor, 0x2c6e49, 0xd4a373, 0x6f1d1b];
  const stackHeight = item.height * 0.9;
  const bookCount = 4;
  const slabHeight = stackHeight / bookCount;
  for (let i = 0; i < bookCount; i += 1) {
    const cover = covers[i % covers.length]!;
    const mat = material(THREE, cover, hasCollision, opacity, { roughness: 0.85 });
    const wiggleX = Math.sin(i * 1.7) * item.width * 0.05;
    const wiggleZ = Math.cos(i * 1.3) * item.depth * 0.05;
    const book = mesh(
      THREE,
      new THREE.BoxGeometry(item.width * (0.85 + (i % 2) * 0.1), slabHeight * 0.95, item.depth * 0.92),
      mat
    );
    book.position.set(wiggleX, slabHeight / 2 + i * slabHeight, wiggleZ);
    book.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.04;
    group.add(book);
  }
  return group;
}
