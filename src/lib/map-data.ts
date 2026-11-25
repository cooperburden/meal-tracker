import { getSupabase } from "@/lib/supabase/client";
import type { ItemCategory, Person, WhoAte } from "@/lib/supabase/types";

export interface VisitItem {
  name: string;
  category: ItemCategory;
  price: number | null;
  person: Person;
}

export interface Visit {
  mealId: string;
  date: string;
  whoAte: WhoAte;
  items: VisitItem[];
}

export interface LocationStats {
  locationId: string;
  restaurantId: string;
  restaurantName: string;
  address: string;
  lat: number;
  lng: number;
  googlePlaceId: string;
  visitCount: number;
  cooperAloneCount: number;
  tiaAloneCount: number;
  bothCount: number;
  mostOrderedEntree: string | null;
  totalSpent: number;
  photos: string[];
  visits: Visit[];
}

export async function getLocationStats(): Promise<LocationStats[]> {
  const supabase = getSupabase();

  const [locationsRes, mealsRes, itemsRes, photosRes] = await Promise.all([
    supabase
      .from("locations")
      .select("id, restaurant_id, address, lat, lng, google_place_id, restaurants(name)"),
    supabase.from("meals").select("id, location_id, date, who_ate"),
    supabase.from("meal_items").select("meal_id, person, category, item_name, price"),
    supabase.from("meal_photos").select("meal_id, photo_url"),
  ]);

  const locations = locationsRes.data ?? [];
  const meals = mealsRes.data ?? [];
  const items = itemsRes.data ?? [];
  const photos = photosRes.data ?? [];

  const itemsByMeal = new Map<string, VisitItem[]>();
  for (const item of items) {
    const list = itemsByMeal.get(item.meal_id) ?? [];
    list.push({
      name: item.item_name,
      category: item.category,
      price: item.price,
      person: item.person,
    });
    itemsByMeal.set(item.meal_id, list);
  }

  const photosByMeal = new Map<string, string[]>();
  for (const photo of photos) {
    const list = photosByMeal.get(photo.meal_id) ?? [];
    list.push(photo.photo_url);
    photosByMeal.set(photo.meal_id, list);
  }

  const mealsByLocation = new Map<string, typeof meals>();
  for (const meal of meals) {
    const list = mealsByLocation.get(meal.location_id) ?? [];
    list.push(meal);
    mealsByLocation.set(meal.location_id, list);
  }

  return locations
    .map((location): LocationStats | null => {
      const restaurantName = location.restaurants?.name;
      if (!restaurantName) return null;

      const locationMeals = mealsByLocation.get(location.id) ?? [];
      if (locationMeals.length === 0) return null;

      const visits: Visit[] = locationMeals
        .map((meal) => ({
          mealId: meal.id,
          date: meal.date,
          whoAte: meal.who_ate,
          items: itemsByMeal.get(meal.id) ?? [],
        }))
        .sort((a, b) => b.date.localeCompare(a.date));

      const cooperAloneCount = visits.filter((v) => v.whoAte === "Cooper").length;
      const tiaAloneCount = visits.filter((v) => v.whoAte === "Tia").length;
      const bothCount = visits.filter((v) => v.whoAte === "Both").length;

      const entreeCounts = new Map<string, number>();
      let totalSpent = 0;
      for (const visit of visits) {
        for (const item of visit.items) {
          if (item.category === "entree") {
            entreeCounts.set(item.name, (entreeCounts.get(item.name) ?? 0) + 1);
          }
          if (item.price) totalSpent += item.price;
        }
      }
      let mostOrderedEntree: string | null = null;
      let mostOrderedCount = 0;
      for (const [name, count] of entreeCounts) {
        if (count > mostOrderedCount) {
          mostOrderedEntree = name;
          mostOrderedCount = count;
        }
      }

      const allPhotos = visits.flatMap((v) => photosByMeal.get(v.mealId) ?? []);

      return {
        locationId: location.id,
        restaurantId: location.restaurant_id,
        restaurantName,
        address: location.address,
        lat: location.lat,
        lng: location.lng,
        googlePlaceId: location.google_place_id,
        visitCount: visits.length,
        cooperAloneCount,
        tiaAloneCount,
        bothCount,
        mostOrderedEntree,
        totalSpent,
        photos: allPhotos,
        visits,
      };
    })
    .filter((location): location is LocationStats => location !== null);
}
