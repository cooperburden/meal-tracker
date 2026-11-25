# Meal Tracker App — Master Build Spec (Final)

## Overview
A private, mobile-first web app for two users (Cooper + Tia) to log every restaurant meal they eat, individually or together. Map view is the default/home screen. Anyone with the link can view the map and stats — no login required to browse. Only Cooper and Tia can log, edit, or delete meals.

## Tech Stack
- **Framework:** Next.js (App Router), React, TypeScript
- **Database:** Supabase (Postgres)
- **File storage:** Supabase Storage (meal photos only — receipt photos are NOT retained)
- **Maps:** Mapbox, dark mode style tuned to look close to Apple Maps' dark theme (navy/slate background, muted greens, clean minimal labels). Zoom-based marker labels (see Map View).
- **Restaurant search/autocomplete:** Google Places API (Autocomplete + Place Details), location-biased toward Utah County first, with a search bar to broaden to any city
- **AI features (via Claude API):**
  - Receipt photo → extract line items + prices (vision)
  - Item-name deduplication safety net ("Fries" vs "French Fries" — same; "Fried Chicken Sandwich" vs "Grilled Chicken Sandwich" — different). Since items are primarily selected from prior orders (see below), this is a light backstop for newly-typed items, not the primary matching mechanism.
- **Auth:** Two fixed accounts (Cooper, Tia), persistent/long-lived login sessions — no re-login every visit
- **Hosting:** Vercel
- **Styling:** Tailwind CSS
- **PWA:** Installable to phone home screen (manifest + icons), opens full-screen like a native app

## Navigation
- **Logged out (public viewers):** 2 tabs — **Map** (default/home), **Stats**
- **Logged in (Cooper or Tia):** 3 tabs — **Add Meal**, **Map** (default/home), **Stats**
- Map is always the default landing view for everyone.

## Data Model

**users**
- id, name (`Cooper` / `Tia`), password_hash

**restaurants** (chain level, e.g. "Chick-fil-A")
- id, name (matched via exact name from Google Places — same name = same chain, automatic, no manual confirmation needed)

**locations** (specific physical location — powers map pins)
- id, restaurant_id (FK), address, lat, lng, google_place_id

**meals** (one visit/log entry)
- id, logged_by_user_id (FK — who submitted it, record-keeping only, not a permission gate)
- location_id (FK)
- date (defaults to today, editable via calendar picker for past meals)
- who_ate ("Cooper" / "Tia" / "Both")
- paid_by ("Cooper" / "Tia" — only asked/relevant when who_ate = "Both")
- notes

**meal_items**
- id, meal_id (FK)
- person ("Cooper" / "Tia" — required even when who_ate = "Both", so individual stats stay accurate)
- category ("entree" / "side" — sides include drinks/desserts/add-ons)
- item_name
- price
- item_master_id (FK, nullable — links to a canonical item saved at the restaurant/chain level)

**item_master** (canonical items per RESTAURANT/CHAIN, not per location — since chain locations share a menu)
- id, restaurant_id (FK), category ("entree"/"side"), canonical_name, last_known_price

**meal_photos**
- id, meal_id (FK), photo_url (compressed, permanent)

> Note: Receipt photos are processed for AI extraction and then discarded — never written to permanent storage.

## Features

### 1. Log a Meal (auth required — Cooper/Tia only)
- **Restaurant search:** Google Places Autocomplete, biased to Utah County first, with a search bar to look up other cities. Chain matching (same restaurant name = same chain) happens automatically; each selected result becomes/reuses its own `location` row (for map pins) under the matched `restaurant` (chain).
- **Date:** defaults to today, tappable calendar picker for logging past meals
- **Who ate here?** — Cooper / Tia / Both
  - If Both: also asks **"Who paid?"** (Cooper or Tia)
- **Per person** (one block for solo meals, two side-by-side blocks — "What did Cooper eat?" / "What did Tia eat?" — for Both meals):
  - **Entrees:** add one or more. For each: select from previously-ordered entrees at this restaurant (chain-wide list, works across any location of that chain), or add new via manual entry or receipt photo
  - **Sides:** add one or more, same selection pattern (chain-wide previous sides, manual entry, or receipt photo)
  - Receipt photo (camera or camera roll) → AI extracts line items + prices into an editable list → user confirms/corrects → assigns each extracted item to entree/side and to the correct person if it's a Both meal → receipt photo discarded after save
  - New item names get a light AI dedup check against existing items at that restaurant; close matches (e.g. "fries" vs "French Fries") prompt a one-tap confirm/reject merge
- **Meal photo:** optional, camera or camera roll, auto-compressed before permanent storage
- Save → writes meal, paid_by (if applicable), per-person items with category + price, and photo

### 2. Edit / Delete a Meal (auth required)
- Either account can edit or delete any logged meal, regardless of who originally logged it
- Deleting a meal immediately removes it (and its items/prices) from all stats everywhere, since stats are calculated live, not cached
- Editing "who ate here" after the fact is out of scope — mistakes are handled by delete-and-relog

