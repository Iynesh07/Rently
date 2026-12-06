-- Rently functions, triggers and read models

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['localities','profiles','businesses','categories','products','bookings','payments','damage_claims','render_jobs'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and account_status = 'active'
  );
$$;

create or replace function public.is_booking_participant(p_booking_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.bookings b
    where b.id = p_booking_id and auth.uid() in (b.owner_id, b.renter_id)
  );
$$;

create or replace function public.owns_product(p_product_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.products where id = p_product_id and owner_id = auth.uid());
$$;

create or replace function public.product_is_public(p_product_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.products where id = p_product_id and status = 'published');
$$;

-- ---------------------------------------------------------------------------
-- Auth -> profile sync
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email_verified_at)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    new.email_confirmed_at
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_confirmed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is distinct from old.email_confirmed_at then
    update public.profiles set email_verified_at = new.email_confirmed_at where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email_confirmed_at on auth.users
  for each row execute function public.handle_user_email_confirmed();

-- ---------------------------------------------------------------------------
-- Product location privacy: derive locality + approximate point from the private address
-- ---------------------------------------------------------------------------
create or replace function public.products_derive_location()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  addr record;
begin
  if new.location_id is null then
    new.approx_location := null;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.location_id is not distinct from old.location_id and new.approx_location is not null then
    return new;
  end if;
  select a.user_id, a.locality_id, a.location into addr from public.user_addresses a where a.id = new.location_id;
  if addr is null or addr.user_id <> new.owner_id then
    raise exception 'Pickup location must belong to the product owner' using errcode = '42501';
  end if;
  new.locality_id := addr.locality_id;
  -- ~0.005 degrees is roughly 550 m in Chennai: enough for distance, never a doorstep.
  new.approx_location := extensions.st_snaptogrid(addr.location::extensions.geometry, 0.005)::extensions.geography;
  return new;
end;
$$;

create trigger products_location
  before insert or update of location_id, owner_id on public.products
  for each row execute function public.products_derive_location();

-- ---------------------------------------------------------------------------
-- Booking state machine (defence in depth; the application enforces the same rules and actor permissions)
-- ---------------------------------------------------------------------------
create or replace function public.booking_transition_allowed(p_from public.booking_status, p_to public.booking_status)
returns boolean language sql immutable set search_path = '' as $$
  select (p_from, p_to) in (
    ('DRAFT'::public.booking_status, 'REQUESTED'::public.booking_status),
    ('DRAFT', 'CANCELLED'),
    ('REQUESTED', 'OWNER_ACCEPTED'),
    ('REQUESTED', 'CANCELLED'),
    ('OWNER_ACCEPTED', 'PAYMENT_PENDING'),
    ('OWNER_ACCEPTED', 'CANCELLED'),
    ('PAYMENT_PENDING', 'CONFIRMED'),
    ('PAYMENT_PENDING', 'CANCELLED'),
    ('CONFIRMED', 'HANDOVER_PENDING'),
    ('CONFIRMED', 'REFUND_PENDING'),
    ('HANDOVER_PENDING', 'ACTIVE'),
    ('HANDOVER_PENDING', 'REFUND_PENDING'),
    ('ACTIVE', 'RETURN_REQUESTED'),
    ('ACTIVE', 'DISPUTE_OPEN'),
    ('RETURN_REQUESTED', 'RETURN_INSPECTION'),
    ('RETURN_REQUESTED', 'DISPUTE_OPEN'),
    ('RETURN_INSPECTION', 'COMPLETED'),
    ('RETURN_INSPECTION', 'DISPUTE_OPEN'),
    ('DISPUTE_OPEN', 'COMPLETED'),
    ('REFUND_PENDING', 'REFUNDED')
  );
$$;

