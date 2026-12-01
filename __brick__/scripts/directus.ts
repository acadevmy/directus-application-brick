// Runs this Directus the same way on every machine and in the container:
// migrations, then the schema and configuration of directus-config/, then
// the sample data where it belongs. `node scripts/directus.ts <command>`.
import { check } from './lib/check.ts';
import { publicUrl } from './lib/environment.ts';
import { buildExtensions } from './lib/extensions.ts';
import { fail } from './lib/output.ts';
import { sync } from './lib/processes.ts';
import { exportSchema, newMigration } from './lib/schema-export.ts';
import { exportData } from './lib/seed.ts';
import { up } from './lib/start.ts';

const commands: Record<string, (args: string[]) => Promise<void> | void> = {
  dev: () => up({ watch: true }),
  start: () => up({ watch: false }),
  build: () => buildExtensions({ onlyMissing: false }),
  'schema:export': exportSchema,
  'schema:diff': () => sync(['diff'], publicUrl()),
  'migration:new': ([name]) => newMigration(name),
  check,
  'data:export': exportData,
};

const scriptArguments = 2;
const [command = 'dev', ...args] = process.argv.slice(scriptArguments);
const action =
  commands[command] ??
  fail(`Unknown command "${command}". Commands: ${Object.keys(commands).join(', ')}.`);

await action(args);
