-- Reports, the dashboard and history all ask for one outlet's bills between two dates; without this they read every bill ever issued.
create index invoices_outlet_issued on invoices (outlet_id, issued_at, id);
-- The menu's "most ordered in the last 30 days".
create index order_items_outlet_created on order_items (outlet_id, created_at);

-- Postgres overestimates the dashboard's queries and compiles them (JIT) first, which took far longer than running them.
alter role pos_app set jit = off;
