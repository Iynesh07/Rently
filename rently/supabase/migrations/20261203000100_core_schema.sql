-- Rently core schema
-- Money is stored as integer paise (1 INR = 100 paise). Never use floats for money.

create extension if not exists postgis with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('member', 'admin');
create type public.account_type as enum ('individual', 'business');
create type public.account_status as enum ('active', 'suspended', 'deleted');
create type public.verification_status as enum ('unverified', 'pending', 'verified', 'rejected');
create type public.product_status as enum ('draft', 'pending_review', 'changes_requested', 'published', 'paused', 'rejected', 'archived');
create type public.product_condition as enum ('new', 'like_new', 'good', 'fair', 'worn');
create type public.rental_unit as enum ('hour', 'day', 'week', 'month');
create type public.media_type as enum ('image', 'video', 'spin360_frame', 'model3d');
create type public.media_source as enum ('original_photo', 'owner_video', 'template_video', 'ai_enhanced', 'spin360_capture');
create type public.booking_status as enum (
  'DRAFT', 'REQUESTED', 'OWNER_ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'HANDOVER_PENDING',
  'ACTIVE', 'RETURN_REQUESTED', 'RETURN_INSPECTION', 'COMPLETED', 'DISPUTE_OPEN',
  'CANCELLED', 'REFUND_PENDING', 'REFUNDED'
);
create type public.payment_type as enum ('rental', 'deposit', 'refund', 'deposit_refund', 'deposit_deduction', 'payout');
create type public.payment_status as enum ('created', 'pending', 'authorized', 'captured', 'failed', 'refunded', 'partially_refunded', 'cancelled');
create type public.handover_stage as enum ('handover', 'return');
create type public.review_type as enum ('renter_to_owner', 'owner_to_renter', 'product');
create type public.claim_type as enum ('wear_and_tear', 'pre_existing', 'accidental_damage', 'negligence', 'missing_accessory', 'non_return', 'theft');
create type public.claim_status as enum ('open', 'renter_responded', 'agreed', 'under_review', 'resolved', 'rejected', 'withdrawn');
create type public.render_status as enum ('queued', 'rendering', 'succeeded', 'failed');
create type public.report_status as enum ('open', 'actioned', 'dismissed');

-- ---------------------------------------------------------------------------
-- Geography
-- ---------------------------------------------------------------------------
create table public.localities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  city text not null default 'Chennai',
  state text not null default 'Tamil Nadu',
  pincodes text[] not null default '{}',
  center extensions.geography(point, 4326) not null,
  radius_km numeric(5, 2) not null default 5 check (radius_km > 0 and radius_km <= 50),
  boundary extensions.geography(polygon, 4326),
  is_enabled boolean not null default false,
  launch_order int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index localities_center_idx on public.localities using gist (center);
create index localities_pincodes_idx on public.localities using gin (pincodes);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_url text,
  bio text check (char_length(bio) <= 600),
  role public.user_role not null default 'member',
  account_type public.account_type not null default 'individual',
  account_status public.account_status not null default 'active',
  suspended_reason text,
  email_verified_at timestamptz,
  phone text check (phone is null or phone ~ '^\+91[6-9][0-9]{9}$'),
  phone_verified_at timestamptz,
  identity_status public.verification_status not null default 'unverified',
  identity_provider_ref text,
  home_locality_id uuid references public.localities (id) on delete set null,
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

