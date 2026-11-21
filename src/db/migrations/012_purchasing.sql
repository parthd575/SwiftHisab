-- 012: vendor order management. Orders placed with a vendor, goods received against them (which moves stock),
-- the vendor's bill for each receipt, and what has been paid. Receipts and payments are append-only money records.
create table purchase_orders (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  outlet_id uuid not null references outlets(id),
  vendor_id uuid not null references vendors(id),
  po_no int not null,
  status text not null default 'draft' check (status in ('draft', 'ordered', 'partial', 'received', 'cancelled')),
  expected_on date,
  note text,
  ordered_at timestamptz,
  closed_at timestamptz,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (outlet_id, po_no)
);
create index purchase_orders_vendor on purchase_orders (vendor_id, created_at desc);
create index purchase_orders_open on purchase_orders (outlet_id, status) where status in ('ordered', 'partial');

create table purchase_order_lines (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  po_id uuid not null references purchase_orders(id) on delete cascade,
  item_id uuid not null references menu_items(id),
  name text not null,
  unit text not null,
  qty numeric(12,3) not null check (qty > 0),
  unit_cost_paise int not null check (unit_cost_paise >= 0),
  received_qty numeric(12,3) not null default 0 check (received_qty >= 0),
  sort int not null default 0
);
create index purchase_order_lines_po on purchase_order_lines (po_id);

create table purchase_receipts (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  outlet_id uuid not null references outlets(id),
  po_id uuid references purchase_orders(id),
  vendor_id uuid not null references vendors(id),
  bill_no text,
  bill_date date,
  amount_paise int not null check (amount_paise >= 0),   -- what the vendor billed (incl. their GST)
  note text,
  received_at timestamptz not null default now(),
  created_by uuid references users(id)
);
create index purchase_receipts_vendor on purchase_receipts (vendor_id, received_at desc);
create index purchase_receipts_po on purchase_receipts (po_id) where po_id is not null;

create table purchase_receipt_lines (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  receipt_id uuid not null references purchase_receipts(id),
  po_line_id uuid references purchase_order_lines(id),
  item_id uuid not null references menu_items(id),
  name text not null,
  unit text not null,
  qty numeric(12,3) not null check (qty > 0),
  unit_cost_paise int not null check (unit_cost_paise >= 0)
);
create index purchase_receipt_lines_receipt on purchase_receipt_lines (receipt_id);

create table vendor_payments (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  outlet_id uuid not null references outlets(id),
  vendor_id uuid not null references vendors(id),
  receipt_id uuid references purchase_receipts(id),      -- the bill it settles, or null for money on account
  amount_paise int not null check (amount_paise > 0),
  method text not null check (method in ('cash', 'upi', 'card', 'bank', 'other')),
  ref text,
  note text,
  paid_at timestamptz not null default now(),
  created_by uuid references users(id)
);
create index vendor_payments_vendor on vendor_payments (vendor_id, paid_at desc);

do $$ declare t text; begin
  foreach t in array array['purchase_orders', 'purchase_order_lines', 'purchase_receipts', 'purchase_receipt_lines', 'vendor_payments'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy tenant_isolation on %I using (tenant_id = app_tenant()) with check (tenant_id = app_tenant())', t);
  end loop;
end $$;
grant select, insert, update on purchase_orders to pos_app;
grant select, insert, update, delete on purchase_order_lines to pos_app;   -- a draft's lines are rewritten; the route refuses once ordered
grant select, insert on purchase_receipts, purchase_receipt_lines, vendor_payments to pos_app;   -- money records: never edited or deleted
