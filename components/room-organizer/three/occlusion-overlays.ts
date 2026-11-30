/**
 * What the settled frame's ambient occlusion leaves undarkened (#760): the
 * things drawn over the world rather than in it. Selection and wall
 * outlines, the placement ghost, camera cones, labels and need bubbles are
 * tagged as objects (an ancestor's tag covers its children); window and door
 * glass as materials. Everything else that doesn't occlude (sky, clouds,
 * contact shadows, grids) simply takes the occlusion of what lies under it.
 *
 * WeakSets, never userData: userData goes into the GLB.
 */

const overlayObjects = new WeakSet<object>();
const overlayMaterials = new WeakSet<object>();

/** Tag an object (and so its children) as drawn over the world. */
export function markOcclusionOverlay<T extends object>(object: T): T {
  overlayObjects.add(object);
  return object;
}

/** Tag a material (glass) whose pixels keep their own colour. */
export function markOcclusionOverlayMaterial<T extends object>(material: T): T {
  overlayMaterials.add(material);
  return material;
}

/** Whether `object` or one of its ancestors is tagged. */
export function isOcclusionOverlay(object: { parent?: unknown } | null | undefined): boolean {
  let node: { parent?: unknown } | null | undefined = object;
  while (node) {
    if (overlayObjects.has(node)) return true;
    node = node.parent as { parent?: unknown } | null | undefined;
  }
  return false;
}

export function isOcclusionOverlayMaterial(material: object | null | undefined): boolean {
  return !!material && overlayMaterials.has(material);
}
