-- 011: kirana stock rule + licence documents.
-- allow_negative_stock: kirana stores sell only what the shelf holds, unless the owner allows selling below zero.
alter table outlets add column allow_negative_stock boolean not null default false;
-- Stock is always tracked for a kirana store's products.
update menu_items set track_stock = true
 where kind = 'product' and tenant_id in (select id from tenants where business_type = 'kirana');

-- GST / FSSAI certificates (image or PDF) kept with the business, one per kind.
create table outlet_documents (
  id uuid primary key,
  tenant_id uuid not null references tenants(id),
  outlet_id uuid not null references outlets(id),
  kind text not null check (kind in ('gst', 'fssai')),
  filename text not null,
  mime text not null check (mime in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  size_bytes int not null,
  data bytea not null,
  uploaded_by uuid references users(id),
  uploaded_at timestamptz not null default now(),
  unique (outlet_id, kind)
);
alter table outlet_documents enable row level security;
alter table outlet_documents force row level security;
create policy tenant_isolation on outlet_documents using (tenant_id = app_tenant()) with check (tenant_id = app_tenant());
grant select, insert, update, delete on outlet_documents to pos_app;
