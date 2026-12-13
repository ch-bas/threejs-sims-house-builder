// The checks of a rocketbox-threejs release, for scripts/build-people-rocketbox.mjs
// (#1213): SHA-256, the named entries of a zip archive, downloads with a
// time limit and temporary folders that never outlive the build. Kept apart
// so the unit suite can run them (app/people-release.test.ts).
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

/** A release the build won't take, or can't fetch: told in one line, never as a crash. */
export class ReleaseError extends Error {}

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
  if (end < 0) throw new ReleaseError('not a zip archive');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const found = new Map();
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new ReleaseError('broken zip directory');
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
    if (zip.readUInt32LE(local) !== 0x04034b50) throw new ReleaseError(`${name}: broken zip entry`);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + packed);
    if (method !== 0 && method !== 8) throw new ReleaseError(`${name}: unsupported zip method ${method}`);
    // Never past the stated size: a forged entry can't inflate without bound.
    let bytes;
    try {
      bytes = method === 0 ? Buffer.from(data) : inflateRawSync(data, { maxOutputLength: Math.max(1, size) });
    } catch {
      throw new ReleaseError(`${name}: doesn’t inflate to its stated ${size} bytes`);
    }
    if (bytes.length !== size) throw new ReleaseError(`${name}: ${bytes.length} bytes, the archive says ${size}`);
    found.set(name, bytes);
  }
  for (const name of wanted) if (!found.has(name)) throw new ReleaseError(`${name} is not in the archive`);
  return found;
}

export function verify(what, bytes, expected) {
  const actual = sha256(bytes);
  if (actual !== expected) throw new ReleaseError(`${what}: SHA-256 ${actual}, expected ${expected}`);
}


/**
 * What a build takes from a release, from its index.json: for each of
 * `levels` (the low one, and the mid one for the sharp bodies, #1208) its
 * archive with each avatar's `<avatar>.<level>.glb`, and the animations archive
 * with each skeleton's clip set, each with the SHA-256 the index gives it,
 * and where it goes in a folder laid out as a checkout's out/. Throws on
 * anything the index lacks.
 */
export function releaseFiles(index, avatars, levels = ['low']) {
  const archive = (level) => {
    const entry = index.archives?.[level];
    if (!entry?.file || !/^[0-9a-f]{64}$/.test(entry.sha256 ?? '')) throw new ReleaseError(`index.json lists no ${level} archive`);
    return { file: entry.file, sha256: entry.sha256 };
  };
  const byId = new Map((index.avatars ?? []).map((avatar) => [avatar.id, avatar]));
  const bodies = (level) =>
    avatars.map((avatar) => {
      const file = byId.get(avatar)?.levels?.[level];
      if (!file?.file || !/^[0-9a-f]{64}$/.test(file.sha256 ?? '')) throw new ReleaseError(`index.json has no ${level} level of ${avatar}`);
      return { file: file.file, sha256: file.sha256, target: `${avatar}.${level}.glb` };
    });
  const sets = ['female', 'male'].map((skeleton) => {
    const file = (index.animations?.files ?? []).find((entry) => entry.skeleton === skeleton);
    if (!file?.file || !/^[0-9a-f]{64}$/.test(file.sha256 ?? '')) throw new ReleaseError(`index.json has no ${skeleton} clip set`);
    return { file: file.file, sha256: file.sha256, target: `animations/rocketbox-anims-${skeleton}.glb` };
  });
  return [
    ...levels.map((level) => ({ archive: archive(level), files: bodies(level) })),
    { archive: archive('animations'), files: sets },
  ];
}

/** How long a download may take before the build gives up (ms). */
export const DOWNLOAD_TIMEOUT_MS = 10 * 60_000;

/**
 * A release asset's bytes (public: no token needed). Offline, a failed
 * answer or one that takes past `timeoutMs` is a ReleaseError, said in one line.
 */
export async function download(url, { fetchFn = fetch, timeoutMs = DOWNLOAD_TIMEOUT_MS } = {}) {
  let response;
  try {
    response = await fetchFn(url, { headers: { 'user-agent': 'people-build' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new ReleaseError(`Couldn’t download ${url}: HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof ReleaseError) throw error;
    if (error?.name === 'TimeoutError') throw new ReleaseError(`Couldn’t download ${url}: no answer in ${timeoutMs / 1000} s`);
    const code = error?.cause?.code ?? error?.code ?? error?.message ?? String(error);
    throw new ReleaseError(`Couldn’t download ${url}: offline? (${code})`);
  }
}

/**
 * Runs `work` with a maker of temporary folders (`folder(prefix)`), and
 * removes every folder it made when the work ends, failed or not.
 */
export async function withTemporaryFolders(work) {
  const made = [];
  try {
    return await work(async (prefix) => {
      const dir = await mkdtemp(path.join(tmpdir(), prefix));
      made.push(dir);
      return dir;
    });
  } finally {
    await Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true })));
  }
}
