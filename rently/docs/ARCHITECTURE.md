# Rently architecture

## 1. Overview

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js pages<br/>RSC + client islands]
    Player[Remotion Player<br/>live previews]
  end
  subgraph Next.js server
    Proxy[proxy.ts<br/>session refresh + route guard]
    Actions[Server actions<br/>zod validation, authz]
    Routes[Route handlers<br/>/api/uploads, /api/payments/webhook, /auth/callback]
    Services[lib/services<br/>bookings, payments, claims, listings, reviews, render]
    Domain[lib/domain<br/>pure rules: state machine, pricing, risk, disputes]
    Providers[Provider abstractions<br/>AI, payments, maps, notifications]
  end
  subgraph Supabase
    Auth[Auth]
    PG[(Postgres + PostGIS<br/>RLS, triggers, constraints)]
    Storage[(Storage buckets)]
  end
  Worker[Render worker<br/>Remotion bundler + renderer]
  UI --> Proxy --> Actions --> Services --> Domain
  Services --> Providers
  Services -->|service role after authz| PG
  UI -->|user session, RLS| PG
  Routes --> Storage
  Services --> Storage
  Worker -->|polls render_jobs| PG
  Worker -->|uploads MP4| Storage
  Providers -.-> OpenAI[(OpenAI)]
  Providers -.-> Razorpay[(Razorpay)]
  Providers -.-> Maps[(Google / Mappls)]
```

**Design rules**

- **Defence in depth.** Every rule that matters is enforced twice: in TypeScript (to give the user a clear explanation) and in Postgres (so no code path can bypass it). Examples: booking state transitions (`booking_transition_allowed` trigger), double booking (`EXCLUDE USING gist` constraint), review eligibility (`reviews_validate` trigger), append-only ledger and audit log, immutable payment amounts.
- **Reads via RLS, sensitive writes via services.** Pages read with the user's Supabase session (RLS applies). Bookings, payments, ledger, claims, handovers, moderation and reviews are written only by server services using the service role *after* explicit authorisation. Clients have no write policies on those tables; column-level grants stop users editing role, status or verification fields.
- **Privacy by construction.** Exact addresses live in `user_addresses` (owner-only RLS). Products expose `approx_location`, snapped to a ~550 m grid by a trigger. The pickup address is returned only by `get_booking_pickup_details()` to participants of confirmed bookings. Public profiles come from the `public_profiles` view (first name + last initial, badges, no contact data). Chat masks phone/email/UPI until confirmation.
- **Honest integrations.** Each third-party integration has an interface plus a safe fallback that is labelled in the UI: sandbox payments, "AI not configured", sandbox SMS OTP (development only), console email, locality-centre geocoding.
- **Money in integer paise.** All amounts are `bigint` paise; the ledger marks which entries are platform revenue (deposits never are).

## 2. Folder structure

```
rently/
  infra/supabase/            Official Supabase self-host compose (trimmed) + rently overrides + env generator
  supabase/migrations/       Versioned SQL migrations (schema, functions, RLS, storage, reference data)
  scripts/                   db-migrate.mjs (migration runner), seed-dev.ts (dev data)
  worker/render-worker.ts    Background Remotion renderer (separate process)
  tests/                     Vitest: domain rules + DB integration (RLS, constraints, triggers)
  src/
    proxy.ts                 Session refresh + protected route redirect (Next 16 "proxy", formerly middleware)
    app/
      page.tsx               Landing (hero with Remotion Player explainer)
      explore/               Discovery with filters, sort, pagination
      products/[id]/         Product details, gallery, booking panel
      listings/new|[id]/edit 12-step listing wizard (drafts)
      bookings/[id]/         Booking hub (actions, evidence, claim, reviews, chat) + handover/return capture
      checkout/[id]/         Sandbox / Razorpay checkout
      dashboard/             Owner + renter dashboards
      profile/, users/[id]/  Own profile & verification; public reputation profile
      notifications/, trust/, legal/[doc]/
      admin/                 Overview metrics, moderation, users, bookings, disputes, reports, localities, categories, settings, audit
      actions/               Server actions (thin: validate -> authorise -> call service)
      api/uploads            Validated uploads (magic-byte sniffing, size limits, ownership checks)
      api/payments/webhook   Razorpay webhook (HMAC verified, idempotent)
      auth/callback          Email confirmation / magic link exchange
    components/              UI (shadcn primitives customised in components/ui) + feature components
    remotion/                Remotion compositions: 4 product templates + RentalLoop explainer, schema, registry
    lib/
      domain/                Pure, tested business rules
      services/              Server-only orchestration of domain + DB + providers
      ai/, payments/, maps/  Provider abstractions
      supabase/              server / browser / admin clients
      auth.ts, settings.ts, location.ts, queries.ts, storage.ts, notifications.ts, audit.ts, rate-limit.ts
