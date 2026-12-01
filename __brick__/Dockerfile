# syntax=docker/dockerfile:1.7
# The image of this Directus, built from the repository root: `pnpm docker:build`.
# It holds the workspace .env.vault, never the plain .env files: the container
# gets DOTENV_KEY and DEVMY_ENV when it runs.
FROM node:24.22.2-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter {{applicationName.paramCase()}}...
RUN pnpm --filter {{applicationName.paramCase()}} build
RUN pnpm --filter {{applicationName.paramCase()}} deploy --legacy /app && cp .env.vault /app/.env.vault

FROM node:24.22.2-bookworm-slim
WORKDIR /app
COPY --from=build /app .
ENV NODE_ENV=production DEVMY_ENV=production ENV_DIR=/app
EXPOSE {{port}}
CMD ["node", "scripts/directus.ts", "start"]
