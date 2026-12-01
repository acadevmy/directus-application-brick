import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';

import { adminToken, localUrl } from './environment.ts';
import { fail, say } from './output.ts';

const seedDir = 'directus-config/seed';
const jsonIndent = 2;

type Item = Record<string, unknown>;

/** The current content of the collections (all, or the ones named) as sample data for local and e2e. */
export async function exportData(names: string[]): Promise<void> {
  const collections =
    names.length > 0
      ? names
      : readdirSync('directus-config/snapshot/collections').map((file) =>
          file.replace(/\.json$/, ''),
        );

  mkdirSync(seedDir, { recursive: true });

  for (const [index, collection] of collections.entries()) {
    const items = await readItems(collection);
    const seed = {
      collection,
      meta: {
        insert_order: index + 1,
        create: true,
        update: true,
        delete: true,
        preserve_ids: true,
      },
      // The id is the sync id: rows keep their ids, so relations between seeds hold.
      data: items.map(({ id, ...item }) => ({ _sync_id: String(id), ...item })),
    };

    writeFileSync(`${seedDir}/${collection}.json`, `${JSON.stringify(seed, null, jsonIndent)}\n`);
    say(`${collection}: ${items.length} items`);
  }
}

async function readItems(collection: string): Promise<Item[]> {
  const response = await fetch(`${localUrl()}/items/${collection}?limit=-1`, {
    headers: { authorization: `Bearer ${adminToken()}` },
  });

  if (!response.ok) {
    fail(`Cannot read ${collection}: ${response.status} ${await response.text()}`);
  }

  const { data } = (await response.json()) as { data: Item[] | Item };

  return Array.isArray(data) ? data : [data];
}
