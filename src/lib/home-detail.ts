import { getSupabase } from "@/lib/supabase/client";
import type { WhoAte } from "@/lib/supabase/types";

export interface HomeMealDetail {
  id: string;
  homeLocationId: string;
  homeLocationName: string;
  date: string;
  whoAte: WhoAte;
  notes: string;
  photos: string[];
}

export async function getHomeMealDetail(homeMealId: string): Promise<HomeMealDetail | null> {
  const supabase = getSupabase();

  const { data: meal } = await supabase
    .from("home_meals")
    .select("id, home_location_id, date, who_ate, notes, home_locations(name)")
    .eq("id", homeMealId)
    .maybeSingle();
  if (!meal || !meal.home_locations) return null;

  const { data: photos } = await supabase
    .from("home_meal_photos")
    .select("photo_url")
    .eq("home_meal_id", homeMealId);

  return {
    id: meal.id,
    homeLocationId: meal.home_location_id,
    homeLocationName: meal.home_locations.name,
    date: meal.date,
    whoAte: meal.who_ate,
    notes: meal.notes ?? "",
    photos: (photos ?? []).map((p) => p.photo_url),
  };
}
