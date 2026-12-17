import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { SelectedRestaurant } from "@/lib/meal-types";
import { ensureRestaurantPhoto } from "@/lib/restaurant-photo";
import type { ItemCategory, Person, WhoAte } from "@/lib/supabase/types";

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

export interface NewMealItem {
  person: Person;
  category: ItemCategory;
  name: string;
  price: number | null;
}

export interface NewMeal {
  loggedBy: Person;
  restaurant: SelectedRestaurant;
  date: string;
  whoAte: WhoAte;
  paidBy: Person | null;
  notes: string | null;
  items: NewMealItem[];
}

/**
 * Writes one restaurant meal: restaurant + location (the map pin) are reused
 * or created, then the meal row and its items. Shared by the Add Meal form
 * and the MCP `log_meal` tool so both write exactly the same rows. Callers
 * validate input first; this throws on any database error.
 */
export async function createMeal(input: NewMeal): Promise<{ mealId: string; restaurantId: string }> {
  const db = getSupabaseAdmin();

  const { data: loggedInUser, error: userError } = await db
    .from("users")
    .select("id")
    .eq("name", input.loggedBy)
    .single();
  if (userError || !loggedInUser) throw userError ?? new Error("User not found");

  const restaurantId = await getOrCreateRestaurant(input.restaurant.name);
  const locationId = await getOrCreateLocation(restaurantId, input.restaurant);

  // Best-effort thumbnail fetch — not awaited, shouldn't slow down saving.
  ensureRestaurantPhoto(restaurantId, input.restaurant.googlePlaceId).catch(() => {});

  const { data: meal, error: mealError } = await db
    .from("meals")
    .insert({
      logged_by_user_id: loggedInUser.id,
      location_id: locationId,
      date: input.date,
      who_ate: input.whoAte,
      paid_by: input.whoAte === "Both" ? input.paidBy : null,
      notes: input.notes,
    })
    .select("id")
    .single();
  if (mealError || !meal) throw mealError ?? new Error("Failed to create meal");

  const itemRows = await Promise.all(
    input.items.map(async (item) => ({
      meal_id: meal.id,
      person: item.person,
      category: item.category,
      item_name: item.name,
      price: item.price,
      item_master_id: await upsertItemMaster(restaurantId, item.category, item.name, item.price),
    }))
  );
  if (itemRows.length > 0) {
    const { error: itemsError } = await db.from("meal_items").insert(itemRows);
    if (itemsError) throw itemsError;
  }

  return { mealId: meal.id, restaurantId };
}
