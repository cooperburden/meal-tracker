import { getSupabase } from "@/lib/supabase/client";
import type { Person, WhoAte } from "@/lib/supabase/types";
import type { PersonItems, SelectedRestaurant } from "@/lib/meal-types";

export interface MealDetail {
  id: string;
  locationId: string;
  restaurant: SelectedRestaurant;
  date: string;
  whoAte: WhoAte;
  paidBy: Person | null;
  notes: string;
  items: PersonItems;
  photoUrl: string | null;
}

export async function getMealDetail(mealId: string): Promise<MealDetail | null> {
  const supabase = getSupabase();

  const { data: meal } = await supabase
    .from("meals")
    .select("id, location_id, date, who_ate, paid_by, notes")
    .eq("id", mealId)
    .maybeSingle();
  if (!meal) return null;

  const { data: location } = await supabase
    .from("locations")
    .select("address, lat, lng, google_place_id, restaurants(name)")
    .eq("id", meal.location_id)
    .maybeSingle();
  if (!location || !location.restaurants) return null;

  const [{ data: items }, { data: photos }] = await Promise.all([
    supabase.from("meal_items").select("person, category, item_name, price").eq("meal_id", mealId),
    supabase.from("meal_photos").select("photo_url").eq("meal_id", mealId).limit(1),
  ]);

  const personItems: PersonItems = { Cooper: [], Tia: [] };
  for (const item of items ?? []) {
    personItems[item.person].push({
      key: crypto.randomUUID(),
      category: item.category,
      name: item.item_name,
      price: item.price !== null ? String(item.price) : "",
    });
  }

  return {
    id: meal.id,
    locationId: meal.location_id,
    restaurant: {
      name: location.restaurants.name,
      address: location.address,
      lat: location.lat,
      lng: location.lng,
      googlePlaceId: location.google_place_id,
    },
    date: meal.date,
    whoAte: meal.who_ate,
    paidBy: meal.paid_by,
    notes: meal.notes ?? "",
    items: personItems,
    photoUrl: photos?.[0]?.photo_url ?? null,
  };
}
