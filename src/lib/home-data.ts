import { getSupabase } from "@/lib/supabase/client";
import type { WhoAte } from "@/lib/supabase/types";

export interface HomeMealEntry {
  id: string;
  date: string;
  whoAte: WhoAte;
  notes: string | null;
  photos: string[];
}

export interface HomeLocationStats {
  id: string;
  name: string;
  lat: number;
  lng: number;
  mealCount: number;
  meals: HomeMealEntry[];
}

export async function getHomeLocationStats(): Promise<HomeLocationStats[]> {
  const supabase = getSupabase();

  const [locationsRes, mealsRes, photosRes] = await Promise.all([
    supabase.from("home_locations").select("id, name, lat, lng"),
    supabase.from("home_meals").select("id, home_location_id, date, who_ate, notes"),
    supabase.from("home_meal_photos").select("home_meal_id, photo_url"),
  ]);

  const locations = locationsRes.data ?? [];
  const meals = mealsRes.data ?? [];
  const photos = photosRes.data ?? [];

  const photosByMeal = new Map<string, string[]>();
  for (const photo of photos) {
    const list = photosByMeal.get(photo.home_meal_id) ?? [];
    list.push(photo.photo_url);
    photosByMeal.set(photo.home_meal_id, list);
  }

  const mealsByLocation = new Map<string, typeof meals>();
  for (const meal of meals) {
    const list = mealsByLocation.get(meal.home_location_id) ?? [];
    list.push(meal);
    mealsByLocation.set(meal.home_location_id, list);
  }

  return locations.map((location) => {
    const locationMeals = (mealsByLocation.get(location.id) ?? [])
      .map((meal) => ({
        id: meal.id,
        date: meal.date,
        whoAte: meal.who_ate,
        notes: meal.notes,
        photos: photosByMeal.get(meal.id) ?? [],
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    return {
      id: location.id,
      name: location.name,
      lat: location.lat,
      lng: location.lng,
      mealCount: locationMeals.length,
      meals: locationMeals,
    };
  });
}
