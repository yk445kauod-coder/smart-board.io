-- Phase 3 / P3-ADM-01b: platform administration. Every table below is
-- reachable only through the SECURITY DEFINER functions; app_user gets no
-- direct table grants. Platform-owner checks live in the Worker; the actor
-- check here binds each call to the authenticated session.
revoke all on table activation_codes from app_user, public;
revoke all on table activation_redemptions from app_user, public;
revoke all on table feature_flags from app_user, public;
revoke all on table manual_payments from app_user, public;
revoke all on table platform_audit from app_user, public;

insert into feature_flags (key, enabled, description) values
  ('atlas', true, 'Atlas map page and agent atlas cards'),
  ('science_lab', true, 'Science Lab periodic table and molecule viewer'),
  ('activation_codes', true, 'Organisation activation code redemption'),
  ('admin_impersonation', true, 'Read-only platform-owner organisation preview')
on conflict (key) do nothing;

create or replace function public.admin_list_users()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', m.user_id, 'email', m.email, 'orgId', o.id, 'orgName', o.name,
    'role', m.role, 'joinedAt', m.created_at
  ) order by o.name, m.role, m.email), '[]'::jsonb)
  from memberships m join organizations o on o.id = m.org_id;
$$;

create or replace function public.admin_set_member_role(
  p_org_id uuid, p_user_id text, p_role text, p_actor text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owners integer;
  v_current text;
begin
  if p_actor is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  if p_role not in ('owner', 'admin', 'teacher', 'student') then
    raise exception 'invalid role';
  end if;
  select role into v_current from memberships
    where org_id = p_org_id and user_id = p_user_id for update;
  if not found then
    raise exception 'member not found';
  end if;
  if v_current = 'owner' and p_role <> 'owner' then
    select count(*) into v_owners from memberships where org_id = p_org_id and role = 'owner';
    if v_owners <= 1 then
      raise exception 'cannot demote the last owner';
    end if;
  end if;
  update memberships set role = p_role where org_id = p_org_id and user_id = p_user_id;
  insert into platform_audit (actor_user_id, action, target, meta)
    values (p_actor, 'admin.member.role', p_org_id::text || ':' || p_user_id,
      jsonb_build_object('orgId', p_org_id, 'userId', p_user_id, 'from', v_current, 'to', p_role));
  return jsonb_build_object('ok', true, 'role', p_role);
end;
$$;

create or replace function public.admin_create_activation_code(
  p_code_hash text, p_hint text, p_plan_id text, p_days integer,
  p_max_uses integer, p_expires_at timestamptz, p_actor text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_actor is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  if p_days is null or p_days < 1 or p_days > 3650 then raise exception 'invalid days'; end if;
  if p_max_uses is null or p_max_uses < 1 or p_max_uses > 10000 then raise exception 'invalid max uses'; end if;
  if not exists (select 1 from plans where id = p_plan_id and active) then raise exception 'unknown plan'; end if;
  insert into activation_codes (code_hash, hint, plan_id, days, max_uses, expires_at, created_by)
    values (p_code_hash, left(coalesce(p_hint, ''), 20), p_plan_id, p_days, p_max_uses, p_expires_at, p_actor)
    returning id into v_id;
  insert into platform_audit (actor_user_id, action, target, meta)
    values (p_actor, 'admin.activation.create', v_id::text,
      jsonb_build_object('planId', p_plan_id, 'days', p_days, 'maxUses', p_max_uses));
  return jsonb_build_object('id', v_id, 'hint', left(coalesce(p_hint, ''), 20), 'planId', p_plan_id,
    'days', p_days, 'maxUses', p_max_uses, 'expiresAt', p_expires_at);
end;
$$;

create or replace function public.admin_list_activation_codes()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'hint', c.hint, 'planId', c.plan_id, 'planName', p.name,
    'days', c.days, 'maxUses', c.max_uses, 'uses', c.uses,
    'expiresAt', c.expires_at, 'active', c.active, 'createdAt', c.created_at,
    'redemptions', (select count(*)::int from activation_redemptions r where r.code_id = c.id)
  ) order by c.created_at desc), '[]'::jsonb)
  from activation_codes c join plans p on p.id = c.plan_id;
$$;

