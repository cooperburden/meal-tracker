"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getOrCreateRestaurant, getOrCreateLocation, upsertItemMaster } from "@/lib/meal-mutations";
import { ensureRestaurantPhoto } from "@/lib/restaurant-photo";
import type { Person, WhoAte } from "@/lib/supabase/types";
import type { PersonItems, SelectedRestaurant } from "@/lib/meal-types";

export interface SaveMealInput {
  restaurant: SelectedRestaurant;
  date: string;
  whoAte: WhoAte;
  paidBy: Person | null;
  notes: string;
  items: PersonItems;
  photo: File | null;
}

export async function saveMeal(
  input: SaveMealInput
): Promise<{ success: true } | { success: false; error: string }> {
  const loggedInAs = await requireSession();
  const db = getSupabaseAdmin();

  if (input.whoAte === "Both" && !input.paidBy) {
    return { success: false, error: "Choose who paid" };
  }
  if (!input.restaurant.name) {
    return { success: false, error: "Choose a restaurant" };
  }

  const people: Person[] = input.whoAte === "Both" ? ["Cooper", "Tia"] : [input.whoAte];
  const hasAnyItem = people.some((person) =>
    input.items[person]?.some((item) => item.name.trim())
  );
  if (!hasAnyItem) {
    return { success: false, error: "Add at least one item" };
  }

  try {
    const { data: loggedInUser, error: userError } = await db
      .from("users")
      .select("id")
      .eq("name", loggedInAs)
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
        notes: input.notes.trim() || null,
      })
      .select("id")
      .single();
    if (mealError || !meal) throw mealError ?? new Error("Failed to create meal");

    const itemRows = await Promise.all(
      people.flatMap((person) =>
        (input.items[person] ?? [])
          .filter((item) => item.name.trim())
          .map(async (item) => {
            const name = item.name.trim();
            const price = item.price.trim() ? Number(item.price) : null;
            const itemMasterId = await upsertItemMaster(restaurantId, item.category, name, price);
            return {
              meal_id: meal.id,
              person,
              category: item.category,
              item_name: name,
              price,
              item_master_id: itemMasterId,
            };
          })
      )
    );
    const { error: itemsError } = await db.from("meal_items").insert(itemRows);
    if (itemsError) throw itemsError;

    if (input.photo) {
      const path = `${meal.id}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await db.storage
        .from("meal-photos")
        .upload(path, input.photo, { contentType: input.photo.type || "image/jpeg" });
      if (uploadError) throw uploadError;

      const { data: publicUrl } = db.storage.from("meal-photos").getPublicUrl(path);
      const { error: photoRowError } = await db
        .from("meal_photos")
        .insert({ meal_id: meal.id, photo_url: publicUrl.publicUrl });
      if (photoRowError) throw photoRowError;
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    console.error("saveMeal failed", err);
    return { success: false, error: "Something went wrong saving this meal. Try again." };
  }
}
