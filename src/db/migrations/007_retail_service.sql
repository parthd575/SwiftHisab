-- 007: what kirana stores and garages need on top of the restaurant core.
-- Catalogue items become products/services/parts; quantities can be fractional (kg, litre); stock is a ledger;
-- customers carry a credit account (khata). Orders gain a customer and two non-restaurant channels.

alter table menu_items
  add column kind text not null default 'dish' check (kind in ('dish', 'product', 'service', 'part')),
  add column unit text not null default 'pc' check (unit in ('pc', 'kg', 'g', 'l', 'ml', 'm', 'dozen', 'pack', 'box', 'hr')),
  add column barcode text check (barcode is null or char_length(barcode) between 4 and 40),
  add column mrp_paise integer check (mrp_paise is null or mrp_paise >= 0),
  add column purchase_price_paise integer check (purchase_price_paise is null or purchase_price_paise >= 0),
  add column track_stock boolean not null default false,
  add column stock_qty numeric(12,3) not null default 0,
  add column reorder_level numeric(12,3) check (reorder_level is null or reorder_level >= 0);
create unique index menu_items_barcode_uq on menu_items (outlet_id, barcode) where barcode is not null and archived_at is null;

alter table order_items
  alter column qty type numeric(12,3),
  add column unit text not null default 'pc';

alter table payments drop constraint payments_method_check;
alter table payments add constraint payments_method_check check (method in ('cash', 'upi', 'card', 'other', 'credit'));

-- ---------------------------------------------------------------- customers (shared by kirana khata and garage vehicles)
create table customers (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  name text not null,
  phone text,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$'),
  address text,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index customers_phone_uq on customers (tenant_id, phone) where phone is not null and archived_at is null;

alter table orders add column customer_id uuid references customers(id);
alter table orders drop constraint orders_channel_check;
alter table orders add constraint orders_channel_check check (channel in ('dine_in', 'takeaway', 'zomato', 'swiggy', 'counter', 'job'));

-- Khata: append-only. Positive = customer owes more (sale on credit); negative = customer paid. Balance = sum.
create table ledger_entries (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  outlet_id uuid not null references outlets(id),
  customer_id uuid not null references customers(id),
  kind text not null check (kind in ('sale_credit', 'payment', 'credit_reversal')),
  amount_paise integer not null check (amount_paise <> 0),
  order_id uuid references orders(id),
  method text,
  note text,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index ledger_customer on ledger_entries (customer_id, created_at desc);

-- Stock: append-only movements; menu_items.stock_qty is the running total kept in step inside the same transaction.
create table stock_movements (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  outlet_id uuid not null references outlets(id),
  item_id uuid not null references menu_items(id),
  kind text not null check (kind in ('opening', 'purchase', 'sale', 'return', 'adjust')),
  qty_delta numeric(12,3) not null check (qty_delta <> 0),
  unit_cost_paise integer,
  order_id uuid references orders(id),
  note text,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index stock_item on stock_movements (item_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['customers', 'ledger_entries', 'stock_movements'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy tenant_isolation on %I using (tenant_id = app_tenant()) with check (tenant_id = app_tenant())', t);
    execute format('grant select, insert, update, delete on %I to pos_app', t);
  end loop;
end $$;
revoke update, delete on ledger_entries, stock_movements from pos_app;
