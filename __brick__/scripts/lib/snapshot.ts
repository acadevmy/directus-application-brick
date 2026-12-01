import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Where directus-sync keeps the schema: one file per collection, field and relation. */
export const snapshotDir = 'directus-config/snapshot';

/** Path (relative to the project) → file content. */
export type SnapshotFiles = Map<string, string>;

const fingerprintLength = 16;

/** Directus version and vendor: an upgrade changes it, the data model does not. */
const isSchemaFile = (path: string): boolean =>
  path.startsWith(`${snapshotDir}/`) &&
  path.endsWith('.json') &&
  path !== `${snapshotDir}/info.json`;

export const git = (root: string, args: string[]): string =>
  // eslint-disable-next-line sonarjs/no-os-command-from-path -- the git of the developer, like the hook that runs this
  execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

/** The snapshot as it is on disk. */
export function readWorkingSnapshot(root = '.'): SnapshotFiles {
  const files: SnapshotFiles = new Map();

  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const key = relative(root, path).split('\\').join('/');

      if (entry.isDirectory()) {
        walk(path);
      } else if (isSchemaFile(key)) {
        files.set(key, readFileSync(path, 'utf8'));
      }
    }
  };

  if (existsSync(join(root, snapshotDir))) {
    walk(join(root, snapshotDir));
  }

  return files;
}

/** The snapshot of the last commit; empty when there is none yet. */
export function readCommittedSnapshot(root = '.'): SnapshotFiles {
  const entries = treeEntries(root).filter(({ path }) => isSchemaFile(path));
  const blobs = readBlobs(
    root,
    entries.map(({ sha }) => sha),
  );

  return new Map(entries.map(({ path }, index) => [path, blobs[index]]));
}

function treeEntries(root: string): Array<{ sha: string; path: string }> {
  let listing = '';

  try {
    listing = git(root, ['ls-tree', '-r', 'HEAD', '--', snapshotDir]);
  } catch {
    // no commit yet
  }

  return listing
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');

      return { sha: meta.split(' ')[2], path };
    });
}

/**
 * Identifies a version of the schema from git's blob hashes, so the same
 * files give the same value on disk and in the index.
 */
export const fingerprint = (files: SnapshotFiles): string =>
  digest([...files].map(([path, content]) => [path, blobHash(content)]));

/** The fingerprint of the schema files staged for the next commit. */
export function stagedFingerprint(root = '.'): string {
  const entries = git(root, ['ls-files', '-s', '--', snapshotDir])
    .split('\n')
    .filter(Boolean)
    .map((line): [string, string] => {
      const [meta, path] = line.split('\t');

      return [path, meta.split(' ')[1]];
    })
    .filter(([path]) => isSchemaFile(path));

  return digest(entries);
}

const digest = (entries: Array<[string, string]>): string =>
  createHash('sha256')
    .update(
      entries
        .sort(([one], [other]) => one.localeCompare(other))
        .map(([path, hash]) => `${path} ${hash}\n`)
        .join(''),
    )
    .digest('hex')
    .slice(0, fingerprintLength);

function blobHash(content: string): string {
  const bytes = Buffer.from(content, 'utf8');

  // eslint-disable-next-line sonarjs/hashing -- git's own object id, not a security check
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

function readBlobs(root: string, shas: string[]): string[] {
  if (shas.length === 0) {
    return [];
  }

  // eslint-disable-next-line sonarjs/no-os-command-from-path -- the git of the developer, like the hook that runs this
  const out = execFileSync('git', ['cat-file', '--batch'], {
    cwd: root,
    input: `${shas.join('\n')}\n`,
  });
  let offset = 0;
  const separators = 2;

  return shas.map(() => {
    const headerEnd = out.indexOf('\n', offset);
    const size = Number(out.subarray(offset, headerEnd).toString().split(' ')[2]);
    const blob = out.subarray(headerEnd + 1, headerEnd + 1 + size).toString('utf8');

    offset = headerEnd + size + separators;

    return blob;
  });
}
