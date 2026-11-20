-- 009: vendor contacts (suppliers). Shared by every business type; stock receipts can name the vendor they came from.
create table vendors (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  name text not null,
  phone text,
  contact_person text,
  category text,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$'),
  address text,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index vendors_tenant_name on vendors (tenant_id, lower(name)) where archived_at is null;
alter table vendors enable row level security;
alter table vendors force row level security;
create policy tenant_isolation on vendors using (tenant_id = app_tenant()) with check (tenant_id = app_tenant());
grant select, insert, update, delete on vendors to pos_app;

alter table stock_movements add column vendor_id uuid references vendors(id);
create index stock_vendor on stock_movements (vendor_id, created_at desc) where vendor_id is not null;
