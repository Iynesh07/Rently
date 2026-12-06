-- Marketplace metrics for the admin dashboard (service role only). Built on completed transactions.
create or replace function public.admin_metrics(p_since timestamptz default now() - interval '90 days')
returns jsonb language sql stable security definer set search_path = '' as $$
  with
  b as (select * from public.bookings where created_at >= p_since),
  completed as (select * from b where booking_status = 'COMPLETED'),
  ledger as (select l.* from public.ledger_entries l join b on b.id = l.booking_id),
  ev as (select * from public.analytics_events where created_at >= p_since)
  select jsonb_build_object(
    'users', jsonb_build_object(
      'total', (select count(*) from public.profiles),
      'verified', (select count(*) from public.profiles where email_verified_at is not null and phone_verified_at is not null),
      'identity_pending', (select count(*) from public.profiles where identity_status = 'pending'),
      'suspended', (select count(*) from public.profiles where account_status = 'suspended')
    ),
    'supply', jsonb_build_object(
      'owners_total', (select count(distinct owner_id) from public.products where status <> 'draft'),
      'owners_active', (select count(distinct owner_id) from public.products where status = 'published'),
      'listings_active', (select count(*) from public.products where status = 'published'),
      'listings_pending', (select count(*) from public.products where status = 'pending_review'),
      'approval_rate', (select round(avg(case when status = 'published' then 1 when status in ('rejected', 'changes_requested') then 0 end)::numeric, 3) from public.products where status in ('published', 'rejected', 'changes_requested')),
      'by_category', (select coalesce(jsonb_object_agg(c.name, n), '{}'::jsonb) from (select category_id, count(*) n from public.products where status = 'published' group by 1) x join public.categories c on c.id = x.category_id),
      'by_locality', (select coalesce(jsonb_object_agg(l.name, n), '{}'::jsonb) from (select locality_id, count(*) n from public.products where status = 'published' group by 1) x join public.localities l on l.id = x.locality_id)
    ),
    'demand', jsonb_build_object(
      'searches', (select count(*) from ev where event_type = 'search'),
      'product_views', (select count(*) from ev where event_type = 'product_view'),
      'booking_requests', (select count(*) from ev where event_type = 'booking_request'),
      'completed', (select count(*) from completed),
      'cancelled', (select count(*) from b where booking_status in ('CANCELLED', 'REFUNDED')),
      'view_to_request', (select case when count(*) filter (where event_type = 'product_view') = 0 then null else round((count(*) filter (where event_type = 'booking_request'))::numeric / count(*) filter (where event_type = 'product_view'), 4) end from ev)
    ),
    'trust', jsonb_build_object(
      'avg_owner_rating', (select round(avg(rating)::numeric, 2) from public.reviews where review_type = 'renter_to_owner' and created_at >= p_since),
      'avg_renter_rating', (select round(avg(rating)::numeric, 2) from public.reviews where review_type = 'owner_to_renter' and created_at >= p_since),
      'on_time_return_rate', (select round(avg(case when return_requested_at <= end_at + interval '1 hour' then 1 else 0 end)::numeric, 3) from completed where return_requested_at is not null),
      'claims', (select count(*) from public.damage_claims c join b on b.id = c.booking_id),
      'open_disputes', (select count(*) from public.bookings where booking_status = 'DISPUTE_OPEN'),
      'claim_rate', (select case when count(*) = 0 then null else round((select count(*) from public.damage_claims c join completed cc on cc.id = c.booking_id)::numeric / count(*), 4) end from completed)
    ),
    'economics', jsonb_build_object(
      'gross_rental_value_paise', (select coalesce(sum(rental_amount_paise), 0) from completed),
      'platform_revenue_paise', (select coalesce(sum(amount_paise), 0) from ledger where is_platform_revenue),
      'commission_paise', (select coalesce(sum(amount_paise), 0) from ledger where entry_type = 'platform_commission'),
      'avg_rental_value_paise', (select coalesce(round(avg(rental_amount_paise)), 0) from completed),
      'deposits_held_paise', (select coalesce(sum(amount_paise), 0) from ledger where entry_type = 'deposit_collected') - (select coalesce(sum(amount_paise), 0) from ledger where entry_type in ('deposit_refunded', 'deposit_deduction')),
      'refunds_paise', (select coalesce(sum(amount_paise), 0) from ledger where entry_type = 'rental_refund'),
      'payment_costs_paise', (select coalesce(sum(amount_paise), 0) from ledger where entry_type = 'payment_processing_fee'),
      'support_costs_paise', (select coalesce(sum(amount_paise), 0) from ledger where entry_type = 'support_cost')
    ),
    'retention', jsonb_build_object(
      'repeat_renters', (select count(*) from (select renter_id from completed group by 1 having count(*) > 1) x),
      'repeat_owners', (select count(*) from (select owner_id from completed group by 1 having count(*) > 1) x),
      'renters_with_completed', (select count(distinct renter_id) from completed)
    )
  );
$$;
revoke execute on function public.admin_metrics from public, anon, authenticated;
grant execute on function public.admin_metrics to service_role;
