"use client";

import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { MapPin, X } from "lucide-react";
import { getUserLocation } from "@/lib/geolocation";
import type { SelectedRestaurant } from "@/lib/meal-types";

const GOOGLE_PLACES_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY;

// Utah County, UT — fallback restriction if the browser can't get the
// user's current location (denied/unsupported), so results aren't unbiased
// globally.
const UTAH_COUNTY_BOUNDS = {
  south: 39.9,
  west: -112.05,
  north: 40.5,
  east: -111.4,
};

// A soft `locationBias` isn't enough for dense chains (Chipotle, Chick-fil-A,
// etc.) — Google still ranked locations 25+ miles away above ones a few
// blocks from the pinned/current spot, confirmed by testing "chipotle" near
// Orem and getting Sandy and Salt Lake City ahead of the actual Orem
// location. A hard `locationRestriction` (a bounding box that excludes
// anything outside it entirely) fixes this — confirmed the same query then
// correctly surfaces Provo/Pleasant Grove/Orem/Vineyard only.
const NEARBY_RESTRICTION_DEGREES = 0.08;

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

function PlacesAutocomplete({
  value,
  onChange,
  biasLocation,
}: {
  value: SelectedRestaurant | null;
  onChange: (restaurant: SelectedRestaurant | null) => void;
  biasLocation?: { lat: number; lng: number } | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  const [error, setError] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    let cancelled = false;
    let element: google.maps.places.PlaceAutocompleteElement | undefined;
    setOptions({ key: GOOGLE_PLACES_API_KEY! });

    importLibrary("places")
      .then(({ PlaceAutocompleteElement }) => {
        if (cancelled || !containerRef.current) return;

        element = new PlaceAutocompleteElement({
          includedPrimaryTypes: RESTAURANT_TYPES,
          locationRestriction: biasLocation
            ? boundsAround(biasLocation, NEARBY_RESTRICTION_DEGREES)
            : UTAH_COUNTY_BOUNDS,
        });
        element.className = "w-full";

        // A dropped pin is a deliberate, precise choice — prefer it over GPS
        // and skip the live re-restriction entirely when one is set.
        // Otherwise, restrict to the user's actual current location once we
        // have it — this resolves in parallel with the library import
        // above, so it usually lands before the user finishes typing
        // anything.
        if (!biasLocation) {
          getUserLocation().then((userLocation) => {
            if (cancelled || !element || !userLocation) return;
            element.locationRestriction = boundsAround(userLocation, NEARBY_RESTRICTION_DEGREES);
          });
        }

        element.addEventListener("gmp-select", async (event) => {
          const place = event.placePrediction.toPlace();
          await place.fetchFields({
            fields: ["displayName", "formattedAddress", "location", "id"],
          });
          if (!place.location) return;
          onChangeRef.current({
            name: place.displayName ?? "",
            address: place.formattedAddress ?? "",
            lat: place.location.lat(),
            lng: place.location.lng(),
            googlePlaceId: place.id,
          });
        });
        element.addEventListener("gmp-error", () => setError(true));

        containerRef.current.appendChild(element);
      })
      .catch(() => setError(true));

    return () => {
      cancelled = true;
      element?.remove();
    };
    // Rebuilt when the pin bias is added/cleared (e.g. the "Using the spot
    // you pinned" banner's X button) so the bias stays correct; otherwise
    // stable across re-renders like onChange (tracked via onChangeRef).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biasLocation?.lat, biasLocation?.lng]);

  if (value) return <SelectedRestaurantCard restaurant={value} onClear={() => onChange(null)} />;

  return (
    <div className="relative">
      <div ref={containerRef} />
      {error && (
        <p className="mt-2 text-sm text-danger">
          Couldn&apos;t load Google Places. Check NEXT_PUBLIC_GOOGLE_PLACES_API_KEY.
        </p>
      )}
    </div>
  );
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