create or replace function public.bookings_enforce_transition()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.booking_status not in ('DRAFT', 'REQUESTED') then
      raise exception 'Bookings must start as DRAFT or REQUESTED' using errcode = '23514';
    end if;
    insert into public.booking_status_history (booking_id, from_status, to_status, actor_id)
    values (new.id, null, new.booking_status, coalesce(auth.uid(), new.renter_id));
    return new;
  end if;

  if new.booking_status is distinct from old.booking_status then
    if not public.booking_transition_allowed(old.booking_status, new.booking_status) then
      raise exception 'Invalid booking transition % -> %', old.booking_status, new.booking_status using errcode = '23514';
    end if;
    case new.booking_status
      when 'OWNER_ACCEPTED' then new.accepted_at := now();
      when 'CONFIRMED' then new.confirmed_at := now();
      when 'ACTIVE' then new.started_at := now();
      when 'RETURN_REQUESTED' then new.return_requested_at := now();
      when 'COMPLETED' then new.completed_at := now();
      else null;
    end case;
    insert into public.booking_status_history (booking_id, from_status, to_status, actor_id, note)
    values (new.id, old.booking_status, new.booking_status, auth.uid(), current_setting('rently.transition_note', true));
  end if;

  -- Pricing and parties are immutable once requested.
  if (new.product_id, new.owner_id, new.renter_id, new.start_at, new.end_at, new.rental_amount_paise, new.deposit_amount_paise, new.total_amount_paise)
     is distinct from
     (old.product_id, old.owner_id, old.renter_id, old.start_at, old.end_at, old.rental_amount_paise, old.deposit_amount_paise, old.total_amount_paise) then
    raise exception 'Booking parties, dates and amounts cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger bookings_transition_insert
  after insert on public.bookings
  for each row execute function public.bookings_enforce_transition();
create trigger bookings_transition_update
  before update on public.bookings
  for each row execute function public.bookings_enforce_transition();

