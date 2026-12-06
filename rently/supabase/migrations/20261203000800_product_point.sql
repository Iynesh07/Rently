-- Approximate (grid-snapped) public point of a published product, for distance display.
create or replace function public.product_approx_point(p_product_id uuid)
returns table (lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select extensions.st_y(p.approx_location::extensions.geometry), extensions.st_x(p.approx_location::extensions.geometry)
  from public.products p
  where p.id = p_product_id and p.approx_location is not null
    and (p.status = 'published' or p.owner_id = auth.uid() or public.is_admin());
$$;
grant execute on function public.product_approx_point to anon, authenticated, service_role;