create table public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  label text not null default 'Home',
  address_line text not null check (char_length(address_line) between 5 and 300),
  landmark text,
  locality_id uuid not null references public.localities (id),
  city text not null default 'Chennai',
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  location extensions.geography(point, 4326) not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index user_addresses_user_idx on public.user_addresses (user_id);
create unique index user_addresses_one_default on public.user_addresses (user_id) where is_default;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  business_name text not null check (char_length(business_name) between 2 and 120),
  description text check (char_length(description) <= 1000),
  verification_status public.verification_status not null default 'unverified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index phone_verifications_user_idx on public.phone_verifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9_]+$'),
  parent_id uuid references public.categories (id) on delete set null,
  description text,
  icon text,
  is_active boolean not null default true,
  -- Categories with regulatory requirements (e.g. motorcycles) stay disabled until an admin enables them.
  requires_admin_enablement boolean not null default false,
  regulatory_notes text,
  schema_definition jsonb not null default '{"fields": []}'::jsonb,
  pricing_units public.rental_unit[] not null default '{day}',
  damage_policy jsonb not null default '{}'::jsonb,
  cleaning_supported boolean not null default false,
  high_value_threshold_paise bigint not null default 2500000,
  display_order int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete set null,
  category_id uuid references public.categories (id),
  name text not null default '' check (char_length(name) <= 140),
  description text not null default '' check (char_length(description) <= 4000),
  brand text check (char_length(brand) <= 80),
  model text check (char_length(model) <= 80),
  condition public.product_condition,
  product_age_months int check (product_age_months is null or product_age_months between 0 and 600),
  original_value_paise bigint check (original_value_paise is null or original_value_paise >= 0),
  estimated_value_paise bigint check (estimated_value_paise is null or estimated_value_paise >= 0),
  rental_price_paise bigint check (rental_price_paise is null or rental_price_paise > 0),
  rental_unit public.rental_unit not null default 'day',
  price_hour_paise bigint check (price_hour_paise is null or price_hour_paise > 0),
  price_day_paise bigint check (price_day_paise is null or price_day_paise > 0),
  price_week_paise bigint check (price_week_paise is null or price_week_paise > 0),
  price_month_paise bigint check (price_month_paise is null or price_month_paise > 0),
  min_duration_hours int not null default 24 check (min_duration_hours >= 1),
  max_duration_hours int not null default 720 check (max_duration_hours >= 1),
  security_deposit_paise bigint not null default 0 check (security_deposit_paise >= 0),
  late_fee_per_day_paise bigint not null default 0 check (late_fee_per_day_paise >= 0),
  cleaning_fee_paise bigint not null default 0 check (cleaning_fee_paise >= 0),
  cleaning_responsibility text not null default 'owner' check (cleaning_responsibility in ('owner', 'renter', 'platform_partner')),
  fulfilment_options text[] not null default '{renter_pickup}',
  delivery_fee_paise bigint not null default 0 check (delivery_fee_paise >= 0),
  cancellation_policy text not null default 'moderate' check (cancellation_policy in ('flexible', 'moderate', 'strict')),
  accessories text[] not null default '{}',
  existing_damage text check (char_length(existing_damage) <= 1000),
  status public.product_status not null default 'draft',
  moderation_note text,
  location_id uuid references public.user_addresses (id) on delete set null,
  locality_id uuid references public.localities (id),
  -- Public, deliberately imprecise location (snapped to a ~500 m grid). Exact address stays in user_addresses.
  approx_location extensions.geography(point, 4326),
  ai_assisted boolean not null default false,
  ai_fields_confirmed_at timestamptz,
  wizard_step int not null default 1,
  published_at timestamptz,
  view_count int not null default 0,
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(brand, '') || ' ' || coalesce(model, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_duration_range check (max_duration_hours >= min_duration_hours),
  constraint products_fulfilment_valid check (fulfilment_options <@ array['renter_pickup', 'owner_delivery', 'platform_delivery', 'partner_delivery']::text[])
);
create index products_owner_idx on public.products (owner_id);
create index products_status_idx on public.products (status, published_at desc);
create index products_category_idx on public.products (category_id) where status = 'published';
create index products_locality_idx on public.products (locality_id) where status = 'published';
create index products_location_idx on public.products using gist (approx_location);
create index products_search_idx on public.products using gin (search_vector);
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);
create index products_price_idx on public.products (rental_price_paise) where status = 'published';

