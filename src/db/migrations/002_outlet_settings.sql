-- 002: business profile, logo, GST defaults and per-outlet settings.
alter table outlets
  add column phone text check (phone is null or phone ~ '^[0-9+ -]{6,20}$'),
  add column logo text check (logo is null or (char_length(logo) <= 400000 and logo ~ '^data:image/(png|jpeg|webp);base64,')),
  add column default_gst_bps integer not null default 500 check (default_gst_bps in (0, 250, 500, 1200, 1800, 2800)),
  add column round_off boolean not null default true,        -- round bill totals to the nearest rupee
  add column settings jsonb not null default '{}';           -- print + kitchen preferences (validated by the API)
