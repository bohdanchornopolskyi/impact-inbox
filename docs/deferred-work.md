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
| Merge-tag picker | [ADR 0019](./adr/0019-builder-duplicate-and-block-actions.md) describes a picker for the subject and preheader. The settings redesign (`acd2259`) dropped it from the screen. `merge-tag-picker.tsx` and `insert-at-selection.ts` are still there but nothing shows them, so people have to type tags by hand. |
| Large contact imports | An import over the row limit runs in the API process, not in the queue. If the API restarts, the import stays "processing" forever. `@repo/queue` already has an `import-contacts` job that nothing uses. |
| Deleting templates | Templates can only be archived. Campaigns now exist, so deleting a template that no campaign uses could be allowed. |

## Later

- An add-block-below button on the canvas toolbar, and merge-tag insert inside block content ([ADR 0019](./adr/0019-builder-duplicate-and-block-actions.md))
- Clicks per link in campaign results
- Newsletters that send on a schedule
- Custom tracking domains
- Moving the queue workers to their own app
- Moving a workspace to another organization
