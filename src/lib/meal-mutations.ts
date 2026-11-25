import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { SelectedRestaurant } from "@/lib/meal-types";
import type { ItemCategory } from "@/lib/supabase/types";

export async function getOrCreateRestaurant(name: string): Promise<string> {
  const db = getSupabaseAdmin();

  const { data: existing } = await db.from("restaurants").select("id").eq("name", name).maybeSingle();
  if (existing) return existing.id;

  const { data: created, error } = await db.from("restaurants").insert({ name }).select("id").single();
  if (error || !created) throw error ?? new Error("Failed to create restaurant");
  return created.id;
}

export async function getOrCreateLocation(
  restaurantId: string,
  restaurant: SelectedRestaurant
): Promise<string> {
  const db = getSupabaseAdmin();

  const { data: existing } = await db
    .from("locations")
    .select("id")
    .eq("google_place_id", restaurant.googlePlaceId)
    .maybeSingle();
  if (existing) return existing.id;

  const { data: created, error } = await db
    .from("locations")
    .insert({
      restaurant_id: restaurantId,
      address: restaurant.address,
      lat: restaurant.lat,
      lng: restaurant.lng,
      google_place_id: restaurant.googlePlaceId,
    })
    .select("id")
    .single();
  if (error || !created) throw error ?? new Error("Failed to create location");
  return created.id;
}

/**
 * Records (or refreshes) a restaurant's canonical item entry so it shows up
 * as a "previous order" suggestion next time, and returns its id to link
 * from meal_items.item_master_id. A null price never clobbers an already-
 * known price — it just keeps whatever was last recorded.
 */
export async function upsertItemMaster(
  restaurantId: string,
  category: ItemCategory,
  name: string,
  price: number | null
): Promise<string> {
  const db = getSupabaseAdmin();

  const { data: existing } = await db
    .from("item_master")
    .select("id, last_known_price")
    .eq("restaurant_id", restaurantId)
    .eq("category", category)
    .eq("canonical_name", name)
    .maybeSingle();

  const { data: upserted, error } = await db
    .from("item_master")
    .upsert(
      {
        restaurant_id: restaurantId,
        category,
        canonical_name: name,
        last_known_price: price ?? existing?.last_known_price ?? null,
      },
      { onConflict: "restaurant_id,category,canonical_name" }
    )
    .select("id")
    .single();
  if (error || !upserted) throw error ?? new Error("Failed to upsert item_master");
  return upserted.id;
}

/** Extracts the storage object path from a public Supabase Storage URL for the meal-photos bucket. */
export function storagePathFromPublicUrl(url: string): string | null {
  const marker = "/meal-photos/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length));
}
