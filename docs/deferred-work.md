# Open work

What is still open, checked against the code in December 2026. Finished work is in [architecture-roadmap.md](./architecture-roadmap.md) §8 and the [ADRs](./adr/). Remove an item when it ships.

## Before public launch

| Item | Where it stands |
| --- | --- |
| Billing | Nothing is built: no payment provider, no way to subscribe, no usage meters. See [ADR 0006](./adr/0006-organization-billing-model.md). |
| Plan limits | Every check in `PlanLimitsService` allows everything. Creating a workspace has no limit check yet. |
| After the trial | The web app locks some screens when a trial ends. The API doesn't enforce it, and the monthly export cap isn't counted. |
| Rate limits | The API has none. Sign-in, password reset and test sends need them first. |
| Hosting | No deployment, CI, monitoring or backups. A hosted database also needs migrations, because the project only uses `db:push`. |

## Gaps in what's built

| Item | Where it stands |
| --- | --- |
| Deleting an owner's account | The organization stays without an owner, and nobody can become one. Workspaces where the owner was the only member can't be opened by anyone, and their scheduled campaigns still go out. |
| Invites to two workspaces | An organization can have one pending invite per email, and it holds one workspace. A second workspace gets a 409 until the person accepts the first invite. |
| Duplicate account emails | Emails now ignore case, but the database doesn't enforce it. A unique index on `lower(email)` would, once existing duplicates are merged. |
| Deleting templates | Templates can only be archived. Campaigns now exist, so deleting a template that no campaign uses could be allowed. |
| Creating a workspace | The steps don't run in one transaction. If one fails, the workspace can be left without an owner. |
| Deleting an asset | It is removed from templates first, then from storage, then from the database, with no transaction and no test. A failure partway leaves it half deleted. |
| Block defaults | The email renderer has its own fallbacks for shape and QR blocks, and they differ from the defaults in `packages/shared/src/constants/template.ts`. Clearing a shape's color turns it from grey to brand green. |
| API responses in the web app | `api-client.ts` doesn't check them against the shared schemas. Dates are typed as `Date` but arrive as text, and a reply that isn't JSON shows a raw parsing error. |
| Import row count | The API reports `rowCount: 0` once an import finishes, because the stored rows are cleared. The web app shows the count from the preview, so people don't see it. |
| Imports during a database outage | Rows that can't be saved while the database is down are listed as failed, and the import moves on instead of retrying them. |
| Deleting a send provider | The dialog says campaigns switch to the default provider. That holds for drafts, but campaigns already scheduled with it fail when their time comes. |
| Database indexes | Adding or importing contacts looks up `recipient_sends.email`, and resending a confirmation looks up `list_confirm_tokens.list_member_id`. Neither has an index. |
| Importing `@repo/db` | It opens a database connection as soon as it loads, which makes unit tests harder to write. |

## Later

- An add-block-below button on the canvas toolbar, and merge-tag insert inside block content ([ADR 0019](./adr/0019-builder-duplicate-and-block-actions.md))
- Clicks per link in campaign results
- Newsletters that send on a schedule
- Custom tracking domains
- Moving the queue workers to their own app
- Moving a workspace to another organization
