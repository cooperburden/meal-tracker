"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  getOrCreateRestaurant,
  getOrCreateLocation,
  storagePathFromPublicUrl,
  upsertItemMaster,
} from "@/lib/meal-mutations";
import { ensureRestaurantPhoto } from "@/lib/restaurant-photo";
import type { Person } from "@/lib/supabase/types";
import type { PersonItems, SelectedRestaurant } from "@/lib/meal-types";

export interface UpdateMealInput {
  mealId: string;
  restaurant: SelectedRestaurant;
  date: string;
  notes: string;
  items: PersonItems;
  photo: File | null;
  removePhoto: boolean;
}

export async function updateMeal(
  input: UpdateMealInput
): Promise<{ success: true } | { success: false; error: string }> {
  await requireSession();
  const db = getSupabaseAdmin();

  if (!input.restaurant.name) {
    return { success: false, error: "Choose a restaurant" };
  }

  try {
    const { data: existingMeal, error: mealFetchError } = await db
      .from("meals")
      .select("id, who_ate")
      .eq("id", input.mealId)
      .single();
    if (mealFetchError || !existingMeal) throw mealFetchError ?? new Error("Meal not found");

    const people: Person[] = existingMeal.who_ate === "Both" ? ["Cooper", "Tia"] : [existingMeal.who_ate];
    const hasAnyItem = people.some((person) => input.items[person]?.some((item) => item.name.trim()));
    if (!hasAnyItem) {
      return { success: false, error: "Add at least one item" };
    }

    const restaurantId = await getOrCreateRestaurant(input.restaurant.name);
    const locationId = await getOrCreateLocation(restaurantId, input.restaurant);

    // Best-effort thumbnail fetch — not awaited, shouldn't slow down saving.
    ensureRestaurantPhoto(restaurantId, input.restaurant.googlePlaceId).catch(() => {});

    const { error: updateError } = await db
      .from("meals")
      .update({
        location_id: locationId,
        date: input.date,
        notes: input.notes.trim() || null,
      })
      .eq("id", input.mealId);
    if (updateError) throw updateError;

    // Simplest correct way to handle arbitrary add/remove/edit of items:
    // replace the full set rather than diffing.
    const { error: deleteItemsError } = await db.from("meal_items").delete().eq("meal_id", input.mealId);
    if (deleteItemsError) throw deleteItemsError;

    const itemRows = await Promise.all(
      people.flatMap((person) =>
        (input.items[person] ?? [])
          .filter((item) => item.name.trim())
          .map(async (item) => {
            const name = item.name.trim();
            const price = item.price.trim() ? Number(item.price) : null;
            const itemMasterId = await upsertItemMaster(restaurantId, item.category, name, price);
            return {
              meal_id: input.mealId,
              person,
              category: item.category,
              item_name: name,
              price,
              item_master_id: itemMasterId,
            };
          })
      )
    );
    const { error: itemsInsertError } = await db.from("meal_items").insert(itemRows);
    if (itemsInsertError) throw itemsInsertError;

    if (input.photo || input.removePhoto) {
      const { data: existingPhotos } = await db
        .from("meal_photos")
        .select("id, photo_url")
        .eq("meal_id", input.mealId);

      for (const photo of existingPhotos ?? []) {
        const path = storagePathFromPublicUrl(photo.photo_url);
        if (path) await db.storage.from("meal-photos").remove([path]);
      }
      if (existingPhotos && existingPhotos.length > 0) {
        await db.from("meal_photos").delete().eq("meal_id", input.mealId);
      }

      if (input.photo) {
        const path = `${input.mealId}/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await db.storage
          .from("meal-photos")
          .upload(path, input.photo, { contentType: input.photo.type || "image/jpeg" });
        if (uploadError) throw uploadError;

        const { data: publicUrl } = db.storage.from("meal-photos").getPublicUrl(path);
        const { error: photoRowError } = await db
          .from("meal_photos")
          .insert({ meal_id: input.mealId, photo_url: publicUrl.publicUrl });
        if (photoRowError) throw photoRowError;
      }
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    console.error("updateMeal failed", err);
    return { success: false, error: "Something went wrong saving this meal. Try again." };
  }
}

export async function deleteMeal(
  mealId: string
): Promise<{ success: true } | { success: false; error: string }> {
  await requireSession();
  const db = getSupabaseAdmin();

  try {
    const { data: photos } = await db.from("meal_photos").select("photo_url").eq("meal_id", mealId);
    for (const photo of photos ?? []) {
      const path = storagePathFromPublicUrl(photo.photo_url);
      if (path) await db.storage.from("meal-photos").remove([path]);
    }

    // meal_items / meal_photos rows cascade-delete via FK ON DELETE CASCADE.
    const { error } = await db.from("meals").delete().eq("id", mealId);
    if (error) throw error;

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    console.error("deleteMeal failed", err);
    return { success: false, error: "Something went wrong deleting this meal. Try again." };
  }
}