create or replace function public.bookings_create_conversation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.conversations (booking_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger bookings_conversation
  after insert on public.bookings
  for each row execute function public.bookings_create_conversation();

-- Is a product free for [p_start, p_end)? Considers committed bookings and owner-blocked ranges.
create or replace function public.product_is_available(p_product_id uuid, p_start timestamptz, p_end timestamptz, p_ignore_booking uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.bookings b
    where b.product_id = p_product_id
      and (p_ignore_booking is null or b.id <> p_ignore_booking)
      and b.booking_status in ('OWNER_ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'HANDOVER_PENDING', 'ACTIVE', 'RETURN_REQUESTED', 'RETURN_INSPECTION', 'DISPUTE_OPEN')
      and b.period && tstzrange(p_start, p_end, '[)')
  ) and not exists (
    select 1 from public.product_availability a
    where a.product_id = p_product_id
      and tstzrange(a.start_at, a.end_at, '[)') && tstzrange(p_start, p_end, '[)')
  );
$$;

-- Busy ranges for the public calendar (no renter identity).
create or replace function public.product_busy_ranges(p_product_id uuid, p_from timestamptz, p_to timestamptz)
returns table (start_at timestamptz, end_at timestamptz, kind text)
language sql stable security definer set search_path = '' as $$
  select b.start_at, b.end_at, 'booked'::text
  from public.bookings b
  join public.products p on p.id = b.product_id and p.status = 'published'
  where b.product_id = p_product_id
    and b.booking_status in ('OWNER_ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'HANDOVER_PENDING', 'ACTIVE', 'RETURN_REQUESTED', 'RETURN_INSPECTION', 'DISPUTE_OPEN')
    and b.period && tstzrange(p_from, p_to, '[)')
  union all
  select a.start_at, a.end_at, a.availability_status
  from public.product_availability a
  join public.products p on p.id = a.product_id and p.status = 'published'
  where a.product_id = p_product_id
    and tstzrange(a.start_at, a.end_at, '[)') && tstzrange(p_from, p_to, '[)')
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- Review + handover integrity (applies even to service-role writes)
-- ---------------------------------------------------------------------------
create or replace function public.reviews_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  b record;
begin
  select * into b from public.bookings where id = new.booking_id;
  if b is null or b.booking_status <> 'COMPLETED' then
    raise exception 'Reviews are only allowed for completed bookings' using errcode = '42501';
  end if;
  if new.product_id <> b.product_id then
    raise exception 'Review product does not match booking' using errcode = '23514';
  end if;
  if new.review_type = 'owner_to_renter' and not (new.reviewer_id = b.owner_id and new.reviewee_id = b.renter_id) then
    raise exception 'Only the owner can review the renter' using errcode = '42501';
  elsif new.review_type = 'renter_to_owner' and not (new.reviewer_id = b.renter_id and new.reviewee_id = b.owner_id) then
    raise exception 'Only the renter can review the owner' using errcode = '42501';
  elsif new.review_type = 'product' and not (new.reviewer_id = b.renter_id and new.reviewee_id is null) then
    raise exception 'Only the renter can review the product' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger reviews_validate before insert on public.reviews
  for each row execute function public.reviews_validate();

create or replace function public.handover_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  b record;
begin
  select * into b from public.bookings where id = new.booking_id;
  if b is null then
    raise exception 'Booking not found';
  end if;
  if not ((new.party = 'owner' and new.submitted_by = b.owner_id) or (new.party = 'renter' and new.submitted_by = b.renter_id)) then
    raise exception 'Only booking participants can submit handover evidence' using errcode = '42501';
  end if;
  if new.stage = 'handover' and b.booking_status not in ('CONFIRMED', 'HANDOVER_PENDING') then
    raise exception 'Handover evidence can only be recorded after confirmation' using errcode = '23514';
  end if;
  if new.stage = 'return' and b.booking_status not in ('ACTIVE', 'RETURN_REQUESTED', 'RETURN_INSPECTION') then
    raise exception 'Return evidence can only be recorded for an active rental' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger handover_validate before insert on public.handover_records
  for each row execute function public.handover_validate();

-- Payments and ledger are append-only from the application's perspective; amounts never change.
create or replace function public.payments_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.amount_paise <> old.amount_paise or new.booking_id <> old.booking_id or new.payment_type <> old.payment_type then
    raise exception 'Payment amount, booking and type are immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger payments_guard before update on public.payments for each row execute function public.payments_guard();

create or replace function public.ledger_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Ledger entries are append-only' using errcode = '42501';
end;
$$;
create trigger ledger_no_update before update or delete on public.ledger_entries for each row execute function public.ledger_append_only();
create trigger audit_no_update before update or delete on public.audit_logs for each row execute function public.ledger_append_only();

-- ---------------------------------------------------------------------------
-- Reputation read models (aggregates only; never expose reviewer private data)
-- ---------------------------------------------------------------------------
create or replace view public.owner_reputation as
select
  p.id as user_id,
  (select count(*) from public.bookings b where b.owner_id = p.id and b.booking_status = 'COMPLETED')::int as completed_rentals,
  (select round(avg(r.rating)::numeric, 2) from public.reviews r where r.reviewee_id = p.id and r.review_type = 'renter_to_owner' and not r.is_hidden) as avg_rating,
  (select count(*) from public.reviews r where r.reviewee_id = p.id and r.review_type = 'renter_to_owner' and not r.is_hidden)::int as review_count
from public.profiles p;

create or replace view public.renter_reputation as
select
  p.id as user_id,
  (select count(*) from public.bookings b where b.renter_id = p.id and b.booking_status = 'COMPLETED')::int as completed_rentals,
  (select round(avg(r.rating)::numeric, 2) from public.reviews r where r.reviewee_id = p.id and r.review_type = 'owner_to_renter' and not r.is_hidden) as avg_rating,
  (select count(*) from public.reviews r where r.reviewee_id = p.id and r.review_type = 'owner_to_renter' and not r.is_hidden)::int as review_count,
  (select round(avg(case when b.return_requested_at <= b.end_at + interval '1 hour' then 1 else 0 end)::numeric, 3)
     from public.bookings b where b.renter_id = p.id and b.booking_status = 'COMPLETED' and b.return_requested_at is not null) as on_time_return_rate
from public.profiles p;

create or replace view public.product_reputation as
select
  pr.id as product_id,
  (select count(*) from public.bookings b where b.product_id = pr.id and b.booking_status = 'COMPLETED')::int as completed_rentals,
  (select round(avg(r.rating)::numeric, 2) from public.reviews r where r.product_id = pr.id and r.review_type = 'product' and not r.is_hidden) as avg_rating,
  (select count(*) from public.reviews r where r.product_id = pr.id and r.review_type = 'product' and not r.is_hidden)::int as review_count
from public.products pr;

-- Safe public projection of a profile. Phone, email and identity references are never included.
create or replace view public.public_profiles as
select
  p.id,
  trim(split_part(p.full_name, ' ', 1) || case when position(' ' in trim(p.full_name)) > 0
    then ' ' || left(split_part(trim(p.full_name), ' ', array_length(string_to_array(trim(p.full_name), ' '), 1)), 1) || '.' else '' end) as display_name,
  p.avatar_url,
  p.bio,
  p.account_type,
  p.email_verified_at is not null as email_verified,
  p.phone_verified_at is not null as phone_verified,
  p.identity_status = 'verified' as identity_verified,
  date_trunc('month', p.created_at) as member_since,
  l.name as home_locality,
  bz.business_name,
  bz.verification_status = 'verified' as business_verified
from public.profiles p
left join public.localities l on l.id = p.home_locality_id
left join public.businesses bz on bz.owner_id = p.id
where p.account_status = 'active';

-- ---------------------------------------------------------------------------
-- Discovery
-- ---------------------------------------------------------------------------
create or replace function public.search_products(
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km double precision default 5,
  p_query text default null,
  p_category_slug text default null,
  p_min_price bigint default null,
  p_max_price bigint default null,
  p_conditions public.product_condition[] default null,
  p_start timestamptz default null,
  p_end timestamptz default null,
  p_min_owner_rating numeric default null,
  p_min_product_rating numeric default null,
  p_with_video boolean default false,
  p_delivery boolean default false,
  p_locality_id uuid default null,
  p_pincode text default null,
  p_sort text default 'recommended',
  p_limit int default 24,
  p_offset int default 0
)
returns table (
  id uuid,
  name text,
  brand text,
  model text,
  category_slug text,
  category_name text,
  rental_price_paise bigint,
  rental_unit public.rental_unit,
  security_deposit_paise bigint,
  condition public.product_condition,
  locality_name text,
  distance_km numeric,
  owner_id uuid,
  owner_name text,
  owner_rating numeric,
  owner_review_count int,
  product_rating numeric,
  product_review_count int,
  completed_rentals int,
  primary_image_url text,
  has_video boolean,
  has_spin360 boolean,
  fulfilment_options text[],
  published_at timestamptz,
  total_count bigint
)
language sql stable security definer set search_path = '' as $$
  with origin as (
    select case when p_lat is not null and p_lng is not null
      then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography end as g
  ),
  base as (
    select
      p.*,
      c.slug as c_slug,
      c.name as c_name,
      l.name as l_name,
      case when o.g is not null and p.approx_location is not null
        then round((extensions.st_distance(p.approx_location, o.g) / 1000.0)::numeric, 1) end as dist,
      orp.avg_rating as o_rating,
      orp.review_count as o_count,
      prp.avg_rating as p_rating,
      prp.review_count as p_count,
      prp.completed_rentals as p_completed
    from public.products p
    cross join origin o
    join public.categories c on c.id = p.category_id and c.is_active
    join public.localities l on l.id = p.locality_id and l.is_enabled
    join public.profiles op on op.id = p.owner_id and op.account_status = 'active'
    left join public.owner_reputation orp on orp.user_id = p.owner_id
    left join public.product_reputation prp on prp.product_id = p.id
    where p.status = 'published'
      and (o.g is null or p_radius_km is null or extensions.st_dwithin(p.approx_location, o.g, p_radius_km * 1000))
      and (p_query is null or p_query = '' or p.search_vector @@ websearch_to_tsquery('simple', p_query)
           or p.name operator(extensions.%) p_query or p.brand ilike '%' || p_query || '%')
      and (p_category_slug is null or c.slug = p_category_slug)
      and (p_min_price is null or p.rental_price_paise >= p_min_price)
      and (p_max_price is null or p.rental_price_paise <= p_max_price)
      and (p_conditions is null or p.condition = any (p_conditions))
      and (p_locality_id is null or p.locality_id = p_locality_id)
      and (p_pincode is null or p_pincode = any (l.pincodes))
      and (not p_delivery or p.fulfilment_options && array['owner_delivery', 'platform_delivery', 'partner_delivery'])
      and (p_min_owner_rating is null or coalesce(orp.avg_rating, 0) >= p_min_owner_rating)
      and (p_min_product_rating is null or coalesce(prp.avg_rating, 0) >= p_min_product_rating)
      and (not p_with_video or exists (select 1 from public.product_media m where m.product_id = p.id and m.media_type in ('video', 'spin360_frame')))
      and (p_start is null or p_end is null or public.product_is_available(p.id, p_start, p_end))
  )
  select
    b.id, b.name, b.brand, b.model, b.c_slug, b.c_name, b.rental_price_paise, b.rental_unit, b.security_deposit_paise,
    b.condition, b.l_name, b.dist, b.owner_id,
    (select pp.display_name from public.public_profiles pp where pp.id = b.owner_id),
    b.o_rating, coalesce(b.o_count, 0), b.p_rating, coalesce(b.p_count, 0), coalesce(b.p_completed, 0),
    (select coalesce(m.thumbnail_url, m.media_url) from public.product_media m
       where m.product_id = b.id and m.media_type = 'image' order by m.display_order, m.created_at limit 1),
    exists (select 1 from public.product_media m where m.product_id = b.id and m.media_type = 'video'),
    exists (select 1 from public.product_media m where m.product_id = b.id and m.media_type = 'spin360_frame'),
    b.fulfilment_options, b.published_at,
    count(*) over ()
  from base b
  order by
    case when p_sort = 'nearest' then b.dist end asc nulls last,
    case when p_sort = 'price_asc' then b.rental_price_paise end asc,
    case when p_sort = 'rating' then coalesce(b.p_rating, 0) end desc,
    case when p_sort = 'recent' then b.published_at end desc,
    case when p_sort = 'recommended' then
      coalesce(b.p_rating, 3.5) * 0.4 + coalesce(b.o_rating, 3.5) * 0.3
      + least(coalesce(b.p_completed, 0), 10) * 0.05 - coalesce(b.dist, 0) * 0.08 end desc,
    b.published_at desc
  limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0);
$$;

-- Exact pickup address for a booking participant, only once the booking is confirmed.
create or replace function public.get_booking_pickup_details(p_booking_id uuid)
returns table (address_line text, landmark text, pincode text, locality text, lat double precision, lng double precision)
language plpgsql stable security definer set search_path = '' as $$
declare
  b record;
begin
  select bk.*, pr.location_id into b
  from public.bookings bk join public.products pr on pr.id = bk.product_id
  where bk.id = p_booking_id;
  if b is null or auth.uid() not in (b.owner_id, b.renter_id) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if b.booking_status not in ('CONFIRMED', 'HANDOVER_PENDING', 'ACTIVE', 'RETURN_REQUESTED', 'RETURN_INSPECTION') then
    return;
  end if;
  return query
    select a.address_line, a.landmark, a.pincode, l.name,
           extensions.st_y(a.location::extensions.geometry), extensions.st_x(a.location::extensions.geometry)
    from public.user_addresses a join public.localities l on l.id = a.locality_id
    where a.id = b.location_id;
end;
$$;

-- Which enabled locality contains a point (for service-area checks).
create or replace function public.locality_for_point(p_lat double precision, p_lng double precision)
returns table (id uuid, name text, distance_km numeric, is_enabled boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name,
    round((extensions.st_distance(l.center, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography) / 1000.0)::numeric, 2),
    l.is_enabled
  from public.localities l
  where case when l.boundary is not null
    then extensions.st_covers(l.boundary, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography)
    else extensions.st_dwithin(l.center, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, l.radius_km * 1000) end
  order by 3
  limit 1;
$$;

create or replace function public.increment_product_view(p_product_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.products set view_count = view_count + 1 where id = p_product_id and status = 'published';
$$;
