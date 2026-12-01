-- Preview branches are created without the old public-schema default
-- privileges. Tables added after the bootstrap grant are then unreachable
-- by service_role, so server writes such as starting a trial return 42501.
-- service_role bypasses row level security and is only used on the server.
-- Browser roles keep the grants each table migration already declared.

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select on table public.manual_payment_proofs to authenticated;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;

alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
