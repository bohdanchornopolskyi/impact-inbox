# Impact Inbox

- The domain glossary is `CONTEXT.md`. When a skill asks for `GLOSSARY.md`, use that file. Decisions are in `docs/adr/`.
- `apps/*` load `packages/*` from `dist/`, and `pnpm dev:app` doesn't rebuild them. After editing a package, run `pnpm build --filter=<package>...`.
- Sync the local database with `pnpm --filter @repo/db db:push`. This project has no migrations.
