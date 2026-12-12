// The checks of a rocketbox-threejs release, for scripts/build-people-rocketbox.mjs
// (#1213): SHA-256, and the named entries of a zip archive. Pure, so the
// unit suite can run them (app/people-release.test.ts).
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * The named entries of a zip archive (stored or deflated, no zip64), read
 * from its central directory. Only these names are read; the rest of the
 * archive, paths included, is never touched.
 */
export function unzipEntries(zip, names) {
  const wanted = new Set(names);
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('not a zip archive');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const found = new Map();
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('broken zip directory');
    const method = zip.readUInt16LE(at + 10);
    const packed = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const extraLength = zip.readUInt16LE(at + 30);
    const commentLength = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    if (!wanted.has(name)) continue;
    if (zip.readUInt32LE(local) !== 0x04034b50) throw new Error(`${name}: broken zip entry`);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + packed);
    if (method !== 0 && method !== 8) throw new Error(`${name}: unsupported zip method ${method}`);
    const bytes = method === 0 ? Buffer.from(data) : inflateRawSync(data);
    if (bytes.length !== size) throw new Error(`${name}: ${bytes.length} bytes, the archive says ${size}`);
    found.set(name, bytes);
  }
  for (const name of wanted) if (!found.has(name)) throw new Error(`${name} is not in the archive`);
  return found;
}

export function verify(what, bytes, expected) {
  const actual = sha256(bytes);
  if (actual !== expected) throw new Error(`${what}: SHA-256 ${actual}, expected ${expected}`);
}


/**
 * What a build takes from a release, from its index.json: the low-level
 * archive with each avatar's `<avatar>.low.glb`, and the animations archive
 * with each skeleton's clip set, each with the SHA-256 the index gives it,
 * and where it goes in a folder laid out as a checkout's out/. Throws on
 * anything the index lacks.
 */
export function releaseFiles(index, avatars) {
  const archive = (level) => {
    const entry = index.archives?.[level];
    if (!entry?.file || !/^[0-9a-f]{64}$/.test(entry.sha256 ?? '')) throw new Error(`index.json lists no ${level} archive`);
    return { file: entry.file, sha256: entry.sha256 };
  };
  const byId = new Map((index.avatars ?? []).map((avatar) => [avatar.id, avatar]));
  const bodies = avatars.map((avatar) => {
    const file = byId.get(avatar)?.levels?.low;
    if (!file?.file || !/^[0-9a-f]{64}$/.test(file.sha256 ?? '')) throw new Error(`index.json has no low level of ${avatar}`);
    return { file: file.file, sha256: file.sha256, target: `${avatar}.low.glb` };
  });
  const sets = ['female', 'male'].map((skeleton) => {
    const file = (index.animations?.files ?? []).find((entry) => entry.skeleton === skeleton);
    if (!file?.file || !/^[0-9a-f]{64}$/.test(file.sha256 ?? '')) throw new Error(`index.json has no ${skeleton} clip set`);
    return { file: file.file, sha256: file.sha256, target: `animations/rocketbox-anims-${skeleton}.glb` };
  });
  return [
    { archive: archive('low'), files: bodies },
    { archive: archive('animations'), files: sets },
  ];
}
