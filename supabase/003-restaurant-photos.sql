-- 003: Restaurant photos — a thumbnail per restaurant chain (fetched from
-- Google Places, one of that restaurant's locations) shown next to its name
-- in the Stats "Most visited" / "Most ordered" lists. Nullable — a restaurant
-- with no fetchable photo just falls back to an initial-letter avatar in the
-- UI.
--
-- Run this in the Supabase SQL editor after schema.sql and 002-home-pins.sql
-- have already been run.

alter table restaurants add column if not exists photo_url text;
