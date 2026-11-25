-- 002: Home pins — a lightweight, parallel system for logging home-cooked
-- meals (Cooper's house, Tia's house, etc.), separate from the restaurant
-- tracking in schema.sql. Deliberately has no pricing/menu structure — that
-- doesn't fit home cooking. Photos reuse the existing public `meal-photos`
-- storage bucket (already created by schema.sql) under a `home/` prefix.
--
-- Run this in the Supabase SQL editor after schema.sql has already been run.

create table if not exists home_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lat double precision not null,
  lng double precision not null
);

create table if not exists home_meals (
  id uuid primary key default gen_random_uuid(),
  home_location_id uuid not null references home_locations(id) on delete cascade,
  logged_by_user_id uuid not null references users(id),
  date date not null default current_date,
  who_ate text not null check (who_ate in ('Cooper', 'Tia', 'Both')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists home_meal_photos (
  id uuid primary key default gen_random_uuid(),
  home_meal_id uuid not null references home_meals(id) on delete cascade,
  photo_url text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_home_meals_location on home_meals(home_location_id);
create index if not exists idx_home_meal_photos_meal on home_meal_photos(home_meal_id);

alter table home_locations enable row level security;
alter table home_meals enable row level security;
alter table home_meal_photos enable row level security;

-- Public, read-only — consistent with the rest of the app (Map/Stats are
-- public; only logging/editing requires auth, enforced server-side).
create policy "public read home_locations" on home_locations for select using (true);
create policy "public read home_meals" on home_meals for select using (true);
create policy "public read home_meal_photos" on home_meal_photos for select using (true);

-- No insert/update/delete policies — all writes go through server actions
-- using the secret key, after the session cookie is verified.
