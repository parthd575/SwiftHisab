-- 008: garage. A job card is an order (channel 'job') plus the vehicle and the workshop's own status flow.
-- Labour and parts are ordinary catalogue items (kind service / part), so billing, GST, stock and payments are the shared ones.

alter table order_items add column kind text not null default 'dish';   -- copied from the item when added, so a job can group labour and parts

create table vehicles (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  customer_id uuid references customers(id),
  reg_no text not null,                      -- upper case, no spaces: GJ01AB1234
  make text,
  model text,
  year integer check (year is null or year between 1950 and 2100),
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index vehicles_reg_uq on vehicles (tenant_id, reg_no) where archived_at is null;

create table job_cards (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  outlet_id uuid not null references outlets(id) on delete cascade,
  order_id uuid not null unique references orders(id),
  vehicle_id uuid not null references vehicles(id),
  job_no integer not null,
  status text not null default 'received' check (status in ('received', 'inspecting', 'estimate', 'approved', 'in_progress', 'ready', 'delivered', 'cancelled')),
  odometer_km integer check (odometer_km is null or odometer_km >= 0),
  complaint text,
  promised_at timestamptz,
  mechanic_id uuid references users(id),
  approved_at timestamptz,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (outlet_id, job_no)
);
create index job_cards_status on job_cards (outlet_id, status);
create index job_cards_vehicle on job_cards (vehicle_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['vehicles', 'job_cards'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy tenant_isolation on %I using (tenant_id = app_tenant()) with check (tenant_id = app_tenant())', t);
    execute format('grant select, insert, update, delete on %I to pos_app', t);
  end loop;
end $$;
