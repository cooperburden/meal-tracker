import { getSupabase } from "@/lib/supabase/client";
import type { ItemCategory } from "@/lib/supabase/types";

export interface PreviousItem {
  category: ItemCategory;
  name: string;
  lastPrice: number | null;
}

/** Chain-wide previously-ordered items (by exact restaurant name match), for the "pick from previous orders" suggestions. */
export async function getPreviousItems(restaurantName: string): Promise<PreviousItem[]> {
  const supabase = getSupabase();

  const { data: restaurant } = await supabase
    .from("restaurants")
    .select("id")
    .eq("name", restaurantName)
    .maybeSingle();
  if (!restaurant) return [];

  const { data } = await supabase
    .from("item_master")
    .select("category, canonical_name, last_known_price")
    .eq("restaurant_id", restaurant.id)
    .order("canonical_name");

  return (data ?? []).map((row) => ({
    category: row.category,
    name: row.canonical_name,
    lastPrice: row.last_known_price,
  }));
}
