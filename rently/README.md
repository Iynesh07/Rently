# Rently

**Own less. Experience more.** A trust-first, hyperlocal peer-to-peer rental marketplace, launching in Tambaram, Chennai.

Owners list things they own (with AI-assisted, owner-confirmed listings), neighbours rent them for a few hours, days or weeks, and every rental has documented handover and return evidence, a refundable deposit settled through the payment provider, and separate two-sided reputations.

> MVP status: the full core journey works end to end against a real Postgres/Supabase database. Payments, AI, maps and SMS run on clearly labelled sandbox/mock providers until credentials are configured. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for what is real vs. mocked.

## Stack

Next.js 16 (App Router, React 19, TypeScript strict) - Tailwind CSS 4 + shadcn/ui (customised) + Lucide - Supabase (Postgres 17 + PostGIS, Auth, Storage, RLS) - Zod - Remotion 4 (Player in-app, separate render worker) - Vitest.

## Quick start (local)

Prerequisites: Node 20.9+, Docker Desktop.

```bash
npm install
npm run db:env          # writes infra/supabase/.env and prints values for .env.local
cp .env.example .env.local   # paste the printed Supabase values into it
npm run db:up           # starts the local Supabase stack (Postgres, Auth, REST, Storage, Studio, mail catcher)
npm run db:migrate      # applies supabase/migrations/*
npm run db:seed         # demo accounts + 7 listings in Tambaram (dev only)
npm run dev             # http://localhost:3000
```

Optional:

```bash
npm run worker:render   # Remotion render worker (renders queued product videos)
npm run remotion:studio # preview/edit the video templates in Remotion Studio
npm test                # unit + database integration tests
npm run typecheck && npm run lint
```

Local services: app `http://localhost:3000`, Supabase API/Studio `http://127.0.0.1:8000` (Studio login in `infra/supabase/.env`: `DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD`), confirmation emails `http://localhost:9000` (Inbucket), Postgres `127.0.0.1:15432`.

Demo accounts (password `Rently-dev-2026!`): `admin@rently.local` (admin), `karthik@`, `meenakshi@`, `arjun@` (owners), `divya@rently.local` (renter). Seed photos are placeholders, not real items.

> Why a vendored Supabase stack? `infra/supabase` is the official self-hosting compose (trimmed) because the Supabase CLI binary may be blocked by endpoint policy on managed laptops. If the CLI works for you, `supabase start` + `supabase db push` work with the same `supabase/migrations` folder.

## Try the core journey

1. Sign in as `divya@rently.local`, open the bicycle, request a booking.
2. Sign in as `meenakshi@rently.local`, accept it on the booking page.
3. As Divya, **Pay and confirm** - the sandbox checkout lets you simulate success or failure. The pickup address appears only now.
4. Both record the **handover** (photos + checklist). The rental becomes active once both are in.
5. Divya **returns** the item; Meenakshi records the return and either releases the deposit or raises a claim.
6. Claims: the renter accepts or contests; contested claims are decided by an admin at `/admin/disputes`.
7. Both leave reviews (owner, renter and item are rated separately).

Listing flow: sign in as an owner, **List an item**, follow the 12-step wizard, submit; approve it as admin at `/admin/listings`.

## Documentation

- [Architecture, folder structure, ER diagram, journeys, milestones](docs/ARCHITECTURE.md)
- [Database schema, RLS and constraints](docs/DATABASE.md)
- [Server actions and API routes](docs/API.md)
- [AI integration](docs/AI.md)
- [Remotion templates and render worker](docs/REMOTION.md)
- [Deployment, configuration and production security checklist](docs/DEPLOYMENT.md)

## Important notices

- Payments run in **sandbox** mode by default and are labelled everywhere. No real money moves until `PAYMENT_PROVIDER=razorpay` is configured. Rently does not hold customer funds outside the payment provider's flows.
- Motorcycle rentals are **disabled** until an admin configures licensing, insurance and safety requirements.
- Legal pages are drafts. This MVP is not represented as legally compliant; obtain professional review before launch.
