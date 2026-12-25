# Impact Inbox

Email marketing platform: a visual template builder, contact lists, campaigns, newsletters, and open and click tracking. The product language is in [CONTEXT.md](./CONTEXT.md).

## Run it

You need Node 22.12 or newer, pnpm and Docker.

```sh
pnpm install
docker compose -f packages/db/docker-compose.yml up -d   # Postgres and Redis
export DATABASE_URL=postgresql://dev:dev@localhost:5432/email_platform
pnpm build                                               # apps load packages from dist/
pnpm --filter @repo/db db:push                           # create the tables
pnpm dev:app                                             # API on port 4000, web on port 3000
```

You can put `DATABASE_URL` in `packages/db/.env` and `apps/api/.env` instead of exporting it. The other variables, rebuild rules, send providers and webhooks are described in [docs/local-development.md](./docs/local-development.md).

## What's where

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js app: builder, contacts, campaigns, settings, public unsubscribe page |
| `apps/api` | NestJS API. The send queue runs inside it |
| `packages/shared` | Zod schemas, API types, constants, template tree operations |
| `packages/db` | Drizzle schema and client |
| `packages/email-renderer` | Turns template content into email HTML and plain text |
| `packages/queue` | Queue job names and payload schemas |
| `packages/ui` | Design system and Storybook |
| `packages/eslint-config`, `packages/typescript-config` | Shared config |

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev:app` | Start the API and web app |
| `pnpm build` | Build everything |
| `pnpm lint` | Lint the apps and `@repo/ui` |
| `pnpm --filter <package> test` | Unit tests for `web`, `api`, `@repo/shared` or `@repo/email-renderer` |
| `pnpm --filter api test:e2e` | API end-to-end tests. They need Postgres and Redis |
| `pnpm storybook` | Browse `@repo/ui` |

## Docs

- [Architecture and roadmap](./docs/architecture-roadmap.md)
- [Open work](./docs/deferred-work.md)
- [Decisions](./docs/adr/)
