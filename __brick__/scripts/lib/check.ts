import { checkCommit, migrationsDir, type StagedChange } from './migration-guard.ts';
import { warn } from './output.ts';
import { git, stagedFingerprint } from './snapshot.ts';

/** The pre-commit rule: a schema change travels with its migration. */
export function check(): void {
  const changes: StagedChange[] = git('.', [
    'diff',
    '--cached',
    '--name-status',
    '--no-renames',
    '--relative',
  ])
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [status, path] = line.split('\t');

      return { status: status[0], path };
    });
  const addedMigrations = new Map(
    changes
      .filter(({ status, path }) => status === 'A' && path.startsWith(`${migrationsDir}/`))
      .map(({ path }) => [path, git('.', ['show', `:./${path}`])]),
  );
  const problems = checkCommit({ changes, fingerprint: stagedFingerprint(), addedMigrations });

  if (problems.length === 0) {
    return;
  }

  warn(`\n${process.env.npm_package_name ?? 'directus'}: the commit is blocked.\n`);

  for (const problem of problems) {
    warn(`  • ${problem}`);
  }

  warn('\nSee "Schema and migrations" in the README.\n');
  process.exit(1);
}