create or replace function public.billing_redeem_code(
  p_code_hash text, p_org_id uuid, p_user_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_code activation_codes%rowtype;
  v_plan plans%rowtype;
  v_old_balance integer;
  v_new_balance integer;
  v_period_end timestamptz;
begin
  if p_org_id is distinct from nullif(current_setting('app.current_org_id', true), '')::uuid then
    raise exception 'org mismatch';
  end if;
  if p_user_id is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'user mismatch';
  end if;
  select * into v_code from activation_codes where code_hash = p_code_hash for update;
  if not found or not v_code.active then
    return jsonb_build_object('ok', false, 'reason', 'invalid_code');
  end if;
  if v_code.expires_at is not null and v_code.expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'expired_code');
  end if;
  if v_code.uses >= v_code.max_uses then
    return jsonb_build_object('ok', false, 'reason', 'code_exhausted');
  end if;
  begin
    insert into activation_redemptions (code_id, org_id, user_id)
      values (v_code.id, p_org_id, p_user_id);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'already_redeemed');
  end;
  update activation_codes set uses = uses + 1 where id = v_code.id;
  select * into v_plan from plans where id = v_code.plan_id and active;
  if not found then raise exception 'unknown plan'; end if;

  v_period_end := now() + make_interval(days => v_code.days);
  select credit_balance into v_old_balance from org_billing where org_id = p_org_id for update;
  if not found then
    v_new_balance := nullif(v_plan.monthly_credits, 0);
    insert into org_billing (org_id, plan_id, status, seats, credit_balance, period_start, period_end, updated_by, updated_at)
      values (p_org_id, v_plan.id, 'active', 1, v_new_balance, now(), v_period_end, p_user_id, now());
  else
    v_new_balance := case when v_old_balance is null then nullif(v_plan.monthly_credits, 0)
                          else v_old_balance + v_plan.monthly_credits end;
    update org_billing set
      plan_id = v_plan.id, status = 'active',
      seats = least(greatest(seats, 1), v_plan.max_seats),
      credit_balance = v_new_balance, period_start = now(), period_end = v_period_end,
      updated_by = p_user_id, updated_at = now()
      where org_id = p_org_id;
  end if;
  if v_plan.monthly_credits > 0 then
    insert into credit_ledger (org_id, delta, reason, ref, balance_after, created_by)
      values (p_org_id, v_plan.monthly_credits, 'activation', left(v_code.hint, 120), v_new_balance, p_user_id);
  end if;
  insert into audit_log (org_id, actor_user_id, action, target, meta)
    values (p_org_id, p_user_id, 'billing.activation.redeem', v_code.id::text,
      jsonb_build_object('planId', v_plan.id, 'days', v_code.days, 'credits', v_plan.monthly_credits));
  return jsonb_build_object('ok', true, 'planId', v_plan.id, 'planName', v_plan.name,
    'days', v_code.days, 'credits', v_plan.monthly_credits, 'periodEnd', v_period_end);
end;
$$;

create or replace function public.admin_list_feature_flags()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', f.key, 'enabled', f.enabled, 'description', f.description,
    'updatedBy', f.updated_by, 'updatedAt', f.updated_at
  ) order by f.key), '[]'::jsonb) from feature_flags f;
$$;

create or replace function public.admin_set_feature_flag(p_key text, p_enabled boolean, p_actor text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_actor is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  if p_key is null or length(p_key) < 2 or length(p_key) > 60 then raise exception 'invalid flag'; end if;
  insert into feature_flags (key, enabled, updated_by, updated_at)
    values (p_key, p_enabled, p_actor, now())
    on conflict (key) do update set enabled = excluded.enabled, updated_by = p_actor, updated_at = now();
  insert into platform_audit (actor_user_id, action, target, meta)
    values (p_actor, 'admin.flag.set', p_key, jsonb_build_object('enabled', p_enabled));
  return jsonb_build_object('key', p_key, 'enabled', p_enabled);
end;
$$;

create or replace function public.admin_record_payment(
  p_org_id uuid, p_amount_cents integer, p_currency text, p_method text,
  p_reference text, p_note text, p_actor text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_actor is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'invalid amount'; end if;
  if not exists (select 1 from organizations where id = p_org_id) then raise exception 'unknown org'; end if;
  insert into manual_payments (org_id, amount_cents, currency, method, reference, note, created_by)
    values (p_org_id, p_amount_cents, left(coalesce(p_currency, 'USD'), 3), left(coalesce(p_method, 'manual'), 40),
      left(coalesce(p_reference, ''), 120), left(coalesce(p_note, ''), 500), p_actor)
    returning id into v_id;
  insert into platform_audit (actor_user_id, action, target, meta)
    values (p_actor, 'admin.payment.record', v_id::text,
      jsonb_build_object('orgId', p_org_id, 'amountCents', p_amount_cents, 'currency', p_currency));
  return jsonb_build_object('id', v_id, 'orgId', p_org_id, 'amountCents', p_amount_cents);
end;
$$;

create or replace function public.admin_list_manual_payments()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'orgId', p.org_id, 'orgName', o.name, 'amountCents', p.amount_cents,
    'currency', p.currency, 'method', p.method, 'reference', p.reference,
    'note', p.note, 'createdAt', p.created_at
  ) order by p.created_at desc), '[]'::jsonb)
  from manual_payments p join organizations o on o.id = p.org_id;
$$;

