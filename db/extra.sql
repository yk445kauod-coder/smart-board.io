-- Narrow, audited bridge to Neon Auth identities. The auth schema is never
-- granted to the application role; only this function can read it.
create or replace function public.resolve_user_id(p_email text)
returns text
language sql
security definer
set search_path = neon_auth, public
as $$
  select u.id::text from neon_auth."user" u where lower(u.email) = lower(p_email) limit 1
$$;

revoke all on function public.resolve_user_id(text) from public;
grant execute on function public.resolve_user_id(text) to app_user;


-- Realtime reads the board_live projection (see migration 0001); the base
-- table keeps RLS forced for every application query.
alter table boards force row level security;


-- Phase 2: AI usage ledger. One row per attempt, org-scoped like every other table.
grant select, insert on ai_usage to app_user;
alter table ai_usage enable row level security;
alter table ai_usage force row level security;
drop policy if exists ai_usage_org on ai_usage;
create policy ai_usage_org on ai_usage
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);
