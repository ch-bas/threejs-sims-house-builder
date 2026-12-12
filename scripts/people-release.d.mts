export function sha256(bytes: string | Uint8Array): string;

export function unzipEntries(zip: Buffer, names: readonly string[]): Map<string, Buffer>;

export function verify(what: string, bytes: Uint8Array, expected: string): void;

export interface ReleaseFile {
  file: string;
  sha256: string;
  target: string;
}

export function releaseFiles(index: unknown, avatars: readonly string[]): Array<{ archive: { file: string; sha256: string }; files: ReleaseFile[] }>;
