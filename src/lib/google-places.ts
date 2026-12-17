import "server-only";
import type { SelectedRestaurant } from "@/lib/meal-types";

// Server-side Google Places (New) lookups for the MCP endpoint. The Add Meal
// form searches from the browser; this does the same lookups from the server
// so a meal logged through Claude gets the same name, address, coordinates
// and place id as one picked in the form.
//
// GOOGLE_PLACES_SERVER_KEY is preferred: a browser key restricted to the
// site's HTTP referrers is refused by Google when called from a server.
// Falls back to the public key, as restaurant-photo.ts already does.
function apiKey(): string {
  const key = process.env.GOOGLE_PLACES_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("No Google Places API key is set (GOOGLE_PLACES_SERVER_KEY)");
  return key;
}

const FIELDS = ["id", "displayName", "formattedAddress", "location"];

// Same fallback center the Add Meal form uses when it can't get a location.
const UTAH_COUNTY_CENTER = { latitude: 40.2, longitude: -111.72 };
const BIAS_RADIUS_METERS = 50_000;

interface GooglePlace {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
}

function toRestaurant(place: GooglePlace): SelectedRestaurant | null {
  if (!place.location || !place.displayName?.text) return null;
  return {
    name: place.displayName.text,
    address: place.formattedAddress ?? "",
    lat: place.location.latitude,
    lng: place.location.longitude,
    googlePlaceId: place.id,
  };
}

async function googleError(res: Response): Promise<Error> {
  const body = await res.text().catch(() => "");
  return new Error(`Google Places request failed (${res.status}): ${body.slice(0, 300)}`);
}

/**
 * Text search for restaurants, softly biased toward Utah County. Put a city
 * in the query ("Cubby's Lehi") to search somewhere specific.
 */
export async function searchPlaces(query: string, maxResults = 5): Promise<SelectedRestaurant[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey(),
      "X-Goog-FieldMask": FIELDS.map((f) => `places.${f}`).join(","),
    },
    body: JSON.stringify({
      textQuery: query,
      maxResultCount: maxResults,
      locationBias: { circle: { center: UTAH_COUNTY_CENTER, radius: BIAS_RADIUS_METERS } },
    }),
  });
  if (!res.ok) throw await googleError(res);
  const data = (await res.json()) as { places?: GooglePlace[] };
  return (data.places ?? []).map(toRestaurant).filter((p): p is SelectedRestaurant => p !== null);
}

/** Looks up one place by id. Returns null if Google doesn't know it. */
export async function getPlace(placeId: string): Promise<SelectedRestaurant | null> {
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: { "X-Goog-Api-Key": apiKey(), "X-Goog-FieldMask": FIELDS.join(",") },
  });
  // 400 = malformed id, 404 = unknown id.
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw await googleError(res);
  return toRestaurant((await res.json()) as GooglePlace);
}

/**
 * Turns a street address into coordinates, for a restaurant Google Places
 * doesn't list (found some other way, e.g. a web search). Returns null if
 * Google can't place the address.
 */
export async function geocodeAddress(
  address: string
): Promise<{ lat: number; lng: number; formattedAddress: string } | null> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey(),
      "X-Goog-FieldMask": "places.formattedAddress,places.location",
    },
    body: JSON.stringify({ textQuery: address, maxResultCount: 1 }),
  });
  if (!res.ok) throw await googleError(res);
  const data = (await res.json()) as { places?: GooglePlace[] };
  const place = data.places?.[0];
  if (!place?.location) return null;
  return {
    lat: place.location.latitude,
    lng: place.location.longitude,
    formattedAddress: place.formattedAddress ?? address,
  };
}
