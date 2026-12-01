import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

import { adminToken, localUrl } from './environment.ts';
import { fail } from './output.ts';

const secondMs = 1000;
const serverTimeoutSeconds = 120;

/** A binary of this project, by absolute path: never whatever is first on the PATH. */
export const bin = (name: string): string => resolve('node_modules', '.bin', name);

export function run(name: string, args: string[], cwd = '.'): void {
  const result = spawnSync(bin(name), args, { cwd, stdio: 'inherit' });

  if (result.status !== 0) {
    fail(`${name} ${args.join(' ')} failed.`);
  }
}

export const start = (
  name: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): ChildProcess => spawn(bin(name), args, { stdio: 'inherit', ...options });

/** Runs directus-sync against the Directus of this environment. */
export function sync(args: string[], url = localUrl()): Promise<void> {
  return new Promise((done, reject) => {
    const child = start('directus-sync', [
      ...args,
      '--directus-url',
      url,
      '--directus-token',
      adminToken(),
    ]);

    child.on('exit', (code) =>
      code === 0
        ? done()
        : reject(new Error(`directus-sync ${args.join(' ')} failed (exit ${code}).`)),
    );
  });
}

export async function waitForServer(): Promise<void> {
  const url = `${localUrl()}/server/health`;

  for (let second = 0; second < serverTimeoutSeconds; second++) {
    if (await answers(url)) {
      return;
    }

    await new Promise((wake) => setTimeout(wake, secondMs));
  }

  fail(`Directus did not answer on ${localUrl()} within ${serverTimeoutSeconds} seconds.`);
}

/** Whether a Directus already answers on this machine's port. */
export const isRunning = (): Promise<boolean> => answers(`${localUrl()}/server/health`);

async function answers(url: string): Promise<boolean> {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}
