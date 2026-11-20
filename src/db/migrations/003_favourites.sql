-- 003: owner-pinned "quick picks" shown first on the order screen (most-ordered dishes are computed, not stored).
alter table menu_items add column is_favourite boolean not null default false;
