import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const GOOGLE_PLACES_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY;

/**
 * Fetches a photo for this Google Place and uploads it to our own Storage
 * (Google's photo URIs aren't meant for long-term hotlinking), then stores
 * the result on the restaurant row. Best-effort only — returns without
 * throwing on any failure (missing key, manual-entry place id with no real
 * Google photo, network error, no photos on the place, etc.); the UI falls
 * back to an initial-letter avatar when `photo_url` is null.
 */
async function fetchAndStoreRestaurantPhoto(
  restaurantId: string,
  googlePlaceId: string
): Promise<void> {
  if (!GOOGLE_PLACES_API_KEY || googlePlaceId.startsWith("manual:")) return;

  try {
    const detailsRes = await fetch(
      `https://places.googleapis.com/v1/places/${googlePlaceId}?fields=photos&key=${GOOGLE_PLACES_API_KEY}`
    );
    if (!detailsRes.ok) return;
    const details = await detailsRes.json();
    const photoName = details.photos?.[0]?.name;
    if (!photoName) return;

    const mediaRes = await fetch(
      `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=200&skipHttpRedirect=true&key=${GOOGLE_PLACES_API_KEY}`
    );
    if (!mediaRes.ok) return;
    const media = await mediaRes.json();
    if (!media.photoUri) return;

    const imageRes = await fetch(media.photoUri);
    if (!imageRes.ok) return;
    const contentType = imageRes.headers.get("content-type") ?? "image/jpeg";
    const bytes = await imageRes.arrayBuffer();

    const db = getSupabaseAdmin();
    const path = `restaurant-logos/${restaurantId}.jpg`;
    const { error: uploadError } = await db.storage
      .from("meal-photos")
      .upload(path, bytes, { contentType, upsert: true });
    if (uploadError) return;

    const { data: publicUrl } = db.storage.from("meal-photos").getPublicUrl(path);
    await db.from("restaurants").update({ photo_url: publicUrl.publicUrl }).eq("id", restaurantId);
  } catch (err) {
    console.error("fetchAndStoreRestaurantPhoto failed", err);
  }
}

/**
 * Kicks off `fetchAndStoreRestaurantPhoto` if (and only if) this restaurant
 * doesn't already have one, so repeat visits don't re-fetch every time.
 * Deliberately not awaited by callers — it's a nice-to-have thumbnail, not
 * something worth slowing down "Save meal" for.
 */
export async function ensureRestaurantPhoto(restaurantId: string, googlePlaceId: string): Promise<void> {
  const db = getSupabaseAdmin();
  const { data: restaurant } = await db
    .from("restaurants")
    .select("photo_url")
    .eq("id", restaurantId)
    .maybeSingle();
  if (restaurant?.photo_url) return;
  await fetchAndStoreRestaurantPhoto(restaurantId, googlePlaceId);
}
