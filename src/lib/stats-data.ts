import { getSupabase } from "@/lib/supabase/client";
import type { Person } from "@/lib/supabase/types";
import type { Visit, VisitItem } from "@/lib/map-data";

export interface RestaurantVisitCount {
  restaurantId: string;
  restaurantName: string;
  visitCount: number;
  photoUrl: string | null;
}

export interface RestaurantBreakdownRow {
  restaurantId: string;
  restaurantName: string;
  totalVisits: number;
  soloVisits: number;
  togetherVisits: number;
}

export interface TopMeal {
  itemName: string;
  restaurantName: string;
  count: number;
  photoUrl: string | null;
}

export interface MealPriceSummary {
  mealId: string;
  restaurantId: string;
  restaurantName: string;
  date: string;
  total: number;
}

export interface PersonStats {
  mostVisitedRestaurants: RestaurantVisitCount[];
  mostOrderedMeals: TopMeal[];
  restaurantBreakdown: RestaurantBreakdownRow[];
  totalSpentTogether: number;
  totalSpentAlone: number;
  mostExpensiveMeal: MealPriceSummary | null;
  cheapestMeal: MealPriceSummary | null;
  averageMealPrice: number;
}

export interface BothStats {
  mostVisitedRestaurantsTogether: RestaurantVisitCount[];
  totalSpentTogether: number;
  totalSpentOverall: number;
  mostExpensiveMeal: MealPriceSummary | null;
  cheapestMeal: MealPriceSummary | null;
  averageMealPrice: number;
}

export interface RestaurantStats {
  restaurantId: string;
  restaurantName: string;
  visitCount: number;
  cooperAloneCount: number;
  tiaAloneCount: number;
  bothCount: number;
  mostOrderedEntree: string | null;
  totalSpent: number;
  photos: string[];
  visits: Visit[];
  photoUrl: string | null;
}

export interface CsvRow {
  date: string;
  restaurant: string;
  address: string;
  whoAte: string;
  paidBy: string;
  person: string;
  category: string;
  itemName: string;
  price: number | null;
  notes: string;
}

export interface StatsData {
  hasAnyMeals: boolean;
  cooper: PersonStats;
  tia: PersonStats;
  both: BothStats;
  restaurants: RestaurantStats[];
  csvRows: CsvRow[];
}

const TOP_N = 5;
// "Most visited" lists paginate client-side (10 at a time via "Load more"),
// capped here at a sane ceiling so the query/payload can't grow unbounded.
const MAX_RANKED = 50;

