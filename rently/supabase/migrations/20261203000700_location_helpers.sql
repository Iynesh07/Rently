-- Localities with plain lat/lng for the application layer.
create or replace function public.list_localities()
returns table (id uuid, name text, slug text, city text, pincodes text[], radius_km numeric, is_enabled boolean, lat double precision, lng double precision, launch_order int)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name, l.slug, l.city, l.pincodes, l.radius_km, l.is_enabled,
         extensions.st_y(l.center::extensions.geometry), extensions.st_x(l.center::extensions.geometry), l.launch_order
  from public.localities l
  order by l.launch_order, l.name;
$$;
grant execute on function public.list_localities to anon, authenticated, service_role;

-- Creates/updates a user's address from lat/lng (server only, after validation).
create or replace function public.upsert_user_address(
  p_user_id uuid, p_address_id uuid, p_label text, p_address_line text, p_landmark text,
  p_locality_id uuid, p_pincode text, p_lat double precision, p_lng double precision, p_is_default boolean
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_is_default then
    update public.user_addresses set is_default = false where user_id = p_user_id and is_default and (p_address_id is null or id <> p_address_id);
  end if;
  if p_address_id is null then
    insert into public.user_addresses (user_id, label, address_line, landmark, locality_id, pincode, location, is_default)
    values (p_user_id, p_label, p_address_line, p_landmark, p_locality_id, p_pincode,
            extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, p_is_default)
    returning id into v_id;
  else
    update public.user_addresses
       set label = p_label, address_line = p_address_line, landmark = p_landmark, locality_id = p_locality_id,
           pincode = p_pincode, location = extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
           is_default = p_is_default
     where id = p_address_id and user_id = p_user_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Address not found' using errcode = '42501';
    end if;
    -- Re-derive approximate location of products using this address.
    update public.products set location_id = location_id, approx_location = null where location_id = v_id;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.upsert_user_address from public, anon, authenticated;
grant execute on function public.upsert_user_address to service_role;

-- Admin locality management with lat/lng inputs.
create or replace function public.admin_upsert_locality(
  p_id uuid, p_name text, p_slug text, p_pincodes text[], p_lat double precision, p_lng double precision, p_radius_km numeric, p_is_enabled boolean
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_id is null then
    insert into public.localities (name, slug, pincodes, center, radius_km, is_enabled)
    values (p_name, p_slug, p_pincodes, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, p_radius_km, p_is_enabled)
    returning id into v_id;
  else
    update public.localities set name = p_name, slug = p_slug, pincodes = p_pincodes,
      center = extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      radius_km = p_radius_km, is_enabled = p_is_enabled
    where id = p_id returning id into v_id;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.admin_upsert_locality from public, anon, authenticated;
grant execute on function public.admin_upsert_locality to service_role;
