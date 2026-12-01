import { join, resolve } from 'node:path';

import { config } from 'dotenv';

import { fail } from './output.ts';

const directusDefaultPort = 8055;

/** Prefix of this application's variables in the workspace `.env` files, removed for Directus. */
const prefix = '{{applicationName.constantCase()}}_';

/** The environment Directus runs with: `development` unless DEVMY_ENV says otherwise. */
export const environment = process.env.DEVMY_ENV ?? 'development';

/** Environments that start from the sample data in directus-config/seed. */
export const seededEnvironments = ['development', 'ci'];

/**
 * Loads the workspace environment, like the other applications: the `.env`
 * files pulled from dotenv-vault at the root, or `.env.vault` when DOTENV_KEY
 * is set (CI, the container). Directus reads its own names, so this
 * application's prefix is removed; a value already set wins.
 */
function loadEnvironment(): void {
  const dir = process.env.ENV_DIR ?? resolve('..', '..');
  const file =
    process.env.DOTENV_KEY || environment === 'development' ? '.env' : `.env.${environment}`;

  config({ path: join(dir, file), quiet: true });

  for (const [key, value] of Object.entries(process.env)) {
    const name = key.slice(prefix.length);

    if (key.startsWith(prefix) && typeof value === 'string' && !(name in process.env)) {
      process.env[name] = value;
    }
  }
}

loadEnvironment();

/** The Directus this machine runs: the scripts start it and talk to it here. */
export const localUrl = (): string => `http://localhost:${process.env.PORT ?? directusDefaultPort}`;

/** The Directus of the environment as the world sees it, for `schema:diff` against staging or production. */
export const publicUrl = (): string => process.env.PUBLIC_URL || localUrl();

export const adminToken = (): string =>
  process.env.ADMIN_TOKEN ||
  fail(`${prefix}ADMIN_TOKEN is not set for "${environment}": pull it with dotenv-vault.`);