export async function getStatsData(): Promise<StatsData> {
  const supabase = getSupabase();

  const [restaurantsRes, locationsRes, mealsRes, itemsRes, photosRes] = await Promise.all([
    supabase.from("restaurants").select("id, name, photo_url"),
    supabase.from("locations").select("id, restaurant_id, address"),
    supabase.from("meals").select("id, location_id, date, who_ate, paid_by, notes"),
    supabase.from("meal_items").select("meal_id, person, category, item_name, price"),
    supabase.from("meal_photos").select("meal_id, photo_url"),
  ]);

  const restaurants = restaurantsRes.data ?? [];
  const locations = locationsRes.data ?? [];
  const meals = mealsRes.data ?? [];
  const items = itemsRes.data ?? [];
  const photos = photosRes.data ?? [];

  const restaurantNameById = new Map(restaurants.map((r) => [r.id, r.name]));
  const restaurantPhotoById = new Map(restaurants.map((r) => [r.id, r.photo_url]));
  const locationById = new Map(locations.map((l) => [l.id, l]));

  const itemsByMeal = new Map<string, VisitItem[]>();
  for (const item of items) {
    const list = itemsByMeal.get(item.meal_id) ?? [];
    list.push({ name: item.item_name, category: item.category, price: item.price, person: item.person });
    itemsByMeal.set(item.meal_id, list);
  }

  const photosByMeal = new Map<string, string[]>();
  for (const photo of photos) {
    const list = photosByMeal.get(photo.meal_id) ?? [];
    list.push(photo.photo_url);
    photosByMeal.set(photo.meal_id, list);
  }

  // Attach resolved restaurant id/name/address to each meal up front.
  const enrichedMeals = meals
    .map((meal) => {
      const location = locationById.get(meal.location_id);
      const restaurantName = location ? restaurantNameById.get(location.restaurant_id) : undefined;
      if (!location || !restaurantName) return null;
      return {
        ...meal,
        restaurantId: location.restaurant_id,
        restaurantName,
        address: location.address,
        items: itemsByMeal.get(meal.id) ?? [],
      };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const mealsByRestaurant = new Map<string, typeof enrichedMeals>();
  for (const meal of enrichedMeals) {
    const list = mealsByRestaurant.get(meal.restaurantId) ?? [];
    list.push(meal);
    mealsByRestaurant.set(meal.restaurantId, list);
  }

  // Meals with no price data at all (nothing entered) are excluded here —
  // otherwise "cheapest meal" would trivially and misleadingly always be $0.
  // `person` restricts each meal's total to just that person's own items —
  // on a "Both" meal, Cooper's tab should only count what Cooper ordered,
  // not the combined total. Omit it (as the Both tab does) to sum everyone's
  // items, since that tab's whole point is the shared total.
  function mealPriceStats(
    mealsSubset: typeof enrichedMeals,
    person?: Person
  ): {
    mostExpensiveMeal: MealPriceSummary | null;
    cheapestMeal: MealPriceSummary | null;
    averageMealPrice: number;
  } {
    const priced = mealsSubset
      .map((m) => ({
        mealId: m.id,
        restaurantId: m.restaurantId,
        restaurantName: m.restaurantName,
        date: m.date,
        total: m.items
          .filter((item) => !person || item.person === person)
          .reduce((sum, item) => sum + (item.price ?? 0), 0),
      }))
      .filter((m) => m.total > 0);

    if (priced.length === 0) {
      return { mostExpensiveMeal: null, cheapestMeal: null, averageMealPrice: 0 };
    }

    return {
      mostExpensiveMeal: priced.reduce((a, b) => (b.total > a.total ? b : a)),
      cheapestMeal: priced.reduce((a, b) => (b.total < a.total ? b : a)),
      averageMealPrice: priced.reduce((sum, m) => sum + m.total, 0) / priced.length,
    };
  }

  // ── Restaurant-level stats (used for drill-down and as the source for
  // both people's + Both's rollups) ──────────────────────────────────────
  const restaurantStats: RestaurantStats[] = Array.from(mealsByRestaurant.entries()).map(
    ([restaurantId, restaurantMeals]) => {
      const visits: Visit[] = restaurantMeals
        .map((m) => ({ mealId: m.id, date: m.date, whoAte: m.who_ate, items: m.items }))
        .sort((a, b) => b.date.localeCompare(a.date));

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

      return {
        restaurantId,
        restaurantName: restaurantMeals[0].restaurantName,
        visitCount: visits.length,
        cooperAloneCount: visits.filter((v) => v.whoAte === "Cooper").length,
        tiaAloneCount: visits.filter((v) => v.whoAte === "Tia").length,
        bothCount: visits.filter((v) => v.whoAte === "Both").length,
        mostOrderedEntree,
        totalSpent,
        photos: visits.flatMap((v) => photosByMeal.get(v.mealId) ?? []),
        visits,
        photoUrl: restaurantPhotoById.get(restaurantId) ?? null,
      };
    }
  );

  function personStats(person: Person): PersonStats {
    const soloKey = person;

    const mostVisitedRestaurants = restaurantStats
      .map((r) => ({
        restaurantId: r.restaurantId,
        restaurantName: r.restaurantName,
        visitCount: (soloKey === "Cooper" ? r.cooperAloneCount : r.tiaAloneCount) + r.bothCount,
        photoUrl: r.photoUrl,
      }))
      .filter((r) => r.visitCount > 0)
      .sort((a, b) => b.visitCount - a.visitCount);

    const restaurantBreakdown: RestaurantBreakdownRow[] = mostVisitedRestaurants.map((r) => {
      const stats = restaurantStats.find((s) => s.restaurantId === r.restaurantId)!;
      const soloVisits = person === "Cooper" ? stats.cooperAloneCount : stats.tiaAloneCount;
      return {
        restaurantId: r.restaurantId,
        restaurantName: r.restaurantName,
        totalVisits: soloVisits + stats.bothCount,
        soloVisits,
        togetherVisits: stats.bothCount,
      };
    });

    const mealCounts = new Map<string, TopMeal>();
    for (const meal of enrichedMeals) {
      for (const item of meal.items) {
        if (item.category !== "entree" || item.person !== person) continue;
        const key = `${meal.restaurantId}::${item.name}`;
        const existing = mealCounts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          mealCounts.set(key, {
            itemName: item.name,
            restaurantName: meal.restaurantName,
            count: 1,
            photoUrl: restaurantPhotoById.get(meal.restaurantId) ?? null,
          });
        }
      }
    }
    const mostOrderedMeals = Array.from(mealCounts.values()).sort((a, b) => b.count - a.count);

    let totalSpentTogether = 0;
    let totalSpentAlone = 0;
    for (const meal of enrichedMeals) {
      const mealTotal = meal.items.reduce((sum, item) => sum + (item.price ?? 0), 0);
      if (meal.who_ate === "Both" && meal.paid_by === person) totalSpentTogether += mealTotal;
      if (meal.who_ate === person) totalSpentAlone += mealTotal;
    }

    const personMeals = enrichedMeals.filter((m) => m.who_ate === person || m.who_ate === "Both");

    return {
      mostVisitedRestaurants: mostVisitedRestaurants.slice(0, MAX_RANKED),
      mostOrderedMeals: mostOrderedMeals.slice(0, TOP_N),
      restaurantBreakdown,
      totalSpentTogether,
      totalSpentAlone,
      ...mealPriceStats(personMeals, person),
    };
  }

  const cooper = personStats("Cooper");
  const tia = personStats("Tia");

  const mostVisitedRestaurantsTogether = restaurantStats
    .filter((r) => r.bothCount > 0)
    .map((r) => ({
      restaurantId: r.restaurantId,
      restaurantName: r.restaurantName,
      visitCount: r.bothCount,
      photoUrl: r.photoUrl,
    }))
    .sort((a, b) => b.visitCount - a.visitCount)
    .slice(0, MAX_RANKED);

  const bothTotalSpentTogether = enrichedMeals
    .filter((m) => m.who_ate === "Both")
    .reduce((sum, m) => sum + m.items.reduce((s, i) => s + (i.price ?? 0), 0), 0);

  const both: BothStats = {
    mostVisitedRestaurantsTogether,
    totalSpentTogether: bothTotalSpentTogether,
    totalSpentOverall: cooper.totalSpentAlone + tia.totalSpentAlone + bothTotalSpentTogether,
    ...mealPriceStats(enrichedMeals.filter((m) => m.who_ate === "Both")),
  };

  function mealToCsvRows(meal: (typeof enrichedMeals)[number]): CsvRow[] {
    const base = {
      date: meal.date,
      restaurant: meal.restaurantName,
      address: meal.address,
      whoAte: meal.who_ate as string,
      paidBy: meal.paid_by ?? "",
      notes: meal.notes ?? "",
    };
    if (meal.items.length === 0) {
      return [{ ...base, person: "", category: "", itemName: "", price: null }];
    }
    return meal.items.map((item) => ({
      ...base,
      person: item.person as string,
      category: item.category as string,
      itemName: item.name,
      price: item.price,
    }));
  }

  const csvRows: CsvRow[] = enrichedMeals.flatMap(mealToCsvRows);

  return {
    hasAnyMeals: enrichedMeals.length > 0,
    cooper,
    tia,
    both,
    restaurants: restaurantStats,
    csvRows,
  };
}
