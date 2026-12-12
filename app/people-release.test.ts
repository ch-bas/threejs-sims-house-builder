import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { releaseFiles, sha256, unzipEntries, verify } from '../scripts/people-release.mjs';

// The people files are built from a published rocketbox-threejs release (#1213).

const ASSETS = join(__dirname, '../components/room-organizer/assets');

/** A zip archive of the given files, the first stored, the rest deflated. */
function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  Object.entries(files).forEach(([name, text], i) => {
    const raw = Buffer.from(text);
    const method = i === 0 ? 0 : 8;
    const data = method === 0 ? raw : deflateRawSync(raw);
    const nameBytes = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  });
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

describe('unzipEntries', () => {
  it('reads only the named entries, stored or deflated', () => {
    const archive = zip({ 'LICENSE.md': 'mit', 'Female_Adult_01.low.glb': 'glb'.repeat(100), '../evil': 'x' });
    const found = unzipEntries(archive, ['Female_Adult_01.low.glb', 'LICENSE.md']);
    expect([...found.keys()].sort()).toEqual(['Female_Adult_01.low.glb', 'LICENSE.md']);
    expect(found.get('Female_Adult_01.low.glb')?.toString()).toBe('glb'.repeat(100));
    expect(found.get('LICENSE.md')?.toString()).toBe('mit');
  });

  it('refuses a missing entry and anything that is not a zip', () => {
    expect(() => unzipEntries(zip({ a: 'a' }), ['b'])).toThrow(/b is not in the archive/);
    expect(() => unzipEntries(Buffer.from('not a zip at all, not even close'), ['a'])).toThrow(/not a zip/);
  });
});

describe('verify', () => {
  it('stops the build on a wrong checksum', () => {
    const bytes = Buffer.from('avatar');
    expect(() => verify('avatar', bytes, sha256(bytes))).not.toThrow();
    expect(() => verify('avatar', bytes, sha256('another avatar'))).toThrow(/avatar: SHA-256 .* expected/);
  });
});

describe('releaseFiles', () => {
  const hash = sha256('x');
  const index = {
    archives: { low: { file: 'low.zip', sha256: hash }, animations: { file: 'anims.zip', sha256: hash } },
    avatars: [{ id: 'Female_Adult_01', levels: { low: { file: 'Female_Adult_01.low.glb', sha256: hash } } }],
    animations: { files: [{ file: 'f.glb', skeleton: 'female', sha256: hash }, { file: 'm.glb', skeleton: 'male', sha256: hash }] },
  };

  it('takes each avatar from the low archive and both clip sets from the animations archive, with their hashes', () => {
    expect(releaseFiles(index, ['Female_Adult_01'])).toEqual([
      { archive: { file: 'low.zip', sha256: hash }, files: [{ file: 'Female_Adult_01.low.glb', sha256: hash, target: 'Female_Adult_01.low.glb' }] },
      {
        archive: { file: 'anims.zip', sha256: hash },
        files: [
          { file: 'f.glb', sha256: hash, target: 'animations/rocketbox-anims-female.glb' },
          { file: 'm.glb', sha256: hash, target: 'animations/rocketbox-anims-male.glb' },
        ],
      },
    ]);
  });

  it('refuses an index without a file or a hash it needs', () => {
    expect(() => releaseFiles(index, ['Male_Adult_01'])).toThrow(/no low level of Male_Adult_01/);
    expect(() => releaseFiles({ ...index, archives: { low: index.archives.low } }, ['Female_Adult_01'])).toThrow(/no animations archive/);
    expect(() => releaseFiles({ ...index, animations: { files: [] } }, ['Female_Adult_01'])).toThrow(/no female clip set/);
  });
});

describe('the committed people files', () => {
  const record = JSON.parse(readFileSync(join(ASSETS, 'people-source.json'), 'utf8')) as {
    release: string;
    files: Record<string, string>;
  };

  it('are the ones the recorded avatar release built', () => {
    expect(Object.keys(record.files).sort()).toEqual(['people-rb-clips.glb', 'people-rb-more.glb', 'people-rb.glb']);
    for (const [file, hash] of Object.entries(record.files)) expect(sha256(readFileSync(join(ASSETS, file))), file).toBe(hash);
  });

  it('name that release in the assets README', () => {
    expect(readFileSync(join(ASSETS, 'README.md'), 'utf8')).toContain(`rocketbox-threejs ${record.release}`);
  });
});
