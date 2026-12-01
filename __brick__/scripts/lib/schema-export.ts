import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { draftMigration, emptyMigration } from './migration-draft.ts';
import { migrationFileName, migrationsDir } from './migration-guard.ts';
import { say } from './output.ts';
import { sync } from './processes.ts';
import { describe, isEmpty, schemaChanges, suggestName } from './schema-changes.ts';
import { fingerprint, git, readCommittedSnapshot, readWorkingSnapshot } from './snapshot.ts';
import { schemaTypes } from './types.ts';

/** The migration drafted by the last export, while it is uncommitted: exporting again redrafts it. */
const draftRecord = 'database/.migration-draft.json';

interface Draft {
  path: string;
  drafted: string;
}

/** From the local Directus into git: schema, configuration, a migration draft and the types. */
export async function exportSchema(): Promise<void> {
  await sync(['pull']);
  const after = readWorkingSnapshot();

  writeFileSync('types/schema.ts', schemaTypes(after));
  const changes = schemaChanges(readCommittedSnapshot(), after);

  if (isEmpty(changes)) {
    say('The schema matches the last commit: no migration needed.');

    return;
  }

  const pending = pendingDraft();
  const schema = fingerprint(after);

  if (pending && readFileSync(pending.path, 'utf8') !== pending.drafted) {
    say(`The schema changed again, but ${pending.path} was edited by hand.`);
    say(
      `Set its \`schema:\` line to ${schema} and cover these changes, or delete it and export again:`,
    );
  } else {
    const path = pending?.path ?? join(migrationsDir, migrationFileName(suggestName(changes)));
    const drafted = draftMigration(changes, schema);

    writeFileSync(path, drafted);
    mkdirSync('database', { recursive: true });
    writeFileSync(draftRecord, JSON.stringify({ path, drafted } satisfies Draft));
    say(`Drafted ${path} for:`);
  }

  for (const line of describe(changes)) {
    say(`  ${line}`);
  }
}

function pendingDraft(): Draft | null {
  if (!existsSync(draftRecord)) {
    return null;
  }

  const draft = JSON.parse(readFileSync(draftRecord, 'utf8')) as Draft;
  const committed = git('.', ['ls-files', '--', draft.path]).trim() !== '';

  return existsSync(draft.path) && !committed ? draft : null;
}

export function newMigration(name: string | undefined): void {
  if (!name) {
    say('Usage: pnpm migration:new <what it does>');
    process.exit(1);
  }

  const path = join(migrationsDir, migrationFileName(name));

  writeFileSync(path, emptyMigration(fingerprint(readWorkingSnapshot())));
  say(`Created ${path}`);
}
