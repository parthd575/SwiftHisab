-- 004: subscription state per business (tenant). Display and reporting only for now: nothing is locked when it ends.
-- New and existing tenants start on a 14-day trial of the paid plan.
alter table tenants
  add column plan text not null default 'pro' check (plan in ('free', 'pro')),
  add column subscription_status text not null default 'trial' check (subscription_status in ('trial', 'active', 'past_due', 'cancelled')),
  add column subscription_ends_at timestamptz not null default now() + interval '14 days';  -- trial end, next renewal, or end of access
