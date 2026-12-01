import { describe, expect, it } from 'vitest';

import { checkCommit, type StagedState } from './migration-guard.ts';

const schemaChange = { status: 'A', path: 'directus-config/snapshot/fields/articles/title.json' };
const migration = (fingerprint: string, body = ''): string =>
  `// schema: ${fingerprint}\nexport async function up() {${body}}\n`;

const state = (overrides: Partial<StagedState>): StagedState => ({
  changes: [],
  fingerprint: 'f1',
  addedMigrations: new Map(),
  ...overrides,
});

describe('checkCommit when the schema changes', () => {
  it('should allow the commit when the schema changes with its migration', () => {
    // Arrange
    const staged = state({
      changes: [schemaChange, { status: 'A', path: 'migrations/20261201090000-articles.mjs' }],
      addedMigrations: new Map([['migrations/20261201090000-articles.mjs', migration('f1')]]),
    });

    // Act
    const problems = checkCommit(staged);

    // Assert
    expect(problems).toEqual([]);
  });

  it('should block the commit when the schema changes without a migration', () => {
    // Arrange
    const staged = state({ changes: [schemaChange] });

    // Act
    const problems = checkCommit(staged);

    // Assert
    expect(problems).toEqual([expect.stringContaining('no migration comes with it')]);
  });
});

describe('checkCommit when the migration is not ready', () => {
  it('should block the commit when the migration was drafted for another schema', () => {
    // Arrange
    const staged = state({
      changes: [schemaChange, { status: 'A', path: 'migrations/20261201090000-articles.mjs' }],
      addedMigrations: new Map([['migrations/20261201090000-articles.mjs', migration('old')]]),
    });

    // Act
    const problems = checkCommit(staged);

    // Assert
    expect(problems).toEqual([expect.stringContaining('changed after')]);
  });

  it('should block the commit when a decision is still open', () => {
    // Arrange
    const staged = state({
      changes: [schemaChange, { status: 'A', path: 'migrations/20261201090000-articles.mjs' }],
      addedMigrations: new Map([
        [
          'migrations/20261201090000-articles.mjs',
          migration('f1', '\n  // DECIDE articles.headline is removed\n'),
        ],
      ]),
    });

    // Act
    const problems = checkCommit(staged);

    // Assert
    expect(problems).toEqual([
      expect.stringContaining('decision to take: articles.headline is removed'),
    ]);
  });
});

describe('checkCommit when migrations change', () => {
  it('should block the commit when a committed migration is edited', () => {
    // Arrange
    const staged = state({
      changes: [{ status: 'M', path: 'migrations/20261101090000-articles.mjs' }],
    });

    // Act
    const problems = checkCommit(staged);

    // Assert
    expect(problems).toEqual([expect.stringContaining('never changes')]);
  });

  it('should ignore a Directus upgrade when only the snapshot info changes', () => {
    // Arrange
    const staged = state({
      changes: [{ status: 'M', path: 'directus-config/snapshot/info.json' }],
    });

    // Act
    const problems = checkCommit(staged);

    // Assert
    expect(problems).toEqual([]);
  });
});
