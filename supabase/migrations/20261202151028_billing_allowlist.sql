-- Emails an operator has excused from club and tournament payment.
-- Hosts cannot read the list. They can only ask whether their own
-- sign-in email is on it.

create table if not exists public.billing_allowlist (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint billing_allowlist_email_check
    check (
      email = lower(email)
      and char_length(email) between 6 and 200
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    )
);

alter table public.billing_allowlist enable row level security;

revoke all on table public.billing_allowlist from anon, authenticated;

grant select, insert, update, delete on table public.billing_allowlist to service_role;

create or replace function public.billing_allowlisted()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.billing_allowlist
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.billing_allowlisted() from public;
grant execute on function public.billing_allowlisted() to authenticated;
