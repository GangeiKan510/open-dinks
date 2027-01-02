-- Mini tournament day at ₱499, capped at 6 used categories.
-- Existing paid days stay major days.

alter table public.platform_settings
  add column if not exists tournament_mini_day_php integer not null default 499;

alter table public.platform_settings
  drop constraint if exists platform_settings_tournament_mini_price;

alter table public.platform_settings
  add constraint platform_settings_tournament_mini_price
    check (tournament_mini_day_php between 1 and 100000);

update public.platform_settings
set
  tournament_mini_day_php = 499,
  updated_at = now()
where id;

drop function if exists public.platform_catalog();

create function public.platform_catalog()
returns table (
  open_play_monthly_php integer,
  open_play_annual_php integer,
  club_monthly_php integer,
  club_annual_php integer,
  tournament_day_php integer,
  tournament_mini_day_php integer,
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
    tournament_mini_day_php,
    show_open_play,
    show_booking,
    show_tournament
  from public.platform_settings
  where id
  limit 1;
$$;

revoke all on function public.platform_catalog() from public;
grant execute on function public.platform_catalog() to anon, authenticated;

alter table public.tournament_passes
  add column if not exists tier text not null default 'major';

alter table public.tournament_passes
  drop constraint if exists tournament_passes_tier;

alter table public.tournament_passes
  add constraint tournament_passes_tier
    check (tier in ('mini', 'major'));

alter table public.paymongo_payments
  drop constraint if exists paymongo_payments_kind_check;

alter table public.paymongo_payments
  add constraint paymongo_payments_kind_check
    check (kind in ('club', 'club_year', 'events', 'events_year', 'day', 'mini', 'mini_upgrade', 'weekend'));

alter table public.manual_payment_proofs
  drop constraint if exists manual_payment_proofs_kind_check;

alter table public.manual_payment_proofs
  add constraint manual_payment_proofs_kind_check
    check (kind in ('club', 'club_year', 'events', 'events_year', 'day', 'mini', 'mini_upgrade'));
