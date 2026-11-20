-- 010: an issued invoice is never edited. Changing a bill's discount cancels it with a credit note and issues a replacement,
-- so an order can carry more than one invoice over its life, but only a chain: each replacement points at the invoice it replaces.
alter table invoices add column replaces_invoice_id uuid references invoices(id);
drop index invoices_one_per_order;
create unique index invoices_one_per_order on invoices (order_id) where document_type <> 'credit_note' and replaces_invoice_id is null;
create unique index invoices_one_replacement on invoices (replaces_invoice_id) where replaces_invoice_id is not null;
