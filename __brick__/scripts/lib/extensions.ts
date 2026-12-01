import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { run, start } from './processes.ts';

/** The extension folders of `extensions/` that have sources to build. */
export function extensionDirs(): string[] {
  if (!existsSync('extensions')) {
    return [];
  }

  return readdirSync('extensions', { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join('extensions', entry.name, 'src')))
    .map((entry) => join('extensions', entry.name));
}

export function buildExtensions({ onlyMissing }: { onlyMissing: boolean }): void {
  for (const dir of extensionDirs()) {
    if (!onlyMissing || !existsSync(join(dir, 'dist'))) {
      run('directus-extension', ['build'], dir);
    }
  }
}

export const watchExtensions = (): Array<ReturnType<typeof start>> =>
  extensionDirs().map((dir) =>
    start('directus-extension', ['build', '--watch', '--no-minify'], { cwd: dir }),
  );
