-- Row Level Security. Default deny: every table has RLS enabled; only listed policies grant access.
-- Sensitive writes (bookings, payments, ledger, claims, handovers, reviews, moderation) happen only on the
-- server with the service role after explicit authorisation checks, so clients get no write policies there.

do $$
declare t text;
begin
  foreach t in array array[
    'localities','profiles','user_addresses','businesses','phone_verifications','categories','products',
    'product_attributes','product_media','product_availability','bookings','booking_status_history','payments',
    'ledger_entries','handover_records','reviews','damage_claims','dispute_events','risk_appeals','conversations',
    'messages','notifications','reports','platform_settings','audit_logs','render_jobs','analytics_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Reference data -------------------------------------------------------------
create policy "localities readable" on public.localities for select using (true);
create policy "categories readable" on public.categories for select using (true);
create policy "public settings readable" on public.platform_settings for select
  using (key in ('commission_percent', 'service_fee_percent', 'launch_message', 'risk_policy', 'require_listing_review'));

-- Profiles ---------------------------------------------------------------------
create policy "own profile readable" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own profile updatable" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- Column-level: users may only edit presentational fields. Role, status and verification are server-managed.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, avatar_url, bio, home_locality_id, account_type) on public.profiles to authenticated;

create policy "own addresses" on public.user_addresses for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "admin reads addresses" on public.user_addresses for select using (public.is_admin());

create policy "businesses readable" on public.businesses for select using (true);
create policy "create own business" on public.businesses for insert with check (owner_id = auth.uid());
create policy "update own business" on public.businesses for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke update on public.businesses from authenticated, anon;
grant update (business_name, description) on public.businesses to authenticated;

-- Products -----------------------------------------------------------------------
create policy "published or own products readable" on public.products for select
  using (status = 'published' or owner_id = auth.uid() or public.is_admin());
create policy "create own draft" on public.products for insert
  with check (owner_id = auth.uid() and status = 'draft');
create policy "update own product" on public.products for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "delete own draft" on public.products for delete
  using (owner_id = auth.uid() and status = 'draft');
-- Status, moderation and counters are server-managed.
revoke update on public.products from authenticated, anon;
grant update (
  business_id, category_id, name, description, brand, model, condition, product_age_months, original_value_paise,
  estimated_value_paise, rental_price_paise, rental_unit, price_hour_paise, price_day_paise, price_week_paise,
  price_month_paise, min_duration_hours, max_duration_hours, security_deposit_paise, late_fee_per_day_paise,
  cleaning_fee_paise, cleaning_responsibility, fulfilment_options, delivery_fee_paise, cancellation_policy,
  accessories, existing_damage, location_id, ai_assisted, ai_fields_confirmed_at, wizard_step
) on public.products to authenticated;

create policy "attributes readable" on public.product_attributes for select
  using ((public.product_is_public(product_id) and not is_private) or public.owns_product(product_id) or public.is_admin());
create policy "owner writes attributes" on public.product_attributes for all
  using (public.owns_product(product_id)) with check (public.owns_product(product_id) and source <> 'admin');

create policy "media readable" on public.product_media for select
  using (public.product_is_public(product_id) or public.owns_product(product_id) or public.is_admin());
create policy "owner deletes media" on public.product_media for delete using (public.owns_product(product_id));
create policy "owner orders media" on public.product_media for update
  using (public.owns_product(product_id)) with check (public.owns_product(product_id));
revoke update on public.product_media from authenticated, anon;
grant update (display_order, caption) on public.product_media to authenticated;

create policy "availability readable by owner" on public.product_availability for select
  using (public.owns_product(product_id) or public.is_admin());
create policy "owner manages availability" on public.product_availability for all
  using (public.owns_product(product_id)) with check (public.owns_product(product_id));

-- Bookings (read-only for participants) ---------------------------------------------
create policy "participants read bookings" on public.bookings for select
  using (auth.uid() in (owner_id, renter_id) or public.is_admin());
create policy "participants read history" on public.booking_status_history for select
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "participants read payments" on public.payments for select
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "participants read ledger" on public.ledger_entries for select
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "participants read handovers" on public.handover_records for select
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "participants read claims" on public.damage_claims for select
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "participants read dispute events" on public.dispute_events for select
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "own appeals" on public.risk_appeals for select using (user_id = auth.uid() or public.is_admin());

-- Reviews are public once posted (unless hidden by moderation) ---------------------
create policy "visible reviews readable" on public.reviews for select
  using (not is_hidden or reviewer_id = auth.uid() or public.is_admin());

-- Chat -------------------------------------------------------------------------------
create policy "participants read conversations" on public.conversations for select
  using (public.is_booking_participant(booking_id) or public.is_admin());
create policy "participants read messages" on public.messages for select
  using (exists (select 1 from public.conversations c where c.id = conversation_id
                 and (public.is_booking_participant(c.booking_id) or public.is_admin())));
create policy "participants send messages" on public.messages for insert
  with check (sender_id = auth.uid() and exists (
    select 1 from public.conversations c join public.bookings b on b.id = c.booking_id
    where c.id = conversation_id and auth.uid() in (b.owner_id, b.renter_id)
      and b.booking_status not in ('CANCELLED', 'REFUNDED')));

-- Notifications ------------------------------------------------------------------------
create policy "own notifications" on public.notifications for select using (user_id = auth.uid());
create policy "mark own notifications" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

-- Reports ---------------------------------------------------------------------------------
create policy "file reports" on public.reports for insert with check (reporter_id = auth.uid() and status = 'open');
create policy "read own reports" on public.reports for select using (reporter_id = auth.uid() or public.is_admin());

-- Admin-only reads ----------------------------------------------------------------------------
create policy "admin reads audit" on public.audit_logs for select using (public.is_admin());
create policy "render jobs readable" on public.render_jobs for select
  using (public.owns_product(product_id) or public.is_admin());

-- Views: expose only the safe projections.
revoke all on public.public_profiles, public.owner_reputation, public.renter_reputation, public.product_reputation from anon, authenticated;
grant select on public.public_profiles, public.owner_reputation, public.renter_reputation, public.product_reputation to anon, authenticated;

-- Functions: only the intended RPCs are callable by clients.
revoke execute on function public.search_products from public;
grant execute on function public.search_products to anon, authenticated;
revoke execute on function public.product_busy_ranges from public;
grant execute on function public.product_busy_ranges to anon, authenticated;
revoke execute on function public.get_booking_pickup_details from public, anon;
grant execute on function public.get_booking_pickup_details to authenticated;
revoke execute on function public.locality_for_point from public;
grant execute on function public.locality_for_point to anon, authenticated;
revoke execute on function public.increment_product_view from public, anon, authenticated;
revoke execute on function public.product_is_available from public, anon, authenticated;
grant execute on function public.product_is_available to service_role;
grant execute on function public.increment_product_view to service_role;

-- ---------------------------------------------------------------------------
-- Storage buckets. Uploads go through validated server routes (service role).
-- Evidence and chat attachments are private and served with short-lived signed URLs.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-media', 'product-media', true, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']),
  ('renders', 'renders', true, 104857600, array['video/mp4']),
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('evidence', 'evidence', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat', 'chat', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
