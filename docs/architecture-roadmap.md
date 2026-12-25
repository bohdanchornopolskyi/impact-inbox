# Impact Inbox — Architecture & Roadmap

Email marketing platform (builder, campaigns, newsletters). Monorepo, contract-first API, **organization + workspace** multi-tenancy.

**Domain language:** [CONTEXT.md](../CONTEXT.md)  
**Recorded decisions:** [docs/adr/](adr/)  
**Open work:** [deferred-work.md](./deferred-work.md)

Built today: phases 0 to 5. Billing (phase 6) is next and nothing of it exists yet.

---

## 1. Product vision

| Layer | Responsibility |
|-------|----------------|
| **Web** (`apps/web`) | Builder UI, campaigns, analytics, public unsubscribe preference pages |
| **API** (`apps/api`) | Auth, org/workspace tenancy, business rules, queue processors (v1), webhooks |
| **Shared** (`packages/shared`) | Zod schemas, API types, constants — single contract for API + web |
| **DB** (`packages/db`) | Drizzle schema, local `db:push`, typed queries |
| **Queue** (`packages/queue`) | Job names + payload schemas only — no Redis/BullMQ client |
| **Workers** (later) | Extract queue processors from API when load requires |

---

## 2. Monorepo topology

```mermaid
flowchart TB
  subgraph clients["Clients"]
    WEB["apps/web<br/>Next.js"]
  end

  subgraph api["apps/api — NestJS"]
    CTRL["Controllers"]
    GUARDS["AuthGuard + WorkspaceGuard"]
    SVC["Domain Services"]
    CTRL --> GUARDS --> SVC
  end

  subgraph packages["Packages"]
    SHARED["@repo/shared<br/>Zod + API types"]
    DB["@repo/db<br/>Drizzle + Postgres"]
    QUEUE_PKG["@repo/queue<br/>job contracts"]
  end

  subgraph infra["Infrastructure"]
  PG[(Postgres)]
  REDIS[(Redis / Queue)]
  ESP[Send providers<br/>Resend / Mailchimp / SMTP]
  BILLING[Billing provider<br/>not built]
  end

  WEB -->|"Bearer token<br/>/api/*"| CTRL
  WEB -->|"Public<br/>/u/:token"| CTRL
  SVC --> SHARED
  SVC --> DB
  SVC --> QUEUE_PKG
  DB --> PG
  SVC --> REDIS
  SVC --> ESP
  SVC -.-> BILLING
```

---

## 3. Current state (implemented)

### 3.1 API modules & responsibilities

```mermaid
flowchart LR
  subgraph auth_domain["Auth domain"]
    AC["AuthController"]
    CS["CredentialService<br/>sign-in, sign-out,<br/>password flows"]
    SS["SessionsService<br/>create, list, revoke"]
    ATS["AuthTokensService<br/>email verify, reset"]
    EVS["EmailVerificationService"]
    AG["AuthGuard<br/>global"]
    AC --> CS & SS & EVS
    CS --> SS & ATS
    EVS --> ATS
  end

  subgraph onboarding["Onboarding"]
    RS["RegistrationService<br/>transactional sign-up"]
    RS --> Users & Accounts & Orgs & Workspaces & Sessions & EVS
  end

  subgraph identity["Identity"]
    UC["UsersController<br/>GET/PATCH/DELETE /me"]
    ULS["UserLifecycleService"]
    US["UsersService"]
    AS["AccountsService"]
    UC --> ULS --> US & AS
  end

  subgraph tenancy["Tenancy"]
    WC["WorkspacesController"]
    WS["WorkspacesService"]
    WG["WorkspaceGuard<br/>route-level"]
    WC --> WG --> WS
  end

  subgraph platform["Platform"]
    ES["EmailService<br/>Resend, or the log without a key"]
    DBM["DatabaseModule<br/>global"]
    RI["ResponseInterceptor<br/>{ data }"]
    EF["HttpExceptionFilter<br/>{ error }"]
  end

  AC --> RS
```

