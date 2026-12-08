-- Narrow, audited bridge to Neon Auth identities. The auth schema is never
-- granted to the application role; only this function can read it.
do $do$
begin
  if to_regclass('neon_auth.user') is not null then
    execute $fn$create or replace function public.resolve_user_id(p_email text)
returns text
language sql
security definer
set search_path = neon_auth, public
as $$
  select u.id::text from neon_auth."user" u where lower(u.email) = lower(p_email) limit 1
$$;

revoke all on function public.resolve_user_id(text) from public;
grant execute on function public.resolve_user_id(text) to app_user;$fn$;
  end if;
end
$do$;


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
do $do$
begin
  if to_regclass('neon_auth.user') is not null then
    execute $fn$create or replace function public.delete_auth_user(p_user_id text)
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
grant execute on function public.delete_auth_user(text) to app_user;$fn$;
  end if;
end
$do$;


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


-- Phase 2 / QTA-02: atomic daily AI quota and platform emergency stop.
-- The reservation table is intentionally not exposed to app_user. Only the
-- security-definer functions below can read the platform-wide total.
-- Neon's default privileges grant new tables to app_user, so revoke explicitly.
revoke all on ai_quota_reservations from app_user;
revoke all on ai_platform_settings from app_user;
revoke all on ai_quota_reservations from public;
revoke all on ai_platform_settings from public;

insert into ai_platform_settings (id, enabled)
values ('global', true)
on conflict (id) do nothing;

