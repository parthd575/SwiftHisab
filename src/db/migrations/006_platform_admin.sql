-- 006: platform admin (SwiftHisab staff who manage client businesses). Admins are not tenant users, so these tables carry no tenant_id / RLS.
-- The app role can only reach them through the narrow SECURITY DEFINER functions below (same pattern as login lookups).
alter table tenants
  add column suspended_at timestamptz,
  add column contact_phone text,
  add column city text,
  add column notes text;

create table platform_admins (
  id uuid primary key,
  name text not null,
  email text not null,
  password_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index platform_admins_email_uq on platform_admins (lower(email));

-- Every admin action is recorded: who, which client, what changed.
create table platform_audit (
  id uuid primary key,
  admin_id uuid not null references platform_admins(id),
  client_id uuid references tenants(id) on delete set null,
  action text not null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index platform_audit_client on platform_audit (client_id, at desc);
grant select, insert on platform_audit to pos_app;
revoke update, delete on platform_audit from pos_app;

create function admin_find_by_email(p_email text)
returns table (id uuid, name text, password_hash text, active boolean)
language sql security definer set search_path = public as $$
  select a.id, a.name, a.password_hash, a.active from platform_admins a where lower(a.email) = lower(p_email)
$$;

create function admin_find_by_id(p_id uuid)
returns table (id uuid, name text, email text, active boolean)
language sql security definer set search_path = public as $$
  select a.id, a.name, a.email, a.active from platform_admins a where a.id = p_id
$$;

-- One row per client business with the numbers the admin list needs. p_id narrows it to a single client.
create function admin_clients(p_id uuid default null)
returns table (
  id uuid, slug text, name text, business_type text, plan text, subscription_status text, subscription_ends_at timestamptz,
  suspended_at timestamptz, contact_phone text, city text, notes text, created_at timestamptz,
  staff_count bigint, outlet_count bigint, invoice_count bigint, last_login_at timestamptz, owner_name text, owner_email text
)
language sql security definer set search_path = public as $$
  select t.id, t.slug, t.name, t.business_type, t.plan, t.subscription_status, t.subscription_ends_at,
    t.suspended_at, t.contact_phone, t.city, t.notes, t.created_at,
    (select count(*) from users u where u.tenant_id = t.id and u.active),
    (select count(*) from outlets o where o.tenant_id = t.id),
    (select count(*) from invoices i where i.tenant_id = t.id),
    (select max(a.created_at) from audit_log a where a.tenant_id = t.id and a.action = 'auth.login'),
    (select u.name from users u where u.tenant_id = t.id and u.role = 'owner' order by u.created_at limit 1),
    (select u.email from users u where u.tenant_id = t.id and u.role = 'owner' order by u.created_at limit 1)
  from tenants t where p_id is null or t.id = p_id order by t.created_at desc
$$;

-- Applies only the keys present in the patch (camelCase), so "leave alone" and "set to null" stay distinct.
create function admin_set_client(p_id uuid, p_patch jsonb) returns void
language sql security definer set search_path = public as $$
  update tenants set
    name = case when p_patch ? 'name' then p_patch->>'name' else name end,
    business_type = case when p_patch ? 'businessType' then p_patch->>'businessType' else business_type end,
    plan = case when p_patch ? 'plan' then p_patch->>'plan' else plan end,
    subscription_status = case when p_patch ? 'subscriptionStatus' then p_patch->>'subscriptionStatus' else subscription_status end,
    subscription_ends_at = case when p_patch ? 'subscriptionEndsAt' then (p_patch->>'subscriptionEndsAt')::timestamptz else subscription_ends_at end,
    suspended_at = case when p_patch ? 'suspended' then (case when (p_patch->>'suspended')::boolean then coalesce(suspended_at, now()) else null end) else suspended_at end,
    contact_phone = case when p_patch ? 'contactPhone' then p_patch->>'contactPhone' else contact_phone end,
    city = case when p_patch ? 'city' then p_patch->>'city' else city end,
    notes = case when p_patch ? 'notes' then p_patch->>'notes' else notes end
  where id = p_id
$$;

-- Owner password reset for a client (the admin hands over a temporary password).
create function admin_reset_owner(p_tenant uuid, p_hash text) returns uuid
language sql security definer set search_path = public as $$
  update users set password_hash = p_hash, failed_attempts = 0, locked_until = null
  where id = (select u.id from users u where u.tenant_id = p_tenant and u.role = 'owner' order by u.created_at limit 1)
  returning id
$$;

revoke all on function admin_find_by_email(text), admin_find_by_id(uuid), admin_clients(uuid), admin_set_client(uuid, jsonb), admin_reset_owner(uuid, text) from public;
grant execute on function admin_find_by_email(text), admin_find_by_id(uuid), admin_clients(uuid), admin_set_client(uuid, jsonb), admin_reset_owner(uuid, text) to pos_app;
