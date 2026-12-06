-- Atomic, attributable booking transitions for server-side services (service role only).

create or replace function public.bookings_enforce_transition()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := coalesce(auth.uid(), nullif(current_setting('rently.actor_id', true), '')::uuid);
begin
  if tg_op = 'INSERT' then
    if new.booking_status not in ('DRAFT', 'REQUESTED') then
      raise exception 'Bookings must start as DRAFT or REQUESTED' using errcode = '23514';
    end if;
    insert into public.booking_status_history (booking_id, from_status, to_status, actor_id)
    values (new.id, null, new.booking_status, coalesce(v_actor, new.renter_id));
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
    values (new.id, old.booking_status, new.booking_status, v_actor, nullif(current_setting('rently.transition_note', true), ''));
  end if;

  if (new.product_id, new.owner_id, new.renter_id, new.start_at, new.end_at, new.rental_amount_paise, new.deposit_amount_paise, new.total_amount_paise)
     is distinct from
     (old.product_id, old.owner_id, old.renter_id, old.start_at, old.end_at, old.rental_amount_paise, old.deposit_amount_paise, old.total_amount_paise) then
    raise exception 'Booking parties, dates and amounts cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Compare-and-set transition: only succeeds if the booking is still in p_from.
create or replace function public.transition_booking(
  p_booking_id uuid,
  p_from public.booking_status,
  p_to public.booking_status,
  p_actor uuid,
  p_note text default null,
  p_cancellation_reason text default null,
  p_manual_review_status text default null
)
returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.bookings;
begin
  perform set_config('rently.actor_id', coalesce(p_actor::text, ''), true);
  perform set_config('rently.transition_note', coalesce(p_note, ''), true);
  update public.bookings
     set booking_status = p_to,
         cancellation_reason = coalesce(p_cancellation_reason, cancellation_reason),
         cancelled_by = case when p_to = 'CANCELLED' then p_actor else cancelled_by end,
         manual_review_status = coalesce(p_manual_review_status, manual_review_status)
   where id = p_booking_id and booking_status = p_from
  returning * into v_row;
  if v_row.id is null then
    raise exception 'Booking % is no longer in status %', p_booking_id, p_from using errcode = '23514';
  end if;
  return v_row;
end;
$$;

revoke execute on function public.transition_booking from public, anon, authenticated;
grant execute on function public.transition_booking to service_role;