| Module | Service | Does | Does not |
|--------|---------|------|----------|
| **Auth** | `CredentialService` | Sign-in/out, change/forgot/reset password | Create users, workspaces |
| **Auth** | `SessionsService` | Session CRUD, validation | Issue JWT |
| **Auth** | `AuthTokensService` | One-time tokens (verify email, reset pwd) | Send emails |
| **Auth** | `EmailVerificationService` | Token lifecycle + dispatch | Store passwords |
| **Onboarding** | `RegistrationService` | Atomic sign-up orchestration | Standalone HTTP routes |
| **Users** | `UsersService` | User persistence | Auth decisions |
| **Users** | `UserLifecycleService` | Profile update, account deletion | Raw CRUD exposure |
| **Accounts** | `AccountsService` | Password hash storage | HTTP layer |
| **Workspaces** | `WorkspacesService` | Workspace + member CRUD | Cross-workspace queries |
| **Organizations** | `OrganizationsService` | Organizations, members, trial start | Billing |
| **Invites** | `InvitesService` | Email invites and accepting them | Add existing users |
| **Templates** | `TemplatesService`, `TemplateRevisionsService` | Working copy, revisions, export | Send email |
| **Contacts** | `ContactsService`, `ContactListsService`, `ContactImportsService` | Contacts, lists, CSV import, double opt-in | Decide who gets a campaign |
| **Send providers** | `SendProvidersService`, `TestSendService` | Encrypted credentials, vendor adapters, test sends | System email |
| **Campaigns** | `CampaignsService`, `CampaignSenderService` | Drafts, scheduling, the send queue and its workers | Tracking |
| **Newsletters** | `NewslettersService` | Newsletter settings, creating editions as campaigns | Its own send pipeline |
| **Tracking** | `EmailEventsService`, `WebhooksService` | Clicks, opens, provider webhooks, suppression | Totals |
| **Analytics** | `AnalyticsService` | Campaign and template results | Store events |
| **Unsubscribe** | `UnsubscribeService` | Preference page and one-click unsubscribe | Suppression |
| **Storage** | `AssetsService` | Image uploads to S3 or R2 | Serve images |
| **Billing** | `PlanLimitsService` | Placeholder checks that allow everything | Count usage |
| **Email** | `EmailService` | System email: verification, reset, invites, list confirmation | Campaign email |

### 3.2 Database

The Drizzle schema in `packages/db/src/schema` is the source of truth. How the tables relate is in §5.

### 3.3 Request pipeline (every API call)

```mermaid
sequenceDiagram
  participant C as Client
  participant N as NestJS
  participant AG as AuthGuard
  participant WG as WorkspaceGuard
  participant S as Service
  participant DB as Postgres

  C->>N: HTTP /api/...
  N->>N: ZodValidationPipe
  N->>AG: canActivate?

  alt @Public()
    AG-->>N: true
  else protected
    AG->>S: validateSession(token)
    S->>DB: sessions + users
    AG-->>N: request.user, request.token
  end

  opt workspace route
    N->>WG: canActivate?
    WG->>DB: workspace + membership
    WG-->>N: request.workspace, request.workspaceMembership
  end

  N->>S: business logic
  S->>DB: read/write
  S-->>N: result
  N->>N: ResponseInterceptor → { data }
  N-->>C: JSON
```

---

## 4. Core data flows

### 4.1 Sign-up (implemented)

```mermaid
sequenceDiagram
  participant C as Client
  participant AC as AuthController
  participant RS as RegistrationService
  participant DB as Postgres
  participant EV as EmailVerificationService
  participant EM as EmailService

  C->>AC: POST /api/auth/sign-up
  AC->>RS: signUp(dto)
  RS->>DB: BEGIN TRANSACTION
  Note over RS,DB: user → account → organization → default workspace → session → verify token
  RS->>DB: COMMIT
  RS->>EV: dispatchVerificationEmail
  EV->>EM: sendVerificationEmail
  RS-->>AC: { token }
  AC-->>C: { data: { token } }
```

### 4.2 Authenticated workspace request (implemented)

```mermaid
sequenceDiagram
  participant C as Client
  participant WC as WorkspacesController
  participant AG as AuthGuard
  participant WG as WorkspaceGuard
  participant WS as WorkspacesService

  C->>WC: PATCH /api/workspaces/:id<br/>Authorization: Bearer …
  WC->>AG: validate session → user
  WC->>WG: membership + role check (admin|owner)
  WG->>WS: updateWorkspace
  WS-->>C: { data: WorkspaceDetail }
```

### 4.3 Campaign send (implemented)