create or replace function public.reserve_ai_usage(
  p_org_id uuid,
  p_user_id text,
  p_task text,
  p_org_limit integer,
  p_user_limit integer,
  p_platform_limit integer,
  p_ttl_seconds integer default 900
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_enabled boolean;
  v_platform integer;
  v_org integer;
  v_user integer;
  v_id uuid;
  v_expires timestamptz;
  v_today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if p_org_id is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid then
    raise exception 'org mismatch';
  end if;
  if p_user_id is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'user mismatch';
  end if;
  if p_org_limit <= 0 or p_user_limit <= 0 or p_platform_limit <= 0 then
    raise exception 'invalid ai limit';
  end if;
  if p_ttl_seconds < 30 or p_ttl_seconds > 3600 then
    raise exception 'invalid ai ttl';
  end if;

  -- One lock serialises every reservation check, so concurrent requests cannot
  -- all read the same remaining slot and overshoot.
  perform pg_advisory_xact_lock(hashtext('smartboard:ai_quota')::bigint);
  update ai_quota_reservations
    set status = 'released'
    where status = 'reserved' and expires_at <= now();

  select coalesce((select enabled from ai_platform_settings where id = 'global'), true)
    into v_enabled;
  if not v_enabled then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  select count(*)::int into v_platform
    from ai_quota_reservations
    where created_at >= v_today
      and (status in ('success', 'error') or (status = 'reserved' and expires_at > now()));
  select count(*)::int into v_org
    from ai_quota_reservations
    where org_id = p_org_id and created_at >= v_today
      and (status in ('success', 'error') or (status = 'reserved' and expires_at > now()));
  select count(*)::int into v_user
    from ai_quota_reservations
    where org_id = p_org_id and user_id = p_user_id and created_at >= v_today
      and (status in ('success', 'error') or (status = 'reserved' and expires_at > now()));

  if v_platform >= p_platform_limit then
    return jsonb_build_object('ok', false, 'reason', 'platform_limit',
      'used', jsonb_build_object('platform', v_platform, 'org', v_org, 'user', v_user));
  end if;
  if v_org >= p_org_limit then
    return jsonb_build_object('ok', false, 'reason', 'org_limit',
      'used', jsonb_build_object('platform', v_platform, 'org', v_org, 'user', v_user));
  end if;
  if v_user >= p_user_limit then
    return jsonb_build_object('ok', false, 'reason', 'user_limit',
      'used', jsonb_build_object('platform', v_platform, 'org', v_org, 'user', v_user));
  end if;

  insert into ai_quota_reservations (org_id, user_id, task, status, expires_at)
    values (p_org_id, p_user_id, left(p_task, 40), 'reserved', now() + make_interval(secs => p_ttl_seconds))
    returning id, expires_at into v_id, v_expires;

  return jsonb_build_object(
    'ok', true,
    'id', v_id,
    'expiresAt', v_expires,
    'used', jsonb_build_object('platform', v_platform, 'org', v_org, 'user', v_user)
  );
end;
$$;

drop function if exists public.finish_ai_usage(uuid, text, text, text, integer);

create or replace function public.finish_ai_usage(
  p_id uuid,
  p_status text,
  p_provider text,
  p_model text,
  p_latency integer,
  p_input_tokens integer default null,
  p_output_tokens integer default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org uuid;
  v_user text;
  v_task text;
  v_count integer;
begin
  if p_status not in ('success', 'error') then
    raise exception 'invalid ai status';
  end if;
  select org_id, user_id, task into v_org, v_user, v_task
    from ai_quota_reservations where id = p_id for update;
  if not found then return false; end if;
  if v_org is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid
     or v_user is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'reservation mismatch';
  end if;
  update ai_quota_reservations
    set status = p_status,
        provider = left(coalesce(p_provider, 'router'), 120),
        model = left(coalesce(p_model, 'none'), 160),
        latency_ms = greatest(0, coalesce(p_latency, 0)),
        expires_at = now()
    where id = p_id and status = 'reserved';
  get diagnostics v_count = row_count;
  if v_count = 1 then
    insert into ai_usage (org_id, user_id, provider, model, task, status, latency_ms, input_tokens, output_tokens)
    values (
      v_org,
      v_user,
      left(coalesce(p_provider, 'router'), 120),
      left(coalesce(p_model, 'none'), 160),
      v_task,
      p_status,
      greatest(0, coalesce(p_latency, 0)),
      case when p_input_tokens is null then null else greatest(0, p_input_tokens) end,
      case when p_output_tokens is null then null else greatest(0, p_output_tokens) end
    );
  end if;
  return v_count = 1;
end;
$$;

create or replace function public.release_ai_usage(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org uuid;
  v_user text;
  v_count integer;
begin
  select org_id, user_id into v_org, v_user
    from ai_quota_reservations where id = p_id for update;
  if not found then return false; end if;
  if v_org is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid
     or v_user is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'reservation mismatch';
  end if;
  update ai_quota_reservations
    set status = 'released', expires_at = now()
    where id = p_id and status = 'reserved';
  get diagnostics v_count = row_count;
  return v_count = 1;
end;
$$;

create or replace function public.ai_quota_snapshot(p_org_id uuid, p_user_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_enabled boolean;
  v_platform integer;
  v_org integer;
  v_user integer;
  v_today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if p_org_id is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid then
    raise exception 'org mismatch';
  end if;
  if p_user_id is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'user mismatch';
  end if;
  perform pg_advisory_xact_lock(hashtext('smartboard:ai_quota')::bigint);
  update ai_quota_reservations
    set status = 'released'
    where status = 'reserved' and expires_at <= now();
  select coalesce((select enabled from ai_platform_settings where id = 'global'), true)
    into v_enabled;
  select count(*)::int into v_platform
    from ai_quota_reservations
    where created_at >= v_today
      and (status in ('success', 'error') or (status = 'reserved' and expires_at > now()));
  select count(*)::int into v_org
    from ai_quota_reservations
    where org_id = p_org_id and created_at >= v_today
      and (status in ('success', 'error') or (status = 'reserved' and expires_at > now()));
  select count(*)::int into v_user
    from ai_quota_reservations
    where org_id = p_org_id and user_id = p_user_id and created_at >= v_today
      and (status in ('success', 'error') or (status = 'reserved' and expires_at > now()));
  return jsonb_build_object(
    'enabled', v_enabled,
    'used', jsonb_build_object('platform', v_platform, 'org', v_org, 'user', v_user)
  );
end;
$$;

create or replace function public.set_ai_enabled(p_enabled boolean, p_actor text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_actor is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  insert into ai_platform_settings (id, enabled, updated_by, updated_at)
    values ('global', p_enabled, p_actor, now())
    on conflict (id) do update
      set enabled = excluded.enabled,
          updated_by = excluded.updated_by,
          updated_at = now();
  return p_enabled;
end;
$$;

create or replace function public.ai_is_enabled()
returns boolean
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select enabled from ai_platform_settings where id = 'global'), true)
$$;

revoke all on function public.reserve_ai_usage(uuid, text, text, integer, integer, integer, integer) from public;
revoke all on function public.finish_ai_usage(uuid, text, text, text, integer, integer, integer) from public;
revoke all on function public.release_ai_usage(uuid) from public;
revoke all on function public.ai_quota_snapshot(uuid, text) from public;
revoke all on function public.set_ai_enabled(boolean, text) from public;
revoke all on function public.ai_is_enabled() from public;

grant execute on function public.reserve_ai_usage(uuid, text, text, integer, integer, integer, integer) to app_user;
grant execute on function public.finish_ai_usage(uuid, text, text, text, integer, integer, integer) to app_user;
grant execute on function public.release_ai_usage(uuid) to app_user;
grant execute on function public.ai_quota_snapshot(uuid, text) to app_user;
grant execute on function public.set_ai_enabled(boolean, text) to app_user;
grant execute on function public.ai_is_enabled() to app_user;

-- Platform provider controls. Secrets stay in Worker env; only model/base URL/
-- priority/enabled are stored. The API checks platform-admin membership before
-- calling these security-definer functions.
revoke all on ai_provider_config from app_user;
revoke all on ai_provider_config from public;

create or replace function public.list_ai_provider_configs()
returns table (
  provider_id text,
  enabled boolean,
  model text,
  base_url text,
  priority integer,
  updated_at timestamptz
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select c.provider_id, c.enabled, c.model, c.base_url, c.priority, c.updated_at
    from ai_provider_config c
   order by c.priority asc, c.provider_id asc
$$;

create or replace function public.set_ai_provider_config(
  p_provider_id text,
  p_enabled boolean,
  p_model text,
  p_base_url text,
  p_priority integer,
  p_updated_by text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_provider_id not in (
    'ovhcloud', 'blockrun', 'freeai', 'kilo',
    'workers-ai', 'openrouter', 'pollinations', 'codecraft'
  ) then
    raise exception 'unknown ai provider';
  end if;
  if p_priority is null or p_priority < 0 or p_priority > 999 then
    raise exception 'invalid ai provider priority';
  end if;
  if p_updated_by is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  insert into ai_provider_config (provider_id, enabled, model, base_url, priority, updated_by, updated_at)
    values (p_provider_id, coalesce(p_enabled, true), nullif(trim(p_model), ''), nullif(trim(p_base_url), ''), p_priority, p_updated_by, now())
    on conflict (provider_id) do update
      set enabled = excluded.enabled,
          model = excluded.model,
          base_url = excluded.base_url,
          priority = excluded.priority,
          updated_by = excluded.updated_by,
          updated_at = now();
end;
$$;

create or replace function public.delete_ai_provider_config(p_provider_id text, p_updated_by text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_updated_by is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  delete from ai_provider_config where provider_id = p_provider_id;
end;
$$;

revoke all on function public.list_ai_provider_configs() from public;
revoke all on function public.set_ai_provider_config(text, boolean, text, text, integer, text) from public;
revoke all on function public.delete_ai_provider_config(text, text) from public;

grant execute on function public.list_ai_provider_configs() to app_user;
grant execute on function public.set_ai_provider_config(text, boolean, text, text, integer, text) to app_user;
grant execute on function public.delete_ai_provider_config(text, text) to app_user;


-- Phase 3 / P3-BIL-01: plan catalog, per-organisation billing and an immutable
-- credit ledger. app_user reads only its own organisation; every mutation goes
-- through the SECURITY DEFINER functions below.
insert into plans (id, name, price_cents, currency, max_seats, ai_daily, tts_daily, pdf_daily, storage_bytes, monthly_credits, sort_order)
values
  ('free', 'مجاني', 0, 'EGP', 1, 50, 0, 2, 52428800, 0, 10),
  ('pro', 'المعلم', 29900, 'EGP', 1, 500, 50000, 50, 1073741824, 500, 20),
  ('school', 'المدرسة', 149900, 'EGP', 25, 2000, 200000, 200, 5368709120, 5000, 30),
  ('center', 'السنتر', 299900, 'EGP', 100, 5000, 500000, 500, 21474836480, 20000, 40),
  ('enterprise', 'المؤسسة', 0, 'EGP', 250, 10000, 1000000, 1000, 107374182400, 100000, 50)
on conflict (id) do update set
  name = excluded.name,
  price_cents = excluded.price_cents,
  currency = excluded.currency,
  max_seats = excluded.max_seats,
  ai_daily = excluded.ai_daily,
  tts_daily = excluded.tts_daily,
  pdf_daily = excluded.pdf_daily,
  storage_bytes = excluded.storage_bytes,
  monthly_credits = excluded.monthly_credits,
  sort_order = excluded.sort_order;

insert into org_billing (org_id, plan_id)
select id, 'free' from organizations
on conflict (org_id) do nothing;

grant select on plans to app_user;
grant select on org_billing to app_user;
grant select on credit_ledger to app_user;

alter table org_billing enable row level security;
alter table org_billing force row level security;
drop policy if exists org_billing_org on org_billing;
create policy org_billing_org on org_billing
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);

alter table credit_ledger enable row level security;
alter table credit_ledger force row level security;
drop policy if exists credit_ledger_org on credit_ledger;
create policy credit_ledger_org on credit_ledger
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);

-- Charge one or more credits atomically. A null balance means the organisation
-- is not metered, so the call succeeds without a ledger row.
create or replace function public.billing_consume_credit(
  p_org_id uuid,
  p_user_id text,
  p_amount integer,
  p_reason text,
  p_ref text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_balance integer;
  v_charged boolean := false;
begin
  if p_org_id is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid then
    raise exception 'org mismatch';
  end if;
  if p_user_id is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'user mismatch';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid credit amount';
  end if;

  select credit_balance into v_balance
    from org_billing where org_id = p_org_id for update;
  if not found then
    return jsonb_build_object('ok', true, 'charged', false, 'balance', null);
  end if;
  if v_balance is null then
    return jsonb_build_object('ok', true, 'charged', false, 'balance', null);
  end if;
  if v_balance < p_amount then
    return jsonb_build_object('ok', false, 'reason', 'insufficient_credits', 'balance', v_balance);
  end if;

  v_balance := v_balance - p_amount;
  update org_billing
    set credit_balance = v_balance, updated_at = now()
    where org_id = p_org_id;
  insert into credit_ledger (org_id, delta, reason, ref, balance_after, created_by)
    values (p_org_id, -p_amount, left(p_reason, 80), left(p_ref, 120), v_balance, p_user_id);
  v_charged := true;
  return jsonb_build_object('ok', true, 'charged', v_charged, 'balance', v_balance);
end;
$$;

create or replace function public.billing_refund_credit(
  p_org_id uuid,
  p_user_id text,
  p_amount integer,
  p_reason text,
  p_ref text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_balance integer;
begin
  if p_org_id is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid then
    raise exception 'org mismatch';
  end if;
  if p_user_id is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'user mismatch';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid credit amount';
  end if;
  select credit_balance into v_balance
    from org_billing where org_id = p_org_id for update;
  if not found or v_balance is null then
    return jsonb_build_object('ok', true, 'balance', v_balance);
  end if;
  v_balance := v_balance + p_amount;
  update org_billing set credit_balance = v_balance, updated_at = now() where org_id = p_org_id;
  insert into credit_ledger (org_id, delta, reason, ref, balance_after, created_by)
    values (p_org_id, p_amount, left(p_reason, 80), left(p_ref, 120), v_balance, p_user_id);
  return jsonb_build_object('ok', true, 'balance', v_balance);
end;
$$;

-- Platform-owner controls. The Worker checks PLATFORM_ADMIN_* before calling;
-- the actor check here prevents a different authenticated user from reusing it.
create or replace function public.billing_admin_set(
  p_org_id uuid,
  p_plan_id text,
  p_status text,
  p_seats integer,
  p_credit_balance integer,
  p_reason text,
  p_actor text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old integer;
  v_delta integer;
  v_max_seats integer;
begin
  if p_actor is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  if p_status not in ('active', 'suspended') then
    raise exception 'invalid billing status';
  end if;
  if p_credit_balance is not null and p_credit_balance < 0 then
    raise exception 'invalid credit balance';
  end if;
  select max_seats into v_max_seats from plans where id = p_plan_id and active;
  if v_max_seats is null then
    raise exception 'unknown plan';
  end if;
  if p_seats is null or p_seats < 1 or p_seats > v_max_seats then
    raise exception 'invalid seat count';
  end if;

  select credit_balance into v_old from org_billing where org_id = p_org_id for update;
  if not found then
    insert into org_billing (org_id, plan_id, status, credit_balance, seats, updated_by, updated_at)
      values (p_org_id, p_plan_id, p_status, p_credit_balance, p_seats, p_actor, now());
    v_old := null;
  else
    update org_billing
      set plan_id = p_plan_id,
          status = p_status,
          seats = p_seats,
          credit_balance = p_credit_balance,
          updated_by = p_actor,
          updated_at = now()
      where org_id = p_org_id;
  end if;

  if p_credit_balance is distinct from v_old then
    v_delta := coalesce(p_credit_balance, 0) - coalesce(v_old, 0);
    insert into credit_ledger (org_id, delta, reason, ref, balance_after, created_by)
      values (p_org_id, v_delta, left(coalesce(p_reason, 'admin_adjust'), 80), 'admin', p_credit_balance, p_actor);
  end if;

  return jsonb_build_object(
    'orgId', p_org_id, 'planId', p_plan_id, 'status', p_status,
    'seats', p_seats, 'creditBalance', p_credit_balance
  );
end;
$$;

create or replace function public.billing_snapshot(p_org_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_result jsonb;
begin
  if p_org_id is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid then
    raise exception 'org mismatch';
  end if;
  select jsonb_build_object(
    'plan', jsonb_build_object(
      'id', p.id, 'name', p.name, 'priceCents', p.price_cents, 'currency', p.currency,
      'maxSeats', p.max_seats, 'aiDaily', p.ai_daily, 'ttsDaily', p.tts_daily,
      'pdfDaily', p.pdf_daily, 'storageBytes', p.storage_bytes,
      'monthlyCredits', p.monthly_credits, 'active', p.active, 'sortOrder', p.sort_order
    ),
    'billing', jsonb_build_object(
      'planId', b.plan_id, 'status', b.status, 'creditBalance', b.credit_balance,
      'seats', b.seats, 'periodStart', b.period_start, 'periodEnd', b.period_end
    ),
    'usage', jsonb_build_object(
      'aiToday', (select count(*)::int from ai_quota_reservations
        where org_id = p_org_id and created_at >= v_today
          and (status in ('success','error') or (status = 'reserved' and expires_at > now()))),
      'storageBytes', coalesce((select used_bytes from storage_usage where org_id = p_org_id), 0)
    ),
    'ledger', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'delta', l.delta, 'reason', l.reason, 'ref', l.ref,
        'balanceAfter', l.balance_after, 'createdBy', l.created_by, 'createdAt', l.created_at
      ) order by l.created_at desc)
      from (select * from credit_ledger where org_id = p_org_id order by created_at desc limit 20) l
    ), '[]'::jsonb)
  ) into v_result
  from org_billing b join plans p on p.id = b.plan_id
  where b.org_id = p_org_id;
  return coalesce(v_result, jsonb_build_object('plan', null, 'billing', null, 'usage', null, 'ledger', '[]'::jsonb));
end;
$$;

create or replace function public.billing_admin_list()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'orgId', o.id, 'name', o.name, 'kind', o.kind,
    'planId', b.plan_id, 'status', b.status, 'creditBalance', b.credit_balance,
    'seats', b.seats, 'aiToday', (
      select count(*)::int from ai_quota_reservations r
      where r.org_id = o.id and r.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
        and (r.status in ('success','error') or (r.status = 'reserved' and r.expires_at > now()))
    ),
    'storageBytes', coalesce((select used_bytes from storage_usage s where s.org_id = o.id), 0),
    'createdAt', o.created_at
  ) order by o.created_at desc), '[]'::jsonb)
  from organizations o left join org_billing b on b.org_id = o.id;
$$;

create or replace function public.billing_ensure_org(p_org_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  insert into org_billing (org_id, plan_id) values (p_org_id, 'free')
  on conflict (org_id) do nothing
$$;

revoke all on function public.billing_ensure_org(uuid) from public;
revoke all on function public.billing_consume_credit(uuid, text, integer, text, text) from public;
revoke all on function public.billing_refund_credit(uuid, text, integer, text, text) from public;
revoke all on function public.billing_admin_set(uuid, text, text, integer, integer, text, text) from public;
revoke all on function public.billing_snapshot(uuid) from public;
revoke all on function public.billing_admin_list() from public;

grant execute on function public.billing_ensure_org(uuid) to app_user;
grant execute on function public.billing_consume_credit(uuid, text, integer, text, text) to app_user;
grant execute on function public.billing_refund_credit(uuid, text, integer, text, text) to app_user;
grant execute on function public.billing_admin_set(uuid, text, text, integer, integer, text, text) to app_user;
grant execute on function public.billing_snapshot(uuid) to app_user;
grant execute on function public.billing_admin_list() to app_user;


-- Explicit board share links. Students may read a teacher board only with a
-- valid unexpired token; every query still carries app.current_org_id.
grant select, insert, update, delete on board_shares to app_user;
alter table board_shares enable row level security;
alter table board_shares force row level security;
drop policy if exists board_shares_org on board_shares;
create policy board_shares_org on board_shares
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);


-- Live classroom signals (hand raise, chat, voice question transcript).
grant select, insert, update on live_events to app_user;
alter table live_events enable row level security;
alter table live_events force row level security;
drop policy if exists live_events_org on live_events;
create policy live_events_org on live_events
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);

