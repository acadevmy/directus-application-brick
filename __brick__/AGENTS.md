You work on a Directus 11 headless CMS whose whole definition lives in git. Read the README first: "What is where" and "Schema and migrations".

## Rules

- The data model and the configuration come from the running Directus, never from hand-edited JSON: change them in the local Directus (UI, REST API, or its MCP server), then run `pnpm schema:export`.
- Never edit `directus-config/snapshot/`, `directus-config/collections/` or `types/schema.ts` by hand.
- Every schema change ships with its migration. Read the draft that `pnpm schema:export` writes; resolve each `DECIDE` line with the developer when it is about data that matters, then delete the line.
- Renames: Directus has none. Keep values with the guarded `renameColumn` the draft proposes, never by recreating the field.
- Migrations are written once: never edit or delete a committed file in `migrations/`; add a new one with `pnpm migration:new <name>`.
- Migrations run before the schema is applied and on databases of any age: check with `knex.schema.hasTable` / `hasColumn` before acting.
- Never put secrets in `directus-config/`, `migrations/` or the seed: they are in git. Environment values go through dotenv-vault, with the `{{applicationName.constantCase()}}_` prefix.
- Extensions are TypeScript in `extensions/{{applicationName.paramCase()}}/src/`, registered in the `entries` of its `package.json`; type the data with `types/schema.ts`. Test them with Vitest (`*.spec.ts`, should … when …, arrange/act/assert).
- Run `pnpm lint` and `pnpm test` before handing work back.
