# Database

Postgres 17 (Supabase) with PostGIS, btree_gist and pg_trgm. Schema lives in `supabase/migrations/` and is applied by `npm run db:migrate` (records versions in `supabase_migrations.schema_migrations`, compatible with the Supabase CLI). Never edit production schemas by hand.

| Migration | Contents |
| --- | --- |
| `..000100_core_schema` | Enums and all tables, indexes, check constraints, booking exclusion constraint |
| `..000200_functions` | Triggers (updated_at, auth->profile sync, location privacy, state machine, review/handover validation, immutable payments, append-only ledger/audit), reputation views, `public_profiles`, `search_products`, availability helpers, pickup RPC |
| `..000300_rls_and_storage` | RLS on every table, column-level grants, function grants, storage buckets |
| `..000400_reference_data` | Launch localities, platform settings, risk policy, 8 categories with attribute schemas |
| `..000500..001000` | Payment row uniqueness, `transition_booking` RPC, location helpers, approx point, owner filter, admin metrics |

## Key tables

| Table | Purpose / notable columns |
| --- | --- |
| `profiles` | 1:1 with `auth.users`. `role` (member/admin), `account_status`, `email_verified_at`, `phone`, `phone_verified_at`, `identity_status`. Users can only update name/avatar/bio/home locality/account type (column grants). |
| `user_addresses` | Exact pickup addresses (`geography(point)`). Owner-only RLS. |
| `businesses` | Business profile per owner; `verification_status` set by admins. |
| `localities` | Service areas: PIN codes, centre, radius or polygon boundary, `is_enabled`. Admin-managed. |
| `categories` | `schema_definition` (JSON field definitions), `pricing_units`, `damage_policy`, `requires_admin_enablement` (motorcycles disabled). |
| `products` | Listing core fields, per-unit prices, durations, deposit, late/cleaning/delivery fees, `status`, `approx_location` (snapped), generated `search_vector`. |
| `product_attributes` | Category-specific key/value (`jsonb`) with `source` (ai/owner/admin), `verification_status` (ai_suggested/owner_confirmed/admin_verified), `confidence`, `is_private`. Indexed on key + value text. |
| `product_media` | Images, videos, 360 frames, with `source_type` (original_photo, owner_video, template_video, ai_enhanced, spin360_capture). |
| `product_availability` | Owner-blocked ranges. |
| `bookings` | Parties, dates (`period tstzrange` generated), priced snapshot, status, risk assessment, manual review. `EXCLUDE USING gist (product_id WITH =, period WITH &&) WHERE status in (accepted..dispute)` prevents double booking. |
| `booking_status_history` | Written by trigger on every transition with actor and note. |
| `payments` | One row per money movement type (rental, deposit, refund, deposit_refund, deposit_deduction, payout); `is_sandbox`; amount immutable. No client write access. |
| `ledger_entries` | Append-only, analytics-ready: rental_charge, service_fee, platform_commission, owner_earning, deposit_collected/refunded/deduction, rental_refund, payment_processing_fee, support_cost; `is_platform_revenue`. |
| `handover_records` | Per stage (handover/return) and party: evidence paths (private bucket), checklist JSON. Trigger checks participant + status. |
| `reviews` | `review_type` (renter_to_owner, owner_to_renter, product), criteria JSON, unique per booking+reviewer+type. Trigger enforces completed booking and correct parties. |
| `damage_claims`, `dispute_events` | Claim lifecycle and audit trail. One open claim per booking. |
| `conversations`, `messages` | One conversation per booking; participants can insert (RLS), not after cancellation. |
| `notifications`, `reports`, `risk_appeals`, `render_jobs`, `analytics_events`, `audit_logs`, `platform_settings`, `phone_verifications` | As named. |

## RLS summary

- Default deny on every table.
- `products`: published visible to all; owners/admins see their own drafts. Owners insert drafts and update editable columns only.
- `product_attributes`: private attributes and unconfirmed AI suggestions are hidden from the public.
- `bookings`, `payments`, `ledger_entries`, `handover_records`, `damage_claims`, `dispute_events`, `conversations`, `messages`: participants and admins only.
- `user_addresses`, `profiles`, `notifications`: own rows only (admins can read profiles/addresses).
- `audit_logs`: admins only. Views expose aggregates/safe projections only.

## Storage buckets

| Bucket | Public | Use |
| --- | --- | --- |
| `product-media` | yes | Original photos, owner videos, 360 frames (path `owner/product/...`) |
| `renders` | yes | Remotion output MP4s |
| `avatars` | yes | Profile photos |
| `evidence` | no | Handover/return/claim photos (path `booking/...`), served with short-lived signed URLs |
| `chat` | no | Chat attachments (signed URLs) |

All uploads go through `/api/uploads`, which authenticates, authorises (owner/participant), rate-limits, checks size and sniffs magic bytes before writing.
