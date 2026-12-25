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

## Later

- An add-block-below button on the canvas toolbar, and merge-tag insert inside block content ([ADR 0019](./adr/0019-builder-duplicate-and-block-actions.md))
- Clicks per link in campaign results
- Newsletters that send on a schedule
- Custom tracking domains
- Moving the queue workers to their own app
- Moving a workspace to another organization
