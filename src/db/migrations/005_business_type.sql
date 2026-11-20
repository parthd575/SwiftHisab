-- 005: what kind of business a client runs. Set by the platform admin; drives which screens the app loads after login.
-- Existing clients are restaurants.
alter table tenants
  add column business_type text not null default 'restaurant' check (business_type in ('restaurant', 'garage', 'kirana'));
