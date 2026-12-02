-- The allowlist opened the app, but tournament inserts still run
-- reject_tournament_without_pass and raise P0403 without a paid day.
-- A whitelisted account skips the club and tournament payment locks.

create or replace function public.user_billing_allowlisted(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from auth.users as account
    join public.billing_allowlist as allowed
      on allowed.email = lower(account.email)
    where account.id = p_user_id
  );
$$;

revoke all on function public.user_billing_allowlisted(uuid) from public;

create or replace function public.facility_has_club_access(p_facility_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.user_billing_allowlisted(auth.uid())
    or exists (
      select 1
      from public.facility_billing as billing
      where billing.facility_id = p_facility_id
        and (
          billing.trial_ends_at > now()
          or (
            billing.club_status = 'active'
            and billing.club_period_end is not null
            and billing.club_period_end > now()
          )
        )
    );
$$;

create or replace function public.reject_tournament_without_pass()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_facility uuid;
  v_tz text;
begin
  if public.user_billing_allowlisted(new.created_by) then
    return new;
  end if;

  select venue.facility_id, venue.timezone
    into v_facility, v_tz
  from public.venue_members as member
  join public.venues as venue on venue.id = member.venue_id
  where member.user_id = new.created_by
    and member.role in ('owner', 'admin')
  order by venue.created_at
  limit 1;

  if v_facility is null
     or not public.facility_tournament_setup(v_facility, now(), v_tz) then
    raise exception 'Tournament mode is locked' using errcode = 'P0403';
  end if;

  if not public.facility_tournament_open(v_facility, now(), v_tz)
     and public.tournament_document_has_draw(new.document) then
    raise exception 'Brackets can be built on a tournament day'
      using errcode = 'P0403';
  end if;

  return new;
end;
$$;

create or replace function public.tournament_desk_open(p_token text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_facility uuid;
  v_tz text;
  v_owner uuid;
begin
  select venue.facility_id, venue.timezone, tournament.created_by
    into v_facility, v_tz, v_owner
  from public.tournament_umpire_links as link
  join public.tournaments as tournament on tournament.id = link.tournament_id
  join public.venue_members as member
    on member.user_id = tournament.created_by
   and member.role in ('owner', 'admin')
  join public.venues as venue on venue.id = member.venue_id
  where link.token = p_token
  order by venue.created_at
  limit 1;

  if v_facility is null then
    return false;
  end if;

  if public.user_billing_allowlisted(v_owner) then
    return true;
  end if;

  return public.facility_tournament_open(v_facility, now(), v_tz);
end;
$$;