```

## 3. Data model (simplified ER diagram)

```mermaid
erDiagram
  profiles ||--o{ user_addresses : has
  profiles ||--o| businesses : owns
  profiles ||--o{ products : lists
  localities ||--o{ user_addresses : contains
  localities ||--o{ products : "approx location in"
  categories ||--o{ products : classifies
  products ||--o{ product_attributes : "category-specific"
  products ||--o{ product_media : shows
  products ||--o{ product_availability : blocks
  products ||--o{ bookings : "rented via"
  products ||--o{ render_jobs : "videos for"
  profiles ||--o{ bookings : "rents (renter_id)"
  bookings ||--o{ booking_status_history : audits
  bookings ||--o{ payments : "paid by"
  bookings ||--o{ ledger_entries : accounts
  bookings ||--o{ handover_records : evidences
  bookings ||--o{ damage_claims : disputes
  damage_claims ||--o{ dispute_events : "audit trail"
  bookings ||--o{ reviews : "reviewed in"
  bookings ||--|| conversations : chat
  conversations ||--o{ messages : contains
  profiles ||--o{ notifications : receives
  profiles ||--o{ reports : files
```

Read models: `owner_reputation`, `renter_reputation`, `product_reputation`, `public_profiles` (aggregates / safe projections only). Full details: [DATABASE.md](DATABASE.md).

## 4. Core user journey

```mermaid
sequenceDiagram
  actor O as Owner
  actor R as Renter
  participant A as Rently
  participant P as Payment provider
  O->>A: Upload photos, AI draft, confirm every field, price, deposit, pickup
  A->>A: Admin moderation -> published (approx. location only)
  R->>A: Discover nearby (radius, dates, filters) and request dates
  A->>A: Availability + transparent eligibility rules (manual review if needed)
  O->>A: Accept (DB exclusion constraint reserves the dates)
  R->>P: Pay rental charges + refundable deposit (one order, separate records)
  P-->>A: Verified signature -> CONFIRMED, ledger written, address revealed
  O->>A: Handover photos + checklist
  R->>A: Handover photos + checklist -> ACTIVE
  R->>A: Return photos -> RETURN_REQUESTED
  O->>A: Inspect: no issues -> deposit refund via provider -> COMPLETED
  O-->>A: or raise claim -> renter accepts / contests -> admin decides -> partial refund -> COMPLETED
  O->>A: Rate renter
  R->>A: Rate owner + rate item
```

Booking states: `DRAFT, REQUESTED, OWNER_ACCEPTED, PAYMENT_PENDING, CONFIRMED, HANDOVER_PENDING, ACTIVE, RETURN_REQUESTED, RETURN_INSPECTION, COMPLETED, DISPUTE_OPEN, CANCELLED, REFUND_PENDING, REFUNDED`. Allowed transitions and which actor may perform them are defined in `src/lib/domain/booking-machine.ts` and mirrored in `public.booking_transition_allowed()`.

## 5. Milestones and status

| Phase | Scope | Status in this MVP |
| --- | --- | --- |
| 1 Essential | Auth, profiles, location, listing wizard, AI-assisted listing (schema-validated, owner-confirmed), category schemas, discovery, product page, requests, acceptance, availability, payment abstraction + sandbox, deposit workflow, handover/return evidence, two-sided verified reviews, admin moderation | Done, tested end to end |
| 2 Trust & convenience | Phone OTP + identity placeholder, risk rules with manual review and appeals, disputes with audit trail, chat with contact masking, in-app notifications + email abstraction, cleaning fees/responsibility, delivery options, analytics | Done (SMS/WhatsApp and identity provider are placeholders) |
| 3 AI & visualisation | Remotion templates (4) + background renderer, 360 viewer, owner videos | Done. AI quality checks, pricing recommendations, fraud indicators: not started |
| 4 Expansion | Localities/categories configurable without code; business profiles | Partial: bulk upload, staff accounts, native apps, recommendations not started |

## 6. Known limitations / next steps

- Rate limiting is in-memory (single instance). Use Redis/Upstash before scaling out.
- Chat refreshes by polling; Supabase Realtime can replace it.
- Owner payouts are tracked in the ledger but not executed (needs Razorpay Route or equivalent + KYC).
- A non-return/theft claim currently requires the owner to record a return record first or an admin to intervene.
- Identity verification is a manual admin step; integrate a regulated KYC provider for production.
