-- Open play, club, and annual prices. A club plan includes 9 tournament
-- days in each paid month. Existing paid club rows stay on open play.

alter table public.platform_settings
  add column if not exists open_play_monthly_php integer not null default 699,
  add column if not exists open_play_annual_php integer not null default 6990,
  add column if not exists club_annual_php integer not null default 45000;

alter table public.platform_settings
  drop constraint if exists platform_settings_club_price,
  drop constraint if exists platform_settings_tournament_price,
  drop constraint if exists platform_settings_open_play_monthly_price,
  drop constraint if exists platform_settings_open_play_annual_price,
  drop constraint if exists platform_settings_club_annual_price;

alter table public.platform_settings
  alter column club_monthly_php set default 4500,
  alter column tournament_day_php set default 1799;

update public.platform_settings
set
  open_play_monthly_php = 699,
  open_play_annual_php = 6990,
  club_monthly_php = 4500,
  club_annual_php = 45000,
  tournament_day_php = 1799,
  updated_at = now()
where id;

alter table public.platform_settings
  add constraint platform_settings_open_play_monthly_price
    check (open_play_monthly_php between 1 and 100000),
  add constraint platform_settings_open_play_annual_price
    check (open_play_annual_php between 1 and 100000),
  add constraint platform_settings_club_price
    check (club_monthly_php between 1 and 100000),
  add constraint platform_settings_club_annual_price
    check (club_annual_php between 1 and 100000),
  add constraint platform_settings_tournament_price
    check (tournament_day_php between 1 and 100000);

drop function if exists public.platform_catalog();

create function public.platform_catalog()
returns table (
  open_play_monthly_php integer,
  open_play_annual_php integer,
  club_monthly_php integer,
  club_annual_php integer,
  tournament_day_php integer,
  show_open_play boolean,
  show_booking boolean,
  show_tournament boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    open_play_monthly_php,
    open_play_annual_php,
    club_monthly_php,
    club_annual_php,
    tournament_day_php,
    show_open_play,
    show_booking,
    show_tournament
  from public.platform_settings
  where id
  limit 1;
$$;

revoke all on function public.platform_catalog() from public;
grant execute on function public.platform_catalog() to anon, authenticated;

alter table public.facility_billing
  add column if not exists club_plan text,
  add column if not exists club_period_start timestamptz;

alter table public.facility_billing
  drop constraint if exists facility_billing_club_plan;

alter table public.facility_billing
  add constraint facility_billing_club_plan
    check (club_plan is null or club_plan in ('open_play', 'club'));

update public.facility_billing
set
  club_plan = 'open_play',
  club_period_start = coalesce(
    club_period_start,
    club_period_end - interval '1 month'
  )
where club_period_end is not null
  and club_plan is null;

alter table public.tournament_passes
  add column if not exists source text not null default 'paid';

alter table public.tournament_passes
  drop constraint if exists tournament_passes_source;

alter table public.tournament_passes
  add constraint tournament_passes_source
    check (source in ('paid', 'club'));

alter table public.paymongo_payments
  drop constraint if exists paymongo_payments_kind_check;

alter table public.paymongo_payments
  add constraint paymongo_payments_kind_check
    check (kind in ('club', 'club_year', 'events', 'events_year', 'day', 'weekend'));

alter table public.manual_payment_proofs
  drop constraint if exists manual_payment_proofs_kind_check;

alter table public.manual_payment_proofs
  add constraint manual_payment_proofs_kind_check
    check (kind in ('club', 'club_year', 'events', 'events_year', 'day'));
