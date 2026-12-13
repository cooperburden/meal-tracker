"use client";

import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { getUserLocation } from "@/lib/geolocation";
import type { SelectedRestaurant } from "@/lib/meal-types";

const GOOGLE_PLACES_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY;

// Default search: a hard `locationRestriction` box around the user (or the
// dropped pin). A soft `locationBias` alone isn't enough for dense chains
// (Chipotle, Chick-fil-A, etc.) — Google ranked locations 25+ miles away
// above ones a few blocks away. The box (~6 miles each way) keeps "chick fil
// a" showing the closest ones.
const NEARBY_RESTRICTION_DEGREES = 0.08;

// "Everywhere" search: no box, just a soft bias toward the user so the text
// (e.g. "chick fil a salt lake", "oakwood kitchen draper") decides where.
// Used when the query names a city, when the nearby search finds nothing, or
// when the user taps "Search farther away".
const WIDE_BIAS_RADIUS_METERS = 50_000;
const FAR_AWAY_MILES = 150;

// Typing one of these switches straight to the "everywhere" search, since the
// user is clearly naming somewhere other than right here.
const PLACE_NAMES = [
  "salt lake", "slc", "draper", "sandy", "lehi", "provo", "orem", "vineyard", "american fork",
  "pleasant grove", "lindon", "saratoga springs", "eagle mountain", "spanish fork", "springville",
  "payson", "mapleton", "highland", "alpine", "cedar hills", "bluffdale", "riverton", "herriman",
  "south jordan", "west jordan", "midvale", "murray", "millcreek", "holladay", "cottonwood heights",
  "taylorsville", "west valley", "south salt lake", "sugar house", "bountiful", "farmington",
  "layton", "kaysville", "centerville", "ogden", "logan", "park city", "heber", "midway",
  "st george", "st. george", "cedar city", "moab", "tooele", "magna", "kearns", "west haven",
  "clearfield", "roy", "santaquin", "salem", "nephi",
];

function mentionsPlaceName(query: string) {
  const q = ` ${query.toLowerCase().replace(/[^a-z. ]+/g, " ").replace(/\s+/g, " ")} `;
  return PLACE_NAMES.some((name) => q.includes(` ${name} `));
}

// Utah County center — fallback search center if the browser can't get the
// user's current location (denied/unsupported).
const UTAH_COUNTY_CENTER = { lat: 40.2, lng: -111.72 };

function boundsAround(center: { lat: number; lng: number }, deg: number) {
  return {
    south: center.lat - deg,
    west: center.lng - deg,
    north: center.lat + deg,
    east: center.lng + deg,
  };
}

// Google's `includedPrimaryTypes` caps out at 5 values and matches only a
// place's single designated primary type (not its full type list), so no
// combination can perfectly cover every food-related type Google defines
// (40+, e.g. "pizza_restaurant", "ice_cream_shop") — these 5 were chosen by
// testing real queries (chains, cuisines) and give full coverage for the
// vast majority of restaurants while filtering out non-food results (a
// country, a neighborhood, a parking garage) that were showing up for short
// queries like "chi" before this was added.
const RESTAURANT_TYPES = ["restaurant", "fast_food_restaurant", "cafe", "bakery", "meal_takeaway"];

// Each search request counts against the Google project's daily
// autocomplete quota, so wait for a pause in typing and a few letters.
const DEBOUNCE_MS = 350;
const MIN_QUERY_LENGTH = 3;

let googleOptionsSet = false;
function loadPlacesLibrary() {
  if (!googleOptionsSet) {
    setOptions({ key: GOOGLE_PLACES_API_KEY! });
    googleOptionsSet = true;
  }
  return importLibrary("places");
}

export function RestaurantSearch({
  value,
  onChange,
  biasLocation,
}: {
  value: SelectedRestaurant | null;
  onChange: (restaurant: SelectedRestaurant | null) => void;
  biasLocation?: { lat: number; lng: number } | null;
}) {
  if (!GOOGLE_PLACES_API_KEY) {
    return <ManualRestaurantEntry value={value} onChange={onChange} />;
  }
  return <PlacesAutocomplete value={value} onChange={onChange} biasLocation={biasLocation} />;
}

