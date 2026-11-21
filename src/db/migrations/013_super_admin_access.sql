-- 013: super admin access. A super admin "opens" a client as its admin (owner). The owner's id is found with a
-- definer function because the runtime role cannot read users outside a tenant context.
create function admin_owner_id(p_tenant uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select u.id from users u where u.tenant_id = p_tenant and u.role = 'owner' and u.active order by u.created_at limit 1
$$;
revoke all on function admin_owner_id(uuid) from public;
grant execute on function admin_owner_id(uuid) to pos_app;
