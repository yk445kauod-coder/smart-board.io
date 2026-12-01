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


-- Phase 2 / G-09: account erasure needs to anonymise creator ids and audit
-- actors without granting broad update rights. Column-level grants only.
grant update (actor_user_id) on audit_log to app_user;
grant update (user_id) on ai_usage to app_user;

-- Neon Auth's public /delete-user endpoint is not exposed on this deployment
-- (404). This SECURITY DEFINER routine performs the same cleanup inside the
-- auth schema, while app_user receives no direct schema privileges.
create or replace function public.delete_auth_user(p_user_id text)
returns boolean
language plpgsql
security definer
set search_path = neon_auth, public
as $$
declare
  v_id uuid := p_user_id::uuid;
  v_email text;
begin
  if p_user_id is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'auth user mismatch';
  end if;
  select u.email into v_email from neon_auth."user" u where u.id = v_id;
  if v_email is null then
    return false;
  end if;
  delete from neon_auth.session where "userId" = v_id;
  delete from neon_auth.account where "userId" = v_id;
  delete from neon_auth.member where "userId" = v_id;
  delete from neon_auth.invitation where "inviterId" = v_id or email = v_email;
  delete from neon_auth.verification where identifier = v_email;
  delete from neon_auth."user" where id = v_id;
  return true;
end;
$$;

revoke all on function public.delete_auth_user(text) from public;
grant execute on function public.delete_auth_user(text) to app_user;


-- Phase 2 / Q-01: object-storage quota accounting.
grant select, insert, update on storage_usage to app_user;
alter table storage_usage enable row level security;
alter table storage_usage force row level security;
drop policy if exists storage_usage_org on storage_usage;
create policy storage_usage_org on storage_usage
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);

grant select, insert, update on storage_budget to app_user;
alter table storage_budget enable row level security;
alter table storage_budget force row level security;
drop policy if exists storage_budget_app on storage_budget;
create policy storage_budget_app on storage_budget
  using (true)
  with check (true);

insert into storage_budget (id, used_bytes, reserved_bytes)
values (true, 0, 0)
on conflict (id) do nothing;