-- Under-18 gate: consent is written once by the user and read on workspace
-- creation. RLS scopes every read/write to the authenticated user.
grant select, insert, update, delete on user_consents to app_user;
alter table user_consents enable row level security;
alter table user_consents force row level security;
drop policy if exists user_consents_self on user_consents;
create policy user_consents_self on user_consents
  using (user_id = nullif(current_setting('app.current_user_id', true), ''))
  with check (user_id = nullif(current_setting('app.current_user_id', true), ''));


-- Organisation knowledge base (RAG). Documents and chunks are org-scoped by
-- RLS; retrieval also filters by org_id inside the scoped transaction.
grant select, insert, delete on knowledge_documents to app_user;
alter table knowledge_documents enable row level security;
alter table knowledge_documents force row level security;
drop policy if exists knowledge_documents_org on knowledge_documents;
create policy knowledge_documents_org on knowledge_documents
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);

grant select, insert, delete on knowledge_chunks to app_user;
alter table knowledge_chunks enable row level security;
alter table knowledge_chunks force row level security;
drop policy if exists knowledge_chunks_org on knowledge_chunks;
create policy knowledge_chunks_org on knowledge_chunks
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);


-- Onboarding profile and the class/subject records it creates are org-scoped.
-- They are read by every member (students included) and written by the member
-- who finishes the guide; org isolation is enforced here, not only in the API.
grant select, insert, update on org_profiles, org_classes, org_subjects to app_user;
alter table org_profiles enable row level security;
alter table org_profiles force row level security;
drop policy if exists org_profiles_org on org_profiles;
create policy org_profiles_org on org_profiles
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);

alter table org_classes enable row level security;
alter table org_classes force row level security;
drop policy if exists org_classes_org on org_classes;
create policy org_classes_org on org_classes
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);

alter table org_subjects enable row level security;
alter table org_subjects force row level security;
drop policy if exists org_subjects_org on org_subjects;
create policy org_subjects_org on org_subjects
  using (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid)
  with check (org_id = nullif(current_setting('app.current_org_id', true), '')::uuid);
