-- Meal Tracker database schema
-- Run this in the Supabase SQL editor (Project -> SQL Editor -> New query).
--
-- Auth model: this app does NOT use Supabase Auth. "Cooper" and "Tia" are two
-- fixed rows in `users` with a bcrypt password hash, checked by a Next.js
-- server action. All writes happen server-side with the Supabase *service role*
-- key (which bypasses RLS) only after that server action verifies a signed
-- session cookie. The anon key is used for public, read-only access to power
-- the Map/Stats views without login. `users` has no public read policy at all.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────────────────

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('Cooper', 'Tia')),
  password_hash text not null
);

-- Chain level, e.g. "Chick-fil-A". Matched via exact name from Google Places.
create table if not exists restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

-- Specific physical location — powers map pins.
create table if not exists locations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  google_place_id text not null unique
);

-- Canonical items per restaurant/chain (chain locations share a menu).
create table if not exists item_master (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  category text not null check (category in ('entree', 'side')),
  canonical_name text not null,
  last_known_price numeric(10, 2),
  unique (restaurant_id, category, canonical_name)
);

-- One visit/log entry.
create table if not exists meals (
  id uuid primary key default gen_random_uuid(),
  logged_by_user_id uuid not null references users(id),
  location_id uuid not null references locations(id),
  date date not null default current_date,
  who_ate text not null check (who_ate in ('Cooper', 'Tia', 'Both')),
  paid_by text check (paid_by in ('Cooper', 'Tia')),
  notes text,
  created_at timestamptz not null default now(),
  constraint paid_by_only_when_both check (
    (who_ate = 'Both' and paid_by is not null) or
    (who_ate != 'Both' and paid_by is null)
  )
);

create table if not exists meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references meals(id) on delete cascade,
  person text not null check (person in ('Cooper', 'Tia')),
  category text not null check (category in ('entree', 'side')),
  item_name text not null,
  price numeric(10, 2),
  item_master_id uuid references item_master(id)
);

create table if not exists meal_photos (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references meals(id) on delete cascade,
  photo_url text not null,
  created_at timestamptz not null default now()
);
-- Note: receipt photos are processed for AI extraction client/server-side and
-- discarded — they are never written to this table or to Storage.

-- ─────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────

create index if not exists idx_locations_restaurant on locations(restaurant_id);
create index if not exists idx_meals_location on meals(location_id);
create index if not exists idx_meals_date on meals(date);
create index if not exists idx_meal_items_meal on meal_items(meal_id);
create index if not exists idx_meal_items_master on meal_items(item_master_id);
create index if not exists idx_item_master_restaurant on item_master(restaurant_id);
create index if not exists idx_meal_photos_meal on meal_photos(meal_id);

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────

alter table users enable row level security;
alter table restaurants enable row level security;
alter table locations enable row level security;
alter table item_master enable row level security;
alter table meals enable row level security;
alter table meal_items enable row level security;
alter table meal_photos enable row level security;

-- users: no policies at all -> anon/authenticated have zero access.
-- Only the service role (used server-side to verify login) can read it.

-- Public, read-only access for everything that powers the public Map/Stats views.
create policy "public read restaurants" on restaurants for select using (true);
create policy "public read locations" on locations for select using (true);
create policy "public read item_master" on item_master for select using (true);
create policy "public read meals" on meals for select using (true);
create policy "public read meal_items" on meal_items for select using (true);
create policy "public read meal_photos" on meal_photos for select using (true);

-- No insert/update/delete policies for anon/authenticated on any table —
-- all writes happen through server actions using the service role key,
-- which bypasses RLS entirely after the app verifies the session cookie.

-- ─────────────────────────────────────────────────────────────────────────
-- Storage (meal photos only — permanent, compressed; receipt photos never
-- touch storage)
-- ─────────────────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public)
values ('meal-photos', 'meal-photos', true)
on conflict (id) do nothing;

create policy "public read meal photos" on storage.objects
  for select using (bucket_id = 'meal-photos');

-- No public insert/update/delete storage policies — uploads happen server-side
-- with the service role key after the session cookie is verified.

-- ─────────────────────────────────────────────────────────────────────────
-- Seed the two fixed accounts
-- ─────────────────────────────────────────────────────────────────────────
-- Generated once by Claude Code during scaffolding — bcrypt hashes below.
-- The matching plaintext passwords were shared with you in chat and are
-- NOT stored anywhere in this repo. Re-run scripts/hash-password.mjs to
-- rotate a password, then update the corresponding row here.

insert into users (name, password_hash) values
  ('Cooper', '$2b$12$TNIpVuGcISCO0uq.vSMhau8SaJteBTk7nerXd7uEVUBQrSUy94AVO'),
  ('Tia', '$2b$12$a4VDMDW5oDa2AkTiTgykDuGCRZOCQCCyPcAr/iRkQ9eeSSe576MzW')
on conflict (name) do nothing;
