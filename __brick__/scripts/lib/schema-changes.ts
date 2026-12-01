import type { SnapshotFiles } from './snapshot.ts';

export interface Field {
  collection: string;
  field: string;
  type: string;
}

export interface SchemaChanges {
  addedCollections: string[];
  removedCollections: string[];
  addedFields: Field[];
  removedFields: Field[];
  /** Same field, another type: Directus alters the column when the schema is applied. */
  retypedFields: Array<{ before: Field; after: Field }>;
  addedRelations: string[];
  removedRelations: string[];
}

interface Schema {
  collections: Set<string>;
  fields: Map<string, Field>;
  relations: Set<string>;
}

const namesInSuggestion = 3;

function parse(files: SnapshotFiles): Schema {
  const schema: Schema = { collections: new Set(), fields: new Map(), relations: new Set() };

  for (const [path, content] of files) {
    const json = JSON.parse(content) as { collection: string; field?: string; type?: string };

    if (path.includes('/collections/')) {
      schema.collections.add(json.collection);
    } else if (path.includes('/fields/') && json.field) {
      const key = `${json.collection}.${json.field}`;

      schema.fields.set(key, {
        collection: json.collection,
        field: json.field,
        type: json.type ?? 'unknown',
      });
    } else if (path.includes('/relations/')) {
      schema.relations.add(`${json.collection}.${json.field}`);
    }
  }

  return schema;
}

const missingFrom = <T>(values: Iterable<T>, other: { has(value: T): boolean }): T[] =>
  [...values].filter((value) => !other.has(value));

/** What changed in the data model between two snapshots. */
export function schemaChanges(before: SnapshotFiles, after: SnapshotFiles): SchemaChanges {
  const old = parse(before);
  const now = parse(after);

  return {
    addedCollections: missingFrom(now.collections, old.collections).sort(),
    removedCollections: missingFrom(old.collections, now.collections).sort(),
    addedFields: missingFrom(now.fields.keys(), old.fields).map(
      (key) => now.fields.get(key) as Field,
    ),
    removedFields: missingFrom(old.fields.keys(), now.fields).map(
      (key) => old.fields.get(key) as Field,
    ),
    retypedFields: [...now.fields]
      .filter(([key, field]) => old.fields.has(key) && old.fields.get(key)?.type !== field.type)
      .map(([key, after]) => ({ before: old.fields.get(key) as Field, after })),
    addedRelations: missingFrom(now.relations, old.relations).sort(),
    removedRelations: missingFrom(old.relations, now.relations).sort(),
  };
}

export const isEmpty = (changes: SchemaChanges): boolean =>
  Object.values(changes).every((list: unknown[]) => list.length === 0);

const fieldName = ({ collection, field }: Field): string => `${collection}.${field}`;

/** One line per change, for the migration header and the terminal. */
export function describe(changes: SchemaChanges): string[] {
  return [
    ...changes.addedCollections.map((name) => `+ collection ${name}`),
    ...changes.removedCollections.map((name) => `- collection ${name}`),
    ...changes.addedFields.map((field) => `+ field ${fieldName(field)} (${field.type})`),
    ...changes.removedFields.map((field) => `- field ${fieldName(field)} (${field.type})`),
    ...changes.retypedFields.map(
      ({ before, after }) => `~ field ${fieldName(after)}: ${before.type} → ${after.type}`,
    ),
    ...changes.addedRelations.map((name) => `+ relation ${name}`),
    ...changes.removedRelations.map((name) => `- relation ${name}`),
  ];
}

/** A name for the migration from what changed, like `add-articles` or `articles-title`. */
export function suggestName(changes: SchemaChanges): string {
  const whole = new Set([...changes.addedCollections, ...changes.removedCollections]);
  const fields = [
    ...changes.addedFields,
    ...changes.removedFields,
    ...changes.retypedFields.map(({ after }) => after),
  ].filter((field) => !whole.has(field.collection));
  const touched = [
    ...changes.addedCollections.map((name) => `add-${name}`),
    ...changes.removedCollections.map((name) => `drop-${name}`),
    ...fields.map((field) => `${field.collection}-${field.field}`),
    ...[...changes.addedRelations, ...changes.removedRelations].map((name) =>
      name.replace('.', '-'),
    ),
  ];

  return [...new Set(touched)].slice(0, namesInSuggestion).join('-') || 'schema';
}
