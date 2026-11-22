-- An empty counter bill (nothing was ever added) is scrap: the sell screen opens one in advance. It must be possible to throw it away
-- without a trace, but order events stay append-only for every real order. A delete is allowed only when the order itself is gone
-- (that is what deleting an order cascades into); a direct delete or any update is still refused.
create or replace function forbid_order_event_mutation() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from orders where id = old.order_id) then
    return old;
  end if;
  raise exception '% on % is not allowed (append-only)', tg_op, tg_table_name
    using errcode = 'integrity_constraint_violation';
end $$;

drop trigger order_events_append_only on order_events;
create trigger order_events_append_only before update or delete on order_events
  for each row execute function forbid_order_event_mutation();
