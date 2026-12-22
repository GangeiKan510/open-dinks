-- Shared scoreboards have no visitor theme cookie. Return only the host
-- account theme for a public tournament, umpire, or session link.

create or replace function public.tournament_public_theme(p_token text)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select profile.theme
  from public.tournaments as tournament
  join public.profiles as profile
    on profile.id = tournament.created_by
  where p_token is not null
    and length(trim(p_token)) > 0
    and tournament.public_token = p_token
  limit 1;
$$;

create or replace function public.tournament_umpire_theme(p_token text)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select profile.theme
  from public.tournament_umpire_links as link
  join public.tournaments as tournament
    on tournament.id = link.tournament_id
  join public.profiles as profile
    on profile.id = tournament.created_by
  where p_token is not null
    and length(trim(p_token)) > 0
    and link.token = p_token
  limit 1;
$$;

create or replace function public.session_public_theme(p_token text)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select profile.theme
  from public.sessions as session
  join public.venues as venue
    on venue.id = session.venue_id
  join public.profiles as profile
    on profile.id = venue.created_by
  where p_token is not null
    and length(trim(p_token)) > 0
    and session.public_token = p_token
  limit 1;
$$;

revoke all on function public.tournament_public_theme(text) from public;
revoke all on function public.tournament_umpire_theme(text) from public;
revoke all on function public.session_public_theme(text) from public;

grant execute on function public.tournament_public_theme(text) to anon, authenticated;
grant execute on function public.tournament_umpire_theme(text) to anon, authenticated;
grant execute on function public.session_public_theme(text) to anon, authenticated;