### 3. Map View (default/home, public, no login)
- Mapbox, dark mode, Apple Maps-inspired styling
- One pin per unique **location** (not per visit)
- Wide zoom: plain pin
- Past a zoom threshold: label appears next to pin — restaurant name + this location's visit count (e.g. "Chick-fil-A (5 visits)") — location-specific, consistent with the popup below
- Tap pin → stats panel for that specific location (location-specific, not chain-wide — distinct from the chain-level "most visited restaurant" stats on the Stats view):
  - Total visit count — phrased as "You have visited this location X times"
  - Breakdown by who_ate: Cooper alone / Tia alone / Both together
  - Most ordered entree at this location
  - Total money spent at this location
  - Meal photo gallery
  - Visit history (dates + items)
- Floating **"Add Meal"** button on the map corner (visible only when logged in) — shortcut directly into the Log a Meal flow
- Empty state ("No meals logged yet") if nothing has been logged

### 4. Stats View (public, no login)
Three sub-views: **Cooper**, **Tia**, **Both**

**Cooper's tab / Tia's tab:**
- Most visited restaurants — **chain-level** (all locations of that restaurant combined, e.g. all Chick-fil-A locations count as one "Chick-fil-A" total; solo + together combined)
- Most ordered meal — tracked as entree + restaurant together (e.g. "Spicy Chicken Sandwich — Chick-fil-A"), so same-named items at different chains don't merge; restaurant name shown smaller/lighter under each item. Sides are excluded from this ranking (tracked for spend only).
- Per-restaurant breakdown: visit count with solo/together split (e.g. "Chick-fil-A — 7 visits (5 with Tia, 2 alone)")
- Total spent eating together (sum of Both-meal totals where this person paid)
- Total spent eating alone (sum of this person's solo meals)

**Both tab:**
- Most visited restaurants together — **chain-level** (all locations combined)
- Total spent on meals eaten together (all Both meals, regardless of payer)
- Total spent overall (Cooper solo + Tia solo + all Both meals — the largest number, sanity-check: Cooper's "spent together" + Tia's "spent together" should equal this tab's "spent together" total)
- No "top meals" section (not meaningful at the shared level)

- **Restaurant drill-down:** select a restaurant (chain-level) → aggregated stats across all its locations, same stat shape as the map pin popup
- **Export data:** button to export all logged data to CSV
- Empty state if nothing has been logged

### 5. Auth
- Login page, two fixed accounts (Cooper, Tia)
- Persistent sessions — no repeated login prompts on the same device
- Map and Stats fully public via link, no login required
- "Add Meal" tab/button and edit/delete actions require login; hidden entirely (not just gated) for logged-out viewers

## Non-Functional Requirements
- **Mobile-first design** — primary usage is on phones
- **PWA / installable** — "Add to Home Screen" support
- **Image compression** — meal photos auto-compressed/resized on upload (keeps storage well within Supabase free tier for years of typical use)
- **Receipt photos never permanently stored** — transient, used only for AI extraction

## Deployment Checklist
- [ ] Create Supabase project (DB + storage)
- [ ] Get Google Places API key (restrict to app domain)
- [ ] Get Mapbox API key
- [ ] Set up Claude API access for receipt OCR + item dedup
- [ ] Create Vercel project, connect GitHub repo, set env vars
- [ ] Push to deploy

## Suggested Build Order (for Claude Code)
1. Project scaffold (Next.js + Tailwind + PWA manifest)
2. Database schema in Supabase
3. Auth (two fixed accounts, persistent sessions)
4. Log a Meal form — manual entry + camera roll photo upload first (reliable core), entree/side structure, per-person blocks for Both meals
5. Edit/delete meal functionality
6. Map view with pins, zoom labels, floating Add Meal button, location stats panel
7. Stats view (Cooper/Tia/Both tabs) with restaurant drill-down + CSV export
8. Chain-wide "select from previous orders" (item_master) picker
9. Receipt photo AI extraction (Claude vision)
10. Item-name dedup safety net (Claude text comparison)

## First Prompt to Give Claude Code

> Build a mobile-first, installable PWA web app called a meal tracker, using Next.js (App Router, TypeScript, Tailwind). Set up Supabase for the database and photo storage, use Mapbox (dark mode, Apple Maps-inspired styling) for the map, and Google Places Autocomplete (biased to Utah County) for restaurant search. I'm attaching a full spec — start with the project scaffold, database schema, and a persistent login flow for two fixed accounts (Cooper and Tia), then build the "Log a Meal" form with manual entry and camera-roll photo upload, including the entree/side structure and per-person blocks for shared meals. We'll layer in the Map view, Stats view, and AI features (receipt OCR, item dedup) after the core logging flow works.

(Paste this full spec file in as context along with that prompt.)
