-- Operator log of bills paid to run the app, such as Supabase or Vercel.
-- Hosts never read this table. Writes stay on the service role.

create table if not exists public.platform_expenses (
  id uuid primary key default gen_random_uuid(),
  vendor text not null,
  amount_minor integer not null,
  currency text not null,
  paid_on date not null,
  note text,
  created_at timestamptz not null default now(),
  constraint platform_expenses_vendor check (
    char_length(btrim(vendor)) between 1 and 80
  ),
  constraint platform_expenses_amount check (
    amount_minor > 0 and amount_minor <= 1000000000
  ),
  constraint platform_expenses_currency check (currency in ('PHP', 'USD')),
  constraint platform_expenses_note check (
    note is null or char_length(note) <= 200
  )
);

create index if not exists platform_expenses_paid_on_idx
  on public.platform_expenses (paid_on desc, created_at desc);

alter table public.platform_expenses enable row level security;

revoke all on table public.platform_expenses from anon, authenticated;

grant select, insert, update, delete on table public.platform_expenses to service_role;
