import { describe, expect, it } from 'vitest';

import { decisionMarker, draftMigration } from './migration-draft.ts';
import { migrationFileName } from './migration-guard.ts';
import { schemaChanges } from './schema-changes.ts';
import type { SnapshotFiles } from './snapshot.ts';

const collection = (name: string): [string, string] => [
  `directus-config/snapshot/collections/${name}.json`,
  JSON.stringify({ collection: name }),
];
const field = (name: string, key: string, type = 'string'): [string, string] => [
  `directus-config/snapshot/fields/${name}/${key}.json`,
  JSON.stringify({ collection: name, field: key, type }),
];
const snapshot = (...files: Array<[string, string]>): SnapshotFiles => new Map(files);

describe('schemaChanges', () => {
  it('should list added and removed fields when a field is replaced', () => {
    // Arrange
    const before = snapshot(collection('articles'), field('articles', 'headline'));
    const after = snapshot(collection('articles'), field('articles', 'title'));

    // Act
    const changes = schemaChanges(before, after);

    // Assert
    expect(changes.addedFields).toEqual([
      { collection: 'articles', field: 'title', type: 'string' },
    ]);
    expect(changes.removedFields).toEqual([
      { collection: 'articles', field: 'headline', type: 'string' },
    ]);
  });

  it('should report a type change when the same field changes type', () => {
    // Arrange
    const before = snapshot(collection('articles'), field('articles', 'views', 'integer'));
    const after = snapshot(collection('articles'), field('articles', 'views', 'bigInteger'));

    // Act
    const changes = schemaChanges(before, after);

    // Assert
    expect(changes.retypedFields).toHaveLength(1);
    expect(changes.addedFields).toEqual([]);
  });
});

describe('draftMigration', () => {
  it('should need no decision when the change only adds', () => {
    // Arrange
    const changes = schemaChanges(
      snapshot(),
      snapshot(collection('articles'), field('articles', 'title')),
    );

    // Act
    const draft = draftMigration(changes, 'abc');

    // Assert
    expect(draft).toContain('// schema: abc');
    expect(draft).not.toContain(decisionMarker);
  });
});

describe('draftMigration when a field looks renamed', () => {
  it('should offer to keep the values when a removed field looks renamed', () => {
    // Arrange
    const changes = schemaChanges(
      snapshot(collection('articles'), field('articles', 'headline')),
      snapshot(collection('articles'), field('articles', 'title')),
    );

    // Act
    const draft = draftMigration(changes, 'abc');

    // Assert
    expect(draft).toContain(`// ${decisionMarker} articles.headline was removed and title added`);
    expect(draft).toContain("table.renameColumn('headline', 'title')");
  });
});

describe('draftMigration when values would be lost', () => {
  it('should ask what to do with the values when a field is removed', () => {
    // Arrange
    const changes = schemaChanges(
      snapshot(
        collection('articles'),
        field('articles', 'headline'),
        field('articles', 'body', 'text'),
      ),
      snapshot(collection('articles'), field('articles', 'body', 'text')),
    );

    // Act
    const draft = draftMigration(changes, 'abc');

    // Assert
    expect(draft).toContain(`// ${decisionMarker} articles.headline (string) is removed`);
  });
});

describe('migrationFileName', () => {
  it('should start with a UTC timestamp when it names a migration', () => {
    // Arrange
    const now = new Date('2026-12-01T09:05:07Z');

    // Act
    const name = migrationFileName('Articles title', now);

    // Assert
    expect(name).toBe('20261201090507-articles-title.mjs');
  });
});