```mermaid
sequenceDiagram
  participant C as Client
  participant API as CampaignsController
  participant Q as Redis queue
  participant W as SendWorker (in the API)
  participant ESP as Send provider
  participant DB as Postgres

  C->>API: POST /api/workspaces/:id/campaigns/:campaignId/send
  API->>DB: check the campaign is ready, set it to sending
  API->>Q: send-campaign { campaignId }
  API-->>C: 202 { data: campaign }

  Q->>W: send-campaign
  W->>DB: pin the revision, create recipient_sends
  W->>Q: send-recipient { recipientSendId } for each one
  loop each recipient
    Q->>W: send-recipient
    W->>DB: check the contact again, claim the row
    W->>W: fill merge tags, wrap links, add the open pixel
    W->>ESP: deliver
    W->>DB: sent or failed
  end
```

A sweep runs every 15 seconds. It starts scheduled campaigns that are due and resumes campaigns that stopped partway.

### 4.4 Sending rules

- **No double sends.** A worker claims a recipient by moving it from `queued` to `sending` before it calls the provider. A recipient still in `sending` 10 minutes later becomes `failed` and is never retried, because nobody can tell if the email went out. Only a rate-limit refusal puts a recipient back in the queue.
- **Who gets it.** Contacts who are `subscribed` on the list, not globally unsubscribed and not suppressed. This is checked when sending starts and again for each recipient.
- **Which content.** The template revision is pinned when sending starts, not when the campaign is scheduled.
- **Test sends** go only to the signed-in user's address ([ADR 0015](adr/0015-workspace-send-providers-prep.md), which replaces the wording in ADR 0005).
- **Secrets.** Provider credentials and tracking links use keys derived from `APP_SECRET` with HKDF: `send-provider-credentials` (AES-256-GCM) and `tracking-links` (HMAC). Without it the API starts, and routes that need it return 503.
- **Credentials** are never returned by the API. Reads show a masked hint.
- **Tracked links** are signed, so the redirect can't send people to arbitrary sites. Unsubscribe, `mailto:`, `tel:` and `#` links aren't tracked.
- **SMTP hosts** on private or loopback addresses are refused unless `SMTP_ALLOW_PRIVATE_HOSTS=true`.
- **Webhooks** arrive at one address per vendor. The recipient is found by provider message id, and the signature is checked with that provider's secret before anything is written.
- **Plan limits.** `assertCanSend` runs before sending and scheduling. It allows everything until billing ships.
- **Roles.** Workspace owners and admins can change and send. Members can read.

---

## 5. Domain model

**Organization** owns billing and plan limits. **Workspace** owns product data. See ADR 0005 and ADR 0006.

```mermaid
erDiagram
  organizations ||--o{ organization_members : "has"
  organizations ||--o{ workspaces : "owns"
  users ||--o{ organization_members : "member of"
  workspaces ||--o{ workspace_members : "has"
  users ||--o{ workspace_members : "member of"
  workspaces ||--o{ templates : "has"
  templates ||--o{ template_revisions : "history"
  workspaces ||--o{ send_providers : "has"
  workspaces ||--o{ contact_lists : "has"
  workspaces ||--o{ contacts : "has"
  workspaces ||--o{ newsletters : "has"
  workspaces ||--o{ campaigns : "has"
  contact_lists ||--o{ list_members : "contains"
  contacts ||--o{ list_members : "in"
  template_revisions ||--o{ campaigns : "pinned by"
  contact_lists ||--o{ campaigns : "targets"
  contact_lists ||--o{ newsletters : "targets"
  send_providers ||--o{ campaigns : "delivers"
  newsletters ||--o{ campaigns : "editions"
  campaigns ||--o{ recipient_sends : "produces"
  recipient_sends ||--o{ email_events : "tracks"
```

Things the schema can't say for itself:

- `campaigns.template_id` and `newsletters.template_id` have no delete rule on purpose. `restrict` would block deleting a workspace.
- Deleting a list, provider, newsletter or contact sets the reference to null, so campaign history stays.
- Deleting a provider first moves its scheduled campaigns to the default provider. Campaigns already sending stop.
- `recipient_sends.email` is a copy for the same reason.
- A partial unique index allows one default provider per workspace.

---

## 6. API module rules