create table public.product_attributes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  attribute_key text not null check (attribute_key ~ '^[a-z0-9_]+$'),
  attribute_value jsonb,
  source text not null default 'owner' check (source in ('ai', 'owner', 'admin')),
  verification_status text not null default 'owner_confirmed' check (verification_status in ('ai_suggested', 'owner_confirmed', 'admin_verified')),
  confidence text check (confidence in ('low', 'medium', 'high')),
  is_private boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (product_id, attribute_key)
);
create index product_attributes_lookup_idx on public.product_attributes (attribute_key, (attribute_value #>> '{}'));

create table public.product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  media_type public.media_type not null,
  source_type public.media_source not null,
  storage_bucket text,
  storage_path text,
  media_url text not null,
  thumbnail_url text,
  caption text check (char_length(caption) <= 200),
  display_order int not null default 0,
  width int,
  height int,
  created_at timestamptz not null default now()
);
create index product_media_product_idx on public.product_media (product_id, media_type, display_order);

create table public.product_availability (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null,
  availability_status text not null default 'blocked' check (availability_status in ('blocked', 'maintenance')),
  note text,
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);
create index product_availability_idx on public.product_availability using gist (product_id, tstzrange(start_at, end_at, '[)'));

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  owner_id uuid not null references public.profiles (id),
  renter_id uuid not null references public.profiles (id),
  start_at timestamptz not null,
  end_at timestamptz not null,
  period tstzrange generated always as (tstzrange(start_at, end_at, '[)')) stored,
  rental_unit public.rental_unit not null,
  rental_units int not null check (rental_units > 0),
  rental_amount_paise bigint not null check (rental_amount_paise >= 0),
  deposit_amount_paise bigint not null default 0 check (deposit_amount_paise >= 0),
  delivery_fee_paise bigint not null default 0 check (delivery_fee_paise >= 0),
  cleaning_fee_paise bigint not null default 0 check (cleaning_fee_paise >= 0),
  service_fee_paise bigint not null default 0 check (service_fee_paise >= 0),
  platform_fee_paise bigint not null default 0 check (platform_fee_paise >= 0),
  owner_payout_paise bigint not null default 0 check (owner_payout_paise >= 0),
  total_amount_paise bigint not null check (total_amount_paise >= 0),
  fulfilment_method text not null default 'renter_pickup',
  cleaning_responsibility text not null default 'owner',
  booking_status public.booking_status not null default 'REQUESTED',
  price_snapshot jsonb not null default '{}'::jsonb,
  renter_note text check (char_length(renter_note) <= 1000),
  cancellation_reason text,
  cancelled_by uuid references public.profiles (id),
  risk_assessment jsonb not null default '{}'::jsonb,
  requires_manual_review boolean not null default false,
  manual_review_status text check (manual_review_status in ('pending', 'approved', 'declined')),
  accepted_at timestamptz,
  confirmed_at timestamptz,
  started_at timestamptz,
  return_requested_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_dates check (end_at > start_at),
  constraint bookings_not_self check (owner_id <> renter_id),
  -- Database-level double-booking guard: committed reservations for one product can never overlap.
  constraint bookings_no_overlap exclude using gist (product_id with =, period with &&)
    where (booking_status in ('OWNER_ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'HANDOVER_PENDING', 'ACTIVE', 'RETURN_REQUESTED', 'RETURN_INSPECTION', 'DISPUTE_OPEN'))
);
create index bookings_owner_idx on public.bookings (owner_id, created_at desc);
create index bookings_renter_idx on public.bookings (renter_id, created_at desc);
create index bookings_product_idx on public.bookings (product_id, booking_status);
create index bookings_status_idx on public.bookings (booking_status);

create table public.booking_status_history (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  from_status public.booking_status,
  to_status public.booking_status not null,
  actor_id uuid references public.profiles (id),
  note text,
  created_at timestamptz not null default now()
);
create index booking_status_history_idx on public.booking_status_history (booking_id, created_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  provider text not null,
  is_sandbox boolean not null,
  provider_order_id text,
  provider_transaction_id text,
  provider_refund_id text,
  related_payment_id uuid references public.payments (id),
  amount_paise bigint not null check (amount_paise >= 0),
  currency text not null default 'INR',
  payment_type public.payment_type not null,
  payment_status public.payment_status not null default 'created',
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_booking_idx on public.payments (booking_id);
create unique index payments_provider_txn_idx on public.payments (provider, provider_transaction_id) where provider_transaction_id is not null;

-- Analytics-ready, append-only ledger. Refundable deposits are tracked but are never platform revenue.
create table public.ledger_entries (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id),
  payment_id uuid references public.payments (id),
  entry_type text not null check (entry_type in (
    'rental_charge', 'service_fee', 'delivery_fee', 'cleaning_fee', 'platform_commission', 'owner_earning',
    'deposit_collected', 'deposit_refunded', 'deposit_deduction', 'rental_refund', 'payment_processing_fee', 'support_cost'
  )),
  party text not null check (party in ('renter', 'owner', 'platform', 'payment_provider')),
  amount_paise bigint not null,
  is_platform_revenue boolean not null default false,
  description text,
  created_at timestamptz not null default now()
);
create index ledger_booking_idx on public.ledger_entries (booking_id);
create index ledger_type_idx on public.ledger_entries (entry_type, created_at);

create table public.handover_records (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  stage public.handover_stage not null,
  submitted_by uuid not null references public.profiles (id),
  party text not null check (party in ('owner', 'renter')),
  evidence_paths text[] not null default '{}',
  checklist_data jsonb not null default '{}'::jsonb,
  confirmation_status text not null default 'submitted' check (confirmation_status in ('submitted', 'confirmed', 'disputed')),
  created_at timestamptz not null default now(),
  unique (booking_id, stage, party)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  reviewer_id uuid not null references public.profiles (id),
  reviewee_id uuid references public.profiles (id),
  product_id uuid not null references public.products (id),
  review_type public.review_type not null,
  rating smallint not null check (rating between 1 and 5),
  criteria jsonb not null default '{}'::jsonb,
  review_text text check (char_length(review_text) <= 2000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (booking_id, reviewer_id, review_type)
);
create index reviews_reviewee_idx on public.reviews (reviewee_id, review_type);
create index reviews_product_idx on public.reviews (product_id, review_type);

create table public.damage_claims (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  raised_by uuid not null references public.profiles (id),
  claim_type public.claim_type not null,
  claim_description text not null check (char_length(claim_description) between 10 and 3000),
  evidence_paths text[] not null default '{}',
  estimated_cost_paise bigint not null check (estimated_cost_paise >= 0),
  renter_response text check (renter_response in ('accept', 'contest')),
  renter_response_text text check (char_length(renter_response_text) <= 3000),
  renter_evidence_paths text[] not null default '{}',
  resolution_status public.claim_status not null default 'open',
  resolution_amount_paise bigint check (resolution_amount_paise >= 0),
  resolution_note text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index damage_claims_one_open on public.damage_claims (booking_id)
  where resolution_status in ('open', 'renter_responded', 'under_review');

create table public.dispute_events (
  id bigint generated always as identity primary key,
  claim_id uuid not null references public.damage_claims (id) on delete cascade,
  booking_id uuid not null references public.bookings (id),
  actor_id uuid references public.profiles (id),
  action text not null,
  note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.risk_appeals (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id),
  user_id uuid not null references public.profiles (id),
  message text not null check (char_length(message) between 10 and 2000),
  status text not null default 'open' check (status in ('open', 'accepted', 'declined')),
  admin_note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Communication
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  content text not null check (char_length(content) between 1 and 2000),
  attachment_paths text[] not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  notification_type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id),
  target_type text not null check (target_type in ('review', 'user', 'product', 'message')),
  target_id uuid not null,
  reason text not null check (reason in ('abusive', 'fraud', 'fake_review', 'unsafe', 'spam', 'privacy', 'other')),
  details text check (char_length(details) <= 2000),
  status public.report_status not null default 'open',
  resolved_by uuid references public.profiles (id),
  resolution_note text,
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

-- ---------------------------------------------------------------------------
-- Platform
-- ---------------------------------------------------------------------------
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);

create table public.render_jobs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  template_id text not null check (template_id in ('product_showcase', 'condition_showcase', 'clothing_showcase', 'electronics_showcase')),
  input_props jsonb not null,
  status public.render_status not null default 'queued',
  progress numeric(4, 3) not null default 0,
  error text,
  attempts int not null default 0,
  output_path text,
  media_id uuid references public.product_media (id) on delete set null,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index render_jobs_queue_idx on public.render_jobs (status, created_at) where status in ('queued', 'rendering');

create table public.analytics_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('search', 'product_view', 'booking_request', 'listing_created', 'listing_published')),
  user_id uuid references public.profiles (id) on delete set null,
  product_id uuid references public.products (id) on delete set null,
  locality_id uuid references public.localities (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index analytics_events_type_idx on public.analytics_events (event_type, created_at);