type Suggestion = {
  prediction: google.maps.places.PlacePrediction;
  mainText: string;
  secondaryText: string;
  miles: number | null;
};

type SearchError = "quota" | "other" | null;

function PlacesAutocomplete({
  value,
  onChange,
  biasLocation,
}: {
  value: SelectedRestaurant | null;
  onChange: (restaurant: SelectedRestaurant | null) => void;
  biasLocation?: { lat: number; lng: number } | null;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SearchError>(null);
  // Set when the user taps "Search farther away"; cleared when the query is
  // emptied so the next search starts nearby again.
  const [forceWide, setForceWide] = useState(false);
  // Whether the results on screen came from the "everywhere" search.
  const [showingWide, setShowingWide] = useState(false);
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const requestIdRef = useRef(0);

  // A dropped pin is a deliberate, precise choice — prefer it over GPS.
  useEffect(() => {
    if (biasLocation) return;
    let cancelled = false;
    getUserLocation().then((loc) => {
      if (!cancelled && loc) setGpsLocation(loc);
    });
    return () => {
      cancelled = true;
    };
  }, [biasLocation]);

  const center = biasLocation ?? gpsLocation ?? UTAH_COUNTY_CENTER;
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < MIN_QUERY_LENGTH) return;
    const requestId = ++requestIdRef.current;

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { AutocompleteSuggestion, AutocompleteSessionToken } = await loadPlacesLibrary();
        sessionTokenRef.current ??= new AutocompleteSessionToken();

        const search = async (wide: boolean) => {
          const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current!,
            origin: center,
            includedPrimaryTypes: RESTAURANT_TYPES,
            includedRegionCodes: ["us"],
            ...(wide
              ? { locationBias: { center, radius: WIDE_BIAS_RADIUS_METERS } }
              : { locationRestriction: boundsAround(center, NEARBY_RESTRICTION_DEGREES) }),
          });
          const mapped = suggestions.flatMap((s): Suggestion[] => {
            const p = s.placePrediction;
            if (!p) return [];
            return [
              {
                prediction: p,
                mainText: p.mainText?.text ?? p.text.text,
                secondaryText: p.secondaryText?.text ?? "",
                miles: p.distanceMeters != null ? p.distanceMeters / 1609.34 : null,
              },
            ];
          });
          // The wide search can pad results with same-named places in other
          // states; drop those whenever there's a reasonably close match.
          const isFar = (s: Suggestion) => s.miles != null && s.miles > FAR_AWAY_MILES;
          return mapped.some((s) => !isFar(s)) ? mapped.filter((s) => !isFar(s)) : mapped;
        };

        let wide = forceWide || mentionsPlaceName(trimmed);
        let results = await search(wide);
        // Nothing nearby matches — look farther out automatically.
        if (!wide && results.length === 0) {
          if (requestId !== requestIdRef.current) return;
          wide = true;
          results = await search(true);
        }
        if (requestId !== requestIdRef.current) return;
        setSuggestions(results);
        setShowingWide(wide);
        setError(null);
      } catch (e) {
        if (requestId !== requestIdRef.current) return;
        setSuggestions([]);
        setError(/quota/i.test(String(e)) ? "quota" : "other");
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
    // `center` is compared by value via its coordinates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, forceWide, center.lat, center.lng]);

  async function select(s: Suggestion) {
    const place = s.prediction.toPlace();
    await place.fetchFields({
      fields: ["displayName", "formattedAddress", "location", "id"],
    });
    // The session ends once a place's details are fetched; the next search
    // needs a fresh token.
    sessionTokenRef.current = null;
    if (!place.location) return;
    setQuery("");
    setSuggestions([]);
    setForceWide(false);
    onChange({
      name: place.displayName ?? s.mainText,
      address: place.formattedAddress ?? "",
      lat: place.location.lat(),
      lng: place.location.lng(),
      googlePlaceId: place.id,
    });
  }

  if (value) return <SelectedRestaurantCard restaurant={value} onClear={() => onChange(null)} />;

  const active = trimmed.length >= MIN_QUERY_LENGTH;
  const visibleSuggestions = active ? suggestions : [];

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="text"
          inputMode="search"
          autoComplete="off"
          placeholder="Search restaurants (add a city to look farther away)"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setForceWide(false);
          }}
          className="w-full rounded-lg border border-border bg-background py-2.5 pl-10 pr-10 text-base outline-none focus:border-accent"
        />
        {loading && active && (
          <Loader2 size={18} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted" />
        )}
      </div>

      {active && error && (
        <p className="text-sm text-danger">
          {error === "quota"
            ? "Google's daily search limit has been reached. Raise the Places API quota in Google Cloud, or try again tomorrow."
            : "Couldn't reach Google Places. Check your connection and try again."}
        </p>
      )}

      {active && !error && (visibleSuggestions.length > 0 || !loading) && (
        <ul className="overflow-hidden rounded-xl border border-border bg-surface">
          {visibleSuggestions.map((s) => (
            <li key={s.prediction.placeId} className="border-b border-border last:border-b-0">
              <button
                type="button"
                onClick={() => select(s)}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-background"
              >
                <MapPin size={16} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{s.mainText}</span>
                  {s.secondaryText && <span className="block truncate text-xs text-muted">{s.secondaryText}</span>}
                </span>
                {s.miles != null && (
                  <span className="shrink-0 text-xs text-muted">{formatMiles(s.miles)}</span>
                )}
              </button>
            </li>
          ))}
          {visibleSuggestions.length === 0 && !loading && (
            <li className="px-3 py-2.5 text-sm text-muted">No restaurants found. Try adding the city name.</li>
          )}
          {!showingWide && !loading && (
            <li>
              <button
                type="button"
                onClick={() => setForceWide(true)}
                className="w-full px-3 py-2.5 text-left text-sm font-medium text-accent"
              >
                Not here? Search farther away
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function formatMiles(miles: number) {
  return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`;
}

function ManualRestaurantEntry({
  value,
  onChange,
}: {
  value: SelectedRestaurant | null;
  onChange: (restaurant: SelectedRestaurant | null) => void;
}) {
  const [name, setName] = useState(value?.name ?? "");
  const [address, setAddress] = useState(value?.address ?? "");

  if (value) return <SelectedRestaurantCard restaurant={value} onClear={() => onChange(null)} />;

  function confirm() {
    if (!name.trim()) return;
    // No Places API configured — synthesize a stable id from name+address so
    // the same manually-entered spot reuses one `location` row. lat/lng
    // default to 0,0 until this is re-picked via real Places search later.
    const slug = `${name}|${address}`.toLowerCase().trim().replace(/\s+/g, "-");
    onChange({ name: name.trim(), address: address.trim(), lat: 0, lng: 0, googlePlaceId: `manual:${slug}` });
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <MapPin size={14} />
        Google Places isn&apos;t configured — enter the restaurant manually.
      </p>
      <input
        type="text"
        placeholder="Restaurant name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base outline-none focus:border-accent"
      />
      <input
        type="text"
        placeholder="Address (optional)"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base outline-none focus:border-accent"
      />
      <button
        type="button"
        onClick={confirm}
        disabled={!name.trim()}
        className="w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
      >
        Use this restaurant
      </button>
    </div>
  );
}

function SelectedRestaurantCard({
  restaurant,
  onClear,
}: {
  restaurant: SelectedRestaurant;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3">
      <div className="flex items-center gap-2.5 overflow-hidden">
        <MapPin size={18} className="shrink-0 text-accent" />
        <div className="overflow-hidden">
          <p className="truncate text-sm font-semibold">{restaurant.name}</p>
          {restaurant.address && (
            <p className="truncate text-xs text-muted">{restaurant.address}</p>
          )}
        </div>
      </div>
      <button type="button" onClick={onClear} aria-label="Change restaurant" className="shrink-0 text-muted">
        <X size={18} />
      </button>
    </div>
  );
}
