# Local development

## Run the app

```sh
pnpm dev:app
```

Starts `api` and `web` only.

## Package changes need a build

Workspace packages (`@repo/shared`, `@repo/email-renderer`, `@repo/db`, etc.) export compiled output from `dist/`. `dev:app` does **not** watch or rebuild them.

After editing code under `packages/`, rebuild the package (or its dependents) before expecting changes in `api` / `web`:

```sh
# One package
pnpm --filter @repo/email-renderer build

# Package + everything that depends on it
pnpm build --filter=@repo/email-renderer...

# All packages
pnpm build
```

Then restart `pnpm dev:app` if the API already loaded stale `dist/` output.

**Optional:** run a package watcher in a second terminal while developing:

```sh
pnpm --filter @repo/email-renderer dev
```

(`tsc --watch` — same for `@repo/shared`, `@repo/db`.)

## Database

Start Postgres (and Redis) from `packages/db`:

```sh
docker compose -f packages/db/docker-compose.yml up -d
```

Default URL: `postgresql://dev:dev@localhost:5432/email_platform` (`DATABASE_URL`).

**Local only:** sync schema with push. There is no hosted database yet, so do not generate or commit migrations, and do not add CI migrate workflows.

```sh
pnpm --filter @repo/db db:push
```

## Campaign sending

Campaigns go out through a Redis queue that runs inside the API.

Set `REDIS_URL` to choose the server. The default is `redis://localhost:6379`.

Without Redis the API still starts. Sending returns 503 and leaves the campaign a draft. Scheduled campaigns wait and go out once Redis is back. Imports over 1,000 rows use the same Redis and also return 503 without it.

## Object storage (images / logos)

Uploads use an S3-compatible client. **Cloudflare R2** and **Amazon S3** share the same adapter — switch with env only.

```sh
# none | s3 | r2  (r2 and s3 use the same implementation)
OBJECT_STORAGE_DRIVER=r2
OBJECT_STORAGE_BUCKET=your-bucket
OBJECT_STORAGE_PUBLIC_BASE_URL=https://assets.yourdomain.com
OBJECT_STORAGE_ACCESS_KEY_ID=...
OBJECT_STORAGE_SECRET_ACCESS_KEY=...

# R2: account endpoint (required). Region defaults to "auto".
OBJECT_STORAGE_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com

# AWS S3: leave ENDPOINT unset; set REGION (e.g. us-east-1).
# OBJECT_STORAGE_DRIVER=s3
# OBJECT_STORAGE_REGION=us-east-1

# Optional. Defaults to true when ENDPOINT is set.
# OBJECT_STORAGE_FORCE_PATH_STYLE=true
```

`OBJECT_STORAGE_PUBLIC_BASE_URL` must be a **stable public URL** prefix (custom domain or R2 public bucket URL). Email HTML stores that URL permanently — do not use short-lived signed URLs.

Without config (`DRIVER=none` or unset), the API starts fine; upload returns 503 until storage is configured.

## Send providers and test sends

Workspaces add their own Resend, Mailchimp Transactional or SMTP provider in **Settings → Send providers**. The API reads these variables:

| Name | Purpose |
| --- | --- |
| `APP_SECRET` | Encrypts saved provider credentials and signs tracking links. At least 32 random characters, for example from `openssl rand -base64 32`. Without it the API starts, but saving, reading or using a provider returns 503. If you change it, every saved credential has to be entered again, and tracked links in emails that were already sent stop working. |
| `API_ORIGIN` | Public address of the API, without `/api`. Used in tracked links, the open pixel, the `List-Unsubscribe` email header and Mailchimp webhook signatures. Must be the same address as `NEXT_PUBLIC_API_URL` in the web app. Default `http://localhost:<api port>`. |
| `WEB_ORIGIN` | Public address of the web app, used in unsubscribe links. Default `http://localhost:3000`. |
| `SMTP_ALLOW_PRIVATE_HOSTS` | Set to `true` to allow SMTP hosts on private or loopback addresses, such as a local mail catcher. This also allows sending SMTP passwords without TLS, so use it only for local testing. |

### Provider webhooks

Resend and Mailchimp report deliveries, bounces and complaints to `<API_ORIGIN>/api/webhooks/resend` and `<API_ORIGIN>/api/webhooks/mailchimp`. The send provider form shows the URL to paste and has a field for the secret. SMTP has no webhooks.

The endpoints answer 200 even when the secret is wrong or the message is unknown, so they don't reveal which messages exist. If events are missing, look for `Refused a ... webhook` in the API log.

The providers need a public address, so local testing needs a tunnel and `API_ORIGIN` set to its address.

## Tests

Package unit tests use source directly; they do not replace rebuilding for the running app:

```sh
pnpm --filter @repo/email-renderer test
pnpm --filter web test
```
