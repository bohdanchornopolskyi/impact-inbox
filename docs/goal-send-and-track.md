# Goal: send and track

Build Phases 4 and 5 of [architecture-roadmap.md](./architecture-roadmap.md): send providers, test send, campaigns, newsletters, unsubscribe pages, tracking and dashboards. Billing (Phase 6) is the next goal. The ADRs and [CONTEXT.md](../CONTEXT.md) decide behaviour; this file fixes the contracts that parallel work shares.

## Progress

| Wave | Work | Depends on | Status |
| --- | --- | --- | --- |
| 1 | Tables, shared schemas, queue jobs, provider interface | none | merged |
| 1 | System email deliver seam (ADR 0014) | none | merged |
| 1 | Marketing email rendering | none | merged |
| 2 | Send providers: API, adapters, settings UI, test send (ADR 0015) | contracts | built, waiting for a queue test on real Redis |
| 2 | Campaigns: API, send queue, scheduling, duplicate | contracts, rendering | built, waiting for a queue test on real Redis |
| 2 | Campaigns: web screens | contracts | built, waiting for a queue test on real Redis |
| 2 | Unsubscribe page and one-click unsubscribe | contracts | built, waiting for a queue test on real Redis |
| 3 | Click redirect and open pixel | campaigns API | built, waiting for wave 2 to merge |
| 3 | Provider webhooks, bounces and suppression | providers, campaigns API | built, waiting for wave 2 to merge |
| 3 | Newsletters with manual editions | campaigns | built, waiting for wave 2 to merge |
| 3 | Campaign and template dashboards | tracking | built, waiting for wave 2 to merge |
| 3 | End-to-end run: import, send, open, click, unsubscribe | all | not started |

## Tables

All ids are uuid. Workspace foreign keys cascade. Foreign keys marked "no action" stay at the Postgres default, because `restrict` would block deleting a workspace.

| Table | Columns |
| --- | --- |
| `send_providers` | `workspace_id`, `name`, `type` (`resend`, `mailchimp`, `smtp`), `encrypted_credentials` text, `from_name`, `from_email`, `reply_to` null, `is_default`, timestamps. Partial unique index: one default per workspace |
| `newsletters` | `workspace_id`, `name`, `template_id` (no action), `list_id` null (set null), `send_provider_id` null (set null), `subject` null, timestamps |
| `campaigns` | `workspace_id`, `name`, `template_id` (no action), `template_revision_id` null (no action), `list_id` null (set null), `send_provider_id` null (set null), `newsletter_id` null (set null), overrides `subject`, `from_name`, `from_email`, `reply_to`, `physical_address` jsonb (all null), `status`, `scheduled_at`, `started_at`, `sent_at`, `failure_reason`, timestamps |
| `recipient_sends` | `campaign_id` (cascade), `contact_id` null (set null), `email`, `unsubscribe_token` unique, `provider_message_id` null (indexed), `status` (`queued`, `sending`, `sent`, `failed`), `error` null, `sent_at`, `unsubscribed_at`, timestamps. Unique on campaign and contact |
| `email_events` | `recipient_send_id` (cascade), `type` (`delivered`, `opened`, `clicked`, `bounced`, `complained`), `bounce_type` null (`hard`, `soft`), `url` null, `source` (`platform`, `provider`), `provider_event_id` null unique, `occurred_at` |

`recipient_sends.email` is a copy, so history survives when a contact is deleted.

## Rules every track follows

- **Test send** goes only to the signed-in user's address. ADR 0015 is newer than the "arbitrary recipients" wording in ADR 0005 and CONTEXT, so it wins.
- **Secrets:** one env var, `APP_SECRET`. Derive separate keys with HKDF: `send-provider-credentials` (AES-256-GCM) and `tracking-links` (HMAC). Without it the API still starts, and routes that need it return 503.
- **Credentials** are never returned by the API. Reads show a masked hint.
- **No double sends:** a worker claims a recipient with an atomic `queued` to `sending` update before calling the provider. A recipient left in `sending` after a crash becomes `failed` and is never retried automatically.
- **Eligible audience:** `subscribed` on the list, not globally unsubscribed, not suppressed. Check again when the worker claims the recipient.
- **Revision:** pinned when sending starts, not when scheduled.
- **Tracked links** are signed, so the redirect route can't be used to send people to arbitrary sites. Unsubscribe, `mailto:`, `tel:` and `#` links aren't tracked.
- **SMTP hosts** that resolve to private or loopback addresses are refused unless `SMTP_ALLOW_PRIVATE_HOSTS=true`, for local testing.
- **Webhooks** arrive at one global endpoint. Look up the recipient by provider message id, then verify the signature with that provider's secret before writing anything.
- **Plan limits:** call `assertCanSend(organizationId, recipientCount)` before sending or scheduling. It allows everything until billing ships.
- **Roles:** workspace admin and owner can change or send. Members can read.

## Queue jobs

BullMQ runs inside the API and reads `REDIS_URL` (default `redis://localhost:6379`). `@repo/queue` holds names and payload schemas only.

- `send-campaign` with `{ campaignId }` creates the recipient rows and queues one job each.
- `send-recipient` with `{ recipientSendId }` renders and delivers one email.
