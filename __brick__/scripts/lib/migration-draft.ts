import { describe, type Field, type SchemaChanges } from './schema-changes.ts';

/** Marks a choice the developer has to make before committing; the pre-commit check refuses it. */
export const decisionMarker = 'DECIDE';

const quote = (value: string): string => `'${value.replaceAll("'", "\\'")}'`;

const header = (fingerprint: string, intro: string[]): string[] => [
  ...intro.map((line) => `// ${line}`),
  `// schema: ${fingerprint}`,
];

const footer = [
  '',
  '// Directus runs `down` only for `directus database migrate:down`.',
  'export async function down() {}',
  '',
];

/**
 * A migration for the change. Directus applies the schema after the
 * migrations, so values are moved here, before a field or collection is
 * dropped. Directus cannot rename fields or collections: a rename shows up
 * as a removal plus an addition, and the draft offers to keep the values.
 */
export function draftMigration(changes: SchemaChanges, fingerprint: string): string {
  const body = [
    ...renamedFields(changes).flatMap(([from, to]) => renameFieldBlock(from, to)),
    ...droppedFields(changes).flatMap(droppedFieldBlock),
    ...changes.retypedFields.flatMap(({ before, after }) => retypedFieldBlock(before, after)),
    ...changes.removedCollections.flatMap((name) =>
      droppedCollectionBlock(name, changes.addedCollections),
    ),
  ];

  return [
    ...header(fingerprint, [
      'Migration for the schema change below, drafted by `pnpm schema:export`.',
      'It runs before the schema is applied and once per database; on a new database',
      'the tables are not there yet, so every step checks before acting.',
    ]),
    '//',
    ...describe(changes).map((line) => `// ${line}`),
    '',
    "/** @param {import('knex').Knex} knex */",
    'export async function up(knex) {',
    ...(body.length > 0
      ? body.slice(0, body.length - 1)
      : ['  // Nothing to move: the change only adds to the schema.']),
    '}',
    ...footer,
  ].join('\n');
}

/** A hand-written data migration: `pnpm migration:new <name>`. */
export function emptyMigration(fingerprint: string): string {
  return [
    ...header(fingerprint, [
      'A data migration: runs once per database, before the schema is applied.',
    ]),
    '',
    "/** @param {import('knex').Knex} knex */",
    'export async function up(knex) {',
    '  // Tables may not exist yet on a new database: check with knex.schema.hasTable/hasColumn first.',
    '}',
    ...footer,
  ].join('\n');
}

/** Removed fields with exactly one added field of the same type in the same collection. */
function renamedFields(changes: SchemaChanges): Array<[Field, Field]> {
  const sameSlot = (one: Field, other: Field): boolean =>
    one.collection === other.collection && one.type === other.type;

  return changes.removedFields
    .filter((removed) => !changes.removedCollections.includes(removed.collection))
    .map(
      (removed) =>
        [removed, changes.addedFields.filter((added) => sameSlot(added, removed))] as const,
    )
    .filter(
      ([removed, added]) =>
        added.length === 1 &&
        changes.removedFields.filter((other) => sameSlot(other, removed)).length === 1,
    )
    .map(([removed, added]) => [removed, added[0]]);
}

function droppedFields(changes: SchemaChanges): Field[] {
  const renamed = new Set(renamedFields(changes).map(([from]) => from));

  return changes.removedFields.filter(
    (field) => !renamed.has(field) && !changes.removedCollections.includes(field.collection),
  );
}

function renameFieldBlock(from: Field, to: Field): string[] {
  const [table, old, now] = [from.collection, from.field, to.field].map(quote);

  return [
    `  // ${decisionMarker} ${from.collection}.${from.field} was removed and ${to.field} added with the same type (${from.type}).`,
    `  // If it is a rename, uncomment to keep the values; otherwise they are dropped. Then delete this ${decisionMarker} line.`,
    `  // if ((await knex.schema.hasColumn(${table}, ${old})) && !(await knex.schema.hasColumn(${table}, ${now}))) {`,
    `  //   await knex.schema.alterTable(${table}, (table) => table.renameColumn(${old}, ${now}));`,
    `  //   await knex('directus_fields').where({ collection: ${table}, field: ${old} }).update({ field: ${now} });`,
    `  //   await knex('directus_relations').where({ many_collection: ${table}, many_field: ${old} }).update({ many_field: ${now} });`,
    '  // }',
    '',
  ];
}

const droppedFieldBlock = (field: Field): string[] => [
  `  // ${decisionMarker} ${field.collection}.${field.field} (${field.type}) is removed: its values are dropped when the schema is applied.`,
  `  // Copy them somewhere else here if they matter, then delete this ${decisionMarker} line.`,
  '',
];

const retypedFieldBlock = (before: Field, after: Field): string[] => [
  `  // ${decisionMarker} ${after.collection}.${after.field} changes from ${before.type} to ${after.type}.`,
  `  // Convert the values here if they would not fit the new type, then delete this ${decisionMarker} line.`,
  '',
];

function droppedCollectionBlock(name: string, added: string[]): string[] {
  const [to] = added;
  const rename =
    added.length === 1
      ? [
          `  // If it was renamed to ${to}, keep the rows with:`,
          `  // if ((await knex.schema.hasTable(${quote(name)})) && !(await knex.schema.hasTable(${quote(to)}))) {`,
          `  //   await knex.schema.renameTable(${quote(name)}, ${quote(to)});`,
          ...['directus_collections', 'directus_fields', 'directus_permissions'].map(
            (table) =>
              `  //   await knex('${table}').where({ collection: ${quote(name)} }).update({ collection: ${quote(to)} });`,
          ),
          ...['many_collection', 'one_collection'].map(
            (column) =>
              `  //   await knex('directus_relations').where({ ${column}: ${quote(name)} }).update({ ${column}: ${quote(to)} });`,
          ),
          '  // }',
        ]
      : [];

  return [
    `  // ${decisionMarker} collection ${name} is removed: its rows are dropped when the schema is applied.`,
    ...rename,
    `  // Move what matters here, then delete this ${decisionMarker} line.`,
    '',
  ];
}
