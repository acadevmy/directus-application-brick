import { type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';

import { environment, localUrl, seededEnvironments } from './environment.ts';
import { buildExtensions, watchExtensions } from './extensions.ts';
import { describeError, fail, say, warn } from './output.ts';
import { isRunning, run, start, sync, waitForServer } from './processes.ts';

const exitOnInterrupt = 130;
const exitOnTerminate = 143;

/**
 * Starts Directus the same way everywhere: migrations (`directus bootstrap`),
 * then the schema and configuration of directus-config/, then the sample
 * data in the seeded environments. `watch` rebuilds and reloads extensions.
 */
export async function up({ watch }: { watch: boolean }): Promise<void> {
  if (!process.env.KEY) {
    fail(`No environment for "${environment}": run it through \`pnpm dev\` or \`pnpm start\`.`);
  }

  // Another Directus on the same port would answer in place of this one.
  if (await isRunning()) {
    fail(
      `Something already answers on ${localUrl()}: stop the other Directus, or change {{applicationName.constantCase()}}_PORT in the vault.`,
    );
  }

  mkdirSync('database', { recursive: true });
  // The image ships the extensions built; in development they follow every change.
  buildExtensions({ onlyMissing: !watch });
  const children = watch ? watchExtensions() : [];

  run('directus', ['bootstrap']);
  children.push(
    start('directus', ['start'], {
      env: { ...process.env, EXTENSIONS_AUTO_RELOAD: String(watch) },
    }),
  );
  stopTogether(children);
  await waitForServer();

  try {
    await apply();
  } catch (error) {
    warn(describeError(error));

    // In development the server stays up to fix the problem; a deploy stops.
    if (!watch) {
      stop(children, 1);
    }
  }
}

async function apply(): Promise<void> {
  await sync(['push']);

  if (seededEnvironments.includes(environment) && hasSeed()) {
    await sync(['seed', 'push']);
  }

  say(`\nDirectus is ready at ${localUrl()} (${environment}).`);
}

const hasSeed = (): boolean =>
  existsSync('directus-config/seed') &&
  readdirSync('directus-config/seed').some((file) => file.endsWith('.json'));

function stopTogether(children: ChildProcess[]): void {
  const server = children[children.length - 1];

  process.on('SIGINT', () => stop(children, exitOnInterrupt));
  process.on('SIGTERM', () => stop(children, exitOnTerminate));
  server?.on('exit', (code) => stop(children, code ?? 1));
}

function stop(children: ChildProcess[], code: number): never {
  for (const child of children) {
    child.kill('SIGTERM');
  }

  process.exit(code);
}
