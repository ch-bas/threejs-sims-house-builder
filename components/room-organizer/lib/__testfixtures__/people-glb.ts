import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** This folder: under jsdom `import.meta.url` is still the file's, but `new URL` resolves against the page. */
const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * assets/people-rb.glb (or people-rb-more.glb) without its images, for tests that parse it with
 * GLTFLoader: Node has no image decoder, and the loader would wait on the
 * textures for ever. Everything else is the file as shipped.
 */
export function peopleGlbWithoutImages(
  file: 'people-rb.glb' | 'people-rb-more.glb' | 'people-rb-clips.glb' | 'people-rb-work.glb' | 'people-rb-children.glb' | `people-rb-sharp-${string}.glb` = 'people-rb.glb'
): ArrayBuffer {
  const bytes = readFileSync(join(HERE, '../../assets', file));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as {
    images?: unknown;
    textures?: unknown;
    extensionsUsed?: string[];
    extensionsRequired?: string[];
    materials?: Array<{ pbrMetallicRoughness?: { baseColorTexture?: unknown } }>;
  };
  delete json.images;
  delete json.textures;
  for (const material of json.materials ?? []) delete material.pbrMetallicRoughness?.baseColorTexture;
  const withoutWebp = (list: string[]) => list.filter((name) => name !== 'EXT_texture_webp');
  if (json.extensionsUsed) json.extensionsUsed = withoutWebp(json.extensionsUsed);
  if (json.extensionsRequired) json.extensionsRequired = withoutWebp(json.extensionsRequired);
  let text = JSON.stringify(json);
  while (text.length % 4 !== 0) text += ' ';
  const head = new TextEncoder().encode(text);
  const binary = bytes.subarray(20 + jsonLength);
  const out = new Uint8Array(20 + head.length + binary.length);
  const outView = new DataView(out.buffer);
  out.set(bytes.subarray(0, 12));
  outView.setUint32(8, out.length, true);
  outView.setUint32(12, head.length, true);
  outView.setUint32(16, 0x4e4f534a, true);
  out.set(head, 20);
  out.set(binary, 20 + head.length);
  return out.buffer;
}