create or replace function public.admin_report()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'orgs', (select count(*)::int from organizations),
    'activeOrgs', (select count(*)::int from org_billing where status = 'active'),
    'suspendedOrgs', (select count(*)::int from org_billing where status = 'suspended'),
    'plans', (select coalesce(jsonb_object_agg(plan_id, n), '{}'::jsonb)
      from (select plan_id, count(*)::int as n from org_billing group by plan_id) s),
    'mrrCents', (select coalesce(sum(p.price_cents), 0)::bigint
      from org_billing b join plans p on p.id = b.plan_id where b.status = 'active'),
    'aiToday', (select count(*)::int from ai_quota_reservations
      where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
        and (status in ('success','error') or (status = 'reserved' and expires_at > now()))),
    'storageBytes', (select coalesce(sum(used_bytes), 0)::bigint from storage_usage),
    'creditsOutstanding', (select coalesce(sum(credit_balance), 0)::bigint from org_billing where credit_balance is not null),
    'manualPaymentsCents', (select coalesce(sum(amount_cents), 0)::bigint from manual_payments),
    'activationRedemptions', (select count(*)::int from activation_redemptions),
    'platformActions', (select count(*)::int from platform_audit)
  );
$$;

create or replace function public.admin_org_preview(p_org_id uuid, p_actor text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_result jsonb;
begin
  if p_actor is distinct from nullif(current_setting('app.current_user_id', true), '') then
    raise exception 'actor mismatch';
  end if;
  select jsonb_build_object(
    'org', jsonb_build_object('id', o.id, 'name', o.name, 'kind', o.kind, 'createdAt', o.created_at),
    'billing', (select jsonb_build_object('planId', b.plan_id, 'status', b.status,
      'seats', b.seats, 'creditBalance', b.credit_balance, 'periodEnd', b.period_end)
      from org_billing b where b.org_id = o.id),
    'counts', jsonb_build_object(
      'members', (select count(*)::int from memberships m where m.org_id = o.id),
      'projects', (select count(*)::int from projects pr where pr.org_id = o.id),
      'boards', (select count(*)::int from boards bo where bo.org_id = o.id)
    ),
    'recentAudit', (select coalesce(jsonb_agg(jsonb_build_object(
        'action', a.action, 'actor', a.actor_user_id, 'target', a.target, 'createdAt', a.created_at
      ) order by a.created_at desc), '[]'::jsonb)
      from (select * from audit_log al where al.org_id = o.id order by al.created_at desc limit 10) a)
  ) into v_result
  from organizations o where o.id = p_org_id;
  if v_result is null then raise exception 'unknown org'; end if;
  insert into platform_audit (actor_user_id, action, target, meta)
    values (p_actor, 'admin.org.preview', p_org_id::text, jsonb_build_object('orgId', p_org_id));
  return v_result;
end;
$$;

create or replace function public.admin_list_platform_audit(p_limit integer default 50)
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'actor', a.actor_user_id, 'action', a.action,
    'target', a.target, 'meta', a.meta, 'createdAt', a.created_at
  ) order by a.created_at desc), '[]'::jsonb)
  from (select * from platform_audit order by created_at desc limit least(greatest(p_limit, 1), 200)) a;
$$;

revoke all on function public.admin_list_users() from public;
revoke all on function public.admin_set_member_role(uuid, text, text, text) from public;
revoke all on function public.admin_create_activation_code(text, text, text, integer, integer, timestamptz, text) from public;
revoke all on function public.admin_list_activation_codes() from public;
revoke all on function public.billing_redeem_code(text, uuid, text) from public;
revoke all on function public.admin_list_feature_flags() from public;
revoke all on function public.admin_set_feature_flag(text, boolean, text) from public;
revoke all on function public.admin_record_payment(uuid, integer, text, text, text, text, text) from public;
revoke all on function public.admin_list_manual_payments() from public;
revoke all on function public.admin_report() from public;
revoke all on function public.admin_org_preview(uuid, text) from public;
revoke all on function public.admin_list_platform_audit(integer) from public;

grant execute on function public.admin_list_users() to app_user;
grant execute on function public.admin_set_member_role(uuid, text, text, text) to app_user;
grant execute on function public.admin_create_activation_code(text, text, text, integer, integer, timestamptz, text) to app_user;
grant execute on function public.admin_list_activation_codes() to app_user;
grant execute on function public.billing_redeem_code(text, uuid, text) to app_user;
grant execute on function public.admin_list_feature_flags() to app_user;
grant execute on function public.admin_set_feature_flag(text, boolean, text) to app_user;
grant execute on function public.admin_record_payment(uuid, integer, text, text, text, text, text) to app_user;
grant execute on function public.admin_list_manual_payments() to app_user;
grant execute on function public.admin_report() to app_user;
grant execute on function public.admin_org_preview(uuid, text) to app_user;
grant execute on function public.admin_list_platform_audit(integer) to app_user;
