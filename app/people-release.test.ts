import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ALL_BODIES } from '../components/room-organizer/lib/person-measures';
import { ReleaseError, download, releaseFiles, sha256, unzipEntries, verify, withTemporaryFolders } from '../scripts/people-release.mjs';

// The people files are built from a published rocketbox-threejs release (#1213).

const ASSETS = join(__dirname, '../components/room-organizer/assets');

/** A zip archive of the given files, the first stored, the rest deflated; `claims` overrides an entry's stated size. */
function zip(files: Record<string, string>, claims: Record<string, number> = {}): Buffer {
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
    local.writeUInt32LE(claims[name] ?? raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(claims[name] ?? raw.length, 24);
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

  it('never inflates an entry past the size the archive states', () => {
    const archive = zip({ 'LICENSE.md': 'mit', 'bomb.glb': '0'.repeat(1_000_000) }, { 'bomb.glb': 10 });
    expect(() => unzipEntries(archive, ['bomb.glb'])).toThrow(new ReleaseError('bomb.glb: doesn’t inflate to its stated 10 bytes'));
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

describe('download', () => {
  it('fetches the bytes', async () => {
    const fetchFn = async () => new Response('bytes');
    expect((await download('https://example.org/a.zip', { fetchFn })).toString()).toBe('bytes');
  });

  it('says in one line when the network is down, an answer fails or takes too long', async () => {
    const offline = async () => {
      throw new TypeError('fetch failed', { cause: Object.assign(new Error('getaddrinfo ENOTFOUND github.com'), { code: 'ENOTFOUND' }) });
    };
    await expect(download('https://example.org/a.zip', { fetchFn: offline })).rejects.toThrow(
      new ReleaseError('Couldn’t download https://example.org/a.zip: offline? (ENOTFOUND)'),
    );
    const missing = async () => new Response('gone', { status: 404 });
    await expect(download('https://example.org/a.zip', { fetchFn: missing })).rejects.toThrow(new ReleaseError('Couldn’t download https://example.org/a.zip: HTTP 404'));
    const stalled = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)));
    await expect(download('https://example.org/a.zip', { fetchFn: stalled, timeoutMs: 20 })).rejects.toThrow(
      new ReleaseError('Couldn’t download https://example.org/a.zip: no answer in 0.02 s'),
    );
  });

  it('marks a wrong checksum as a refusal, not a crash', () => {
    expect(() => verify('avatar', Buffer.from('a'), sha256('b'))).toThrow(ReleaseError);
  });
});

describe('withTemporaryFolders', () => {
  it('removes every folder it made, when the work fails too', async () => {
    const made: string[] = [];
    await expect(
      withTemporaryFolders(async (folder) => {
        made.push(await folder('people-release-'), await folder('people-check-'));
        throw new Error('build failed');
      }),
    ).rejects.toThrow('build failed');
    expect(made).toHaveLength(2);
    for (const dir of made) expect(existsSync(dir)).toBe(false);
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

  it('takes the sharp bodies from the mid archive when asked (#1208)', () => {
    const withMid = {
      ...index,
      archives: { ...index.archives, mid: { file: 'mid.zip', sha256: hash } },
      avatars: [{ id: 'Female_Adult_01', levels: { ...index.avatars[0]!.levels, mid: { file: 'Female_Adult_01.mid.glb', sha256: hash } } }],
    };
    expect(releaseFiles(withMid, ['Female_Adult_01'], ['low', 'mid']).map(({ archive, files }) => [archive.file, files.map((file) => file.target)])).toEqual([
      ['low.zip', ['Female_Adult_01.low.glb']],
      ['mid.zip', ['Female_Adult_01.mid.glb']],
      ['anims.zip', ['animations/rocketbox-anims-female.glb', 'animations/rocketbox-anims-male.glb']],
    ]);
    expect(() => releaseFiles(index, ['Female_Adult_01'], ['low', 'mid'])).toThrow(/no mid archive/);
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
    const sharp = ['female', 'male', 'female2', 'male2', 'female3', 'male3', 'female4', 'male4'].map((body) => `people-rb-sharp-${body}.glb`);
    expect(Object.keys(record.files).sort()).toEqual(['people-rb-children.glb', 'people-rb-clips.glb', 'people-rb-more.glb', 'people-rb-work.glb', 'people-rb.glb', ...sharp].sort());
    for (const [file, hash] of Object.entries(record.files)) expect(sha256(readFileSync(join(ASSETS, file))), file).toBe(hash);
  });

  it('credit every avatar they hold, in the assets README and the third-party notices (#1207)', () => {
    const readme = readFileSync(join(ASSETS, 'README.md'), 'utf8');
    const notices = readFileSync(join(__dirname, '../scripts/third-party-notices.mjs'), 'utf8');
    const build = readFileSync(join(__dirname, '../scripts/build-people-rocketbox.mjs'), 'utf8');
    for (const { name, avatar, skeleton, child } of ALL_BODIES) {
      // A child's rig is its own; it plays its gender's set (#1197).
      expect(readme, avatar).toContain(`| \`${name}\` | \`${avatar}\` | ${child ? `its own (plays ${skeleton})` : skeleton} |`);
      expect(notices, avatar).toContain(avatar);
      expect(build, avatar).toContain(`body: '${name}', avatar: '${avatar}', skeleton: '${skeleton}'${child ? ', child: true' : ''}`);
    }
  });

  it('name that release in the assets README', () => {
    expect(readFileSync(join(ASSETS, 'README.md'), 'utf8')).toContain(`rocketbox-threejs ${record.release}`);
  });
});