- Product routes stay under `/api/workspaces/:workspaceId/*` (templates, contacts, campaigns, etc.). Organization routes live separately at `/api/organizations/:orgId/*` (members, billing, create workspace). Web uses workspace slug in URLs; API continues to use workspace id — org id is not nested in every product path.
- Feature modules use `WorkspaceGuard`; queries filter by `workspace_id` from the route. `WorkspaceGuard` resolves the workspace’s `organization_id` for limit checks.
- Org-scoped routes use `OrganizationGuard` (org membership + role).
- Org limits enforced at organization scope before send, workspace create, or admin invite.
- Job payloads live in `@repo/queue`; API enqueues, processors run in API v1.

---

## 7. Shared contract strategy

```
packages/shared/src/
├── schemas/          # Zod schemas and inferred types: auth, users, workspace, organization, template/, contact/, campaign/
├── constants/        # enums, limits and defaults, one file per domain
├── template/         # tree operations, starters, merge tags, canvas contract
├── contact/, html/   # attribute keys, rich text sanitizing
└── index.ts          # the only public import path
```

**Rules:**

- **Domain folders** — mirror API modules and CONTEXT vocabulary (`organization`, `workspace`, `template`, not generic `utils`).
- **Barrel exports** — apps import from `@repo/shared` only; no deep paths like `@repo/shared/schemas/template/blocks/content`.
- **Single package** — no `@repo/contracts` split until shared becomes a genuine bottleneck.

| Consumer | Uses shared for |
|----------|-----------------|
| `apps/api` | DTOs via `createZodDto`, response types |
| `apps/web` | Form validation, fetch response typing |
| `packages/db` | Enums aligned with constants (e.g. `WorkspaceRole`, org roles) |

**Convention:** every public endpoint has a Zod schema + exported inferred type in `@repo/shared` before the web app calls it.

**Web API client:** per-domain modules under `apps/web/src/lib/api/` (e.g. `auth-api.ts`, `templates-api.ts`) wrapping shared `apiRequest`. Client components call them through TanStack Query hooks.

### DB schema layout (`packages/db`)

```
packages/db/src/schema/
├── auth/           # users, accounts, sessions, auth_tokens
├── organization/   # organizations, organization_members, invites
├── workspace/      # workspaces, workspace_members, slug_redirects, workspace_modules, organization_assets
├── template/       # templates, template_revisions
├── contact/        # contacts, contact_lists, list_members, list_confirm_tokens, contact_imports
├── campaign/       # campaigns, newsletters, send_providers
├── analytics/      # recipient_sends, email_events
└── index.ts        # the schema Drizzle reads
```

One table per file. Schema changes are applied with `db:push`; the project has no migrations.

### API module layout (`apps/api`)

One NestJS module per domain folder in `apps/api/src` (controller, service, guards, DTOs). `accounts` has no HTTP routes. The queues and their workers live in `campaigns/` and `contacts/` and can move to their own app later without changing the `@repo/queue` payloads.

**Plan limits:** central `PlanLimitsService` in `billing/` — single place for tier caps, trial/template-access mode, and usage meters. Domain modules call its helpers (`assertCanSend`, `assertCanImport` and so on), so cap logic is never repeated in a service. Today every helper allows everything.

### Queue contracts (`packages/queue`)

`packages/queue/src/jobs` has one file per job: a name and a Zod payload schema.

- `send-campaign` with `{ campaignId }` creates the recipient rows and queues one job each.
- `send-recipient` with `{ recipientSendId }` renders and delivers one email.
- `import-contacts` runs imports over the row limit. After a restart they carry on from the last saved row.

There is no Redis connection or worker in this package. Those live in `apps/api/src/campaigns` and `apps/api/src/contacts`.

---

## 8. Phased roadmap

Open items from finished phases are in [deferred-work.md](./deferred-work.md).

