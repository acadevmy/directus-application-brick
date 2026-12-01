# 0.2.0

- Directus 11.17 installed with pnpm in the application, SQLite in development and ci: `pnpm dev` without Docker.
- Schema, configuration and sample data in `directus-config/`, applied at every start after the migrations (directus-sync).
- `pnpm schema:export` saves schema and configuration, regenerates the types and drafts the migration; the pre-commit hook refuses a schema change without one.
- Same scripts as the other applications (dev, start, build, lint, test), TypeScript extensions, Docker image with the vault only.
- Secrets generated per environment instead of a fixed admin password.

# 0.1.3

- Directus 11.14.1 Docker image.
