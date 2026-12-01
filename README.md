# directus_application_brick

A [mason](https://github.com/felangel/mason) brick for the devmy CLI: a Directus 11 application in `applications/<name>` whose whole definition lives in git.

## What it generates

- Directus installed with pnpm in the application: `pnpm dev` runs it on SQLite, no Docker needed in development.
- The same scripts as the other applications: `dev`, `start`, `build`, `lint`, `lint:fix`, `test`, `test:headless`.
- Schema, roles, permissions, flows and settings in `directus-config/`, sample data in `directus-config/seed/`: applied at every start, after the migrations, with [directus-sync](https://github.com/tractr/directus-sync).
- `pnpm schema:export`: saves what you changed in the local Directus, regenerates `types/schema.ts` and drafts the migration. Directus cannot rename a field, so a rename looks like a removal plus an addition: the draft offers the code that keeps the values, and marks removals and type changes with `DECIDE`.
- A pre-commit check that refuses a schema change without its migration, an open `DECIDE`, or an edited committed migration.
- TypeScript extensions in one bundle, Vitest, the devmy ESLint config, README and AGENTS.md for people and coding agents, VS Code launch, tasks and the Directus MCP server.
- A Docker image built from the workspace root that carries `.env.vault` only.

## Hooks

`post_gen` (no prompts):

- writes `<NAME>_KEY`, `<NAME>_SECRET`, `<NAME>_ADMIN_*`, `<NAME>_PORT` for every environment, different secrets per environment, plus SQLite and the local URL for `development` and `ci`; when the workspace is linked to dotenv-vault (`.env.me`) it pulls, adds and pushes each environment;
- allows the native builds Directus needs in `pnpm-workspace.yaml` and overrides `isolated-vm` to 6.2 (5 does not build on Node 24);
- adds the root `pre-commit` script and runs it from `.husky/pre-commit`.

## Variables

| Variable | Default | |
| --- | --- | --- |
| `applicationName` | `cms` | folder and package name, prefix of the variables |
| `port` | `8055` | local port |