| Phase | Status | What it covers |
|-------|--------|----------------|
| 0 Foundation | Done | Monorepo, auth, users, workspaces, API envelope, health check, end-to-end tests |
| 1 Web shell | Done | Sign-in and sign-up, session, organization and workspace switcher, slug URLs |
| 1b Organizations | Done | Organizations, roles, members, email invites ([ADR 0011](adr/0011-email-invite-tokens.md)), slug redirects, trial clock |
| 2 Templates and builder | Done | Revisions, export, builder ([ADR 0007](adr/0007-phase-2-templates-scope.md)), then canvas editing, drag and drop, undo, brand kit, saved modules, image upload (ADRs 0008, 0013, 0016 to 0019) |
| 3 Contacts and lists | Done | Contacts, lists, CSV import, double opt-in, physical address ([ADR 0012](adr/0012-phase-3-contacts-scope.md)) |
| 4 Campaigns and sends | Done | Send providers, test sends, campaigns, scheduling, send queue, newsletters with manual editions, unsubscribe page |
| 5 Tracking and results | Done | Click redirect, open pixel, provider webhooks, suppression, campaign and template results |
| 6 Launch gate | Not started | Billing and real plan limits |
| 7 Later | Not started | See below |

### Phase 6 — Public launch gate (required before users)

- [ ] Billing provider adapter (Stripe / Paddle / Polar)
- [ ] Plan tiers + usage meters (sends, workspaces, seats)
- [ ] Hard limits + send top-ups
- [ ] 7-day trial → template access mode (5 exports/mo)
- [ ] Org owner billing portal

### Phase 7 — Polish (ongoing)

- [ ] Extract `apps/worker` from queue processors
- [ ] Custom tracking domains (paid)
- [ ] Newsletter automated cadence
- [ ] Workspace transfer between orgs
- [ ] OpenAPI, observability, rate limits

---

## 9. Web app architecture

```mermaid
flowchart TB
  subgraph next["apps/web"]
    RSC["Server Components<br/>routes and layouts"]
    CC["Client Components<br/>data, builder, forms"]
    CTX["SessionContext + WorkspaceContext"]
    API_MODULES["lib/api/*-api.ts<br/>typed fetch wrappers"]
    API_CLIENT["apiRequest<br/>@repo/shared types"]
    RSC --> CC
    CC --> API_MODULES
    CC --> CTX
    API_MODULES --> API_CLIENT
  end

  API_CLIENT -->|"Bearer token"| API["apps/api"]
```

| Route group | Purpose |
|-------------|---------|
| `sign-in`, `sign-up`, `verify-email`, `forgot-password`, `reset-password` | Public auth pages |
| `accept-invite`, `confirm-subscription` | Links from system email |
| `u/[token]` | Unsubscribe preference page |
| `(app)/[workspaceSlug]/` | Workspace-scoped app |
| `(app)/[workspaceSlug]/templates` | Builder, revision history, export, template results |
| `(app)/[workspaceSlug]/contacts` | Contacts and lists |
| `(app)/[workspaceSlug]/campaigns` | Campaigns, campaign results, newsletters |
| `(app)/[workspaceSlug]/settings` | Workspace, providers, members |
| `(app)/org/[orgId]/settings` | Org members and plan |

Org-scoped pages include `orgId` in the URL — no server-side “active org” on the session. Workspace pages infer organization from the workspace record. Org switcher navigates between org URLs.

**Slug → id:** the workspace context resolves the slug via `GET /api/workspaces/by-slug/:slug` (only slug-based API route). `WorkspaceContext` holds `id` + `slug`; all other API calls use `/api/workspaces/:id/*`.

---

## 10. Service boundaries (rules)

1. **Controllers** — HTTP only: parse input, call one service, return DTO.
2. **Services** — business logic; may use `db.transaction()`.
3. **Orchestrators** (`RegistrationService`) — multi-domain workflows only.
4. **Guards** — authz only; no business logic.
5. **`@repo/shared`** — every public request/response shape.
6. **`AccountsService`** — never exposed via HTTP directly.
7. **Workspace scope** — product queries filter by `workspace_id` from guard, never from body alone.
8. **Organization scope** — billing, trial, and plan limits resolve at organization level. Org routes: `/api/organizations/:orgId/*`. Product routes: `/api/workspaces/:workspaceId/*` (no org id in path).
9. **Organization guard** — org-scoped endpoints use `OrganizationGuard` (membership + role); workspace endpoints use `WorkspaceGuard`.
10. **Billing provider** — swappable adapter; domain code never imports vendor SDK types.
11. **Plan limits** — enforced via central `PlanLimitsService` in `billing/`; not duplicated per module.
12. **Public launch** — billing + limit enforcement ship with first public release.

