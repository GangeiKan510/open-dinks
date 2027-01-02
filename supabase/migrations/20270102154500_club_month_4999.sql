-- Club month is ₱4,999. Club year stays ₱45,000.

alter table public.platform_settings
  alter column club_monthly_php set default 4999;

update public.platform_settings
set
  club_monthly_php = 4999,
  updated_at = now()
where id;
