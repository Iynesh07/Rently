-- Adds an owner filter to search_products (used by public member profiles).
drop function if exists public.search_products(double precision, double precision, double precision, text, text, bigint, bigint, public.product_condition[], timestamptz, timestamptz, numeric, numeric, boolean, boolean, uuid, text, text, int, int);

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
  p_offset int default 0,
  p_owner_id uuid default null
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
      and (p_owner_id is null or p.owner_id = p_owner_id)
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

revoke execute on function public.search_products from public;
grant execute on function public.search_products to anon, authenticated, service_role;
