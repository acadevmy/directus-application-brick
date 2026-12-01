import { decisionMarker } from './migration-draft.ts';
import { snapshotDir } from './snapshot.ts';

export const migrationsDir = 'migrations';

const timestampLength = 14;
const slugLength = 50;

/** A staged change, as `git diff --cached --name-status` lists it. */
export interface StagedChange {
  status: string;
  path: string;
}

export interface StagedState {
  changes: StagedChange[];
  /** Fingerprint of the staged schema files. */
  fingerprint: string;
  /** Staged content of the migrations added by this commit. */
  addedMigrations: Map<string, string>;
}

const isMigration = (path: string): boolean =>
  path.startsWith(`${migrationsDir}/`) && /\.[cm]?js$/.test(path);
const isSchema = (path: string): boolean =>
  path.startsWith(`${snapshotDir}/`) && !path.endsWith('/info.json');
const stampOf = (content: string): string | null =>
  /^\/\/ schema: (\w+)$/m.exec(content)?.[1] ?? null;

/** Why the commit cannot go through; empty when it can. */
export function checkCommit(state: StagedState): string[] {
  return [...editedMigrations(state), ...openDecisions(state), ...missingMigration(state)];
}

function editedMigrations({ changes }: StagedState): string[] {
  return changes
    .filter(({ status, path }) => isMigration(path) && status !== 'A')
    .map(
      ({ path }) =>
        `${path} was already committed: a database may have run it, so it never changes. Add a new migration instead.`,
    );
}

function openDecisions({ addedMigrations }: StagedState): string[] {
  const marker = `// ${decisionMarker} `;

  return [...addedMigrations].flatMap(([path, content]) =>
    content
      .split('\n')
      .filter((line) => line.includes(marker))
      .map((line) => `${path} has a decision to take: ${line.replace(marker, '').trim()}`),
  );
}

function missingMigration({ changes, fingerprint, addedMigrations }: StagedState): string[] {
  if (!changes.some(({ path }) => isSchema(path))) {
    return [];
  }

  const stamped = [...addedMigrations].filter(([, content]) => stampOf(content) !== null);

  if (stamped.some(([, content]) => stampOf(content) === fingerprint)) {
    return [];
  }

  if (stamped.length > 0) {
    const paths = stamped.map(([path]) => path).join(', ');

    return [
      `The schema changed after ${paths} was drafted: run \`pnpm schema:export\` again (or \`pnpm migration:new <name>\`) and stage the result.`,
    ];
  }

  return [
    'The schema changes but no migration comes with it: run `pnpm schema:export` (or `pnpm migration:new <name>`), review the draft and stage it.',
  ];
}

/** A migration file name Directus orders after its own: `<UTC timestamp>-<name>.mjs`. */
export function migrationFileName(name: string, now = new Date()): string {
  const stamp = now.toISOString().replaceAll(/\D/g, '').slice(0, timestampLength);
  const slug = name
    .toLowerCase()
    .replaceAll(/[^\da-z]+/g, '-')
    .replaceAll(/^-|-$/g, '')
    .slice(0, slugLength);

  return `${stamp}-${slug || 'change'}.mjs`;
}
