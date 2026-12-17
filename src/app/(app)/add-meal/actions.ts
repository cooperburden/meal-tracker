"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createMeal } from "@/lib/meal-mutations";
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
    const { mealId } = await createMeal({
      loggedBy: loggedInAs,
      restaurant: input.restaurant,
      date: input.date,
      whoAte: input.whoAte,
      paidBy: input.whoAte === "Both" ? input.paidBy : null,
      notes: input.notes.trim() || null,
      items: people.flatMap((person) =>
        (input.items[person] ?? [])
          .filter((item) => item.name.trim())
          .map((item) => ({
            person,
            category: item.category,
            name: item.name.trim(),
            price: item.price.trim() ? Number(item.price) : null,
          }))
      ),
    });

    if (input.photo) {
      const path = `${mealId}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await db.storage
        .from("meal-photos")
        .upload(path, input.photo, { contentType: input.photo.type || "image/jpeg" });
      if (uploadError) throw uploadError;

      const { data: publicUrl } = db.storage.from("meal-photos").getPublicUrl(path);
      const { error: photoRowError } = await db
        .from("meal_photos")
        .insert({ meal_id: mealId, photo_url: publicUrl.publicUrl });
      if (photoRowError) throw photoRowError;
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    console.error("saveMeal failed", err);
    return { success: false, error: "Something went wrong saving this meal. Try again." };
  }
}
