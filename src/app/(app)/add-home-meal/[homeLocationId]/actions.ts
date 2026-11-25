"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { uploadHomePhoto } from "@/lib/home-mutations";
import type { WhoAte } from "@/lib/supabase/types";

export interface SaveHomeMealInput {
  homeLocationId: string;
  date: string;
  whoAte: WhoAte;
  notes: string;
  photos: File[];
}

export async function saveHomeMeal(
  input: SaveHomeMealInput
): Promise<{ success: true } | { success: false; error: string }> {
  const loggedInAs = await requireSession();
  const db = getSupabaseAdmin();

  try {
    const { data: user, error: userError } = await db
      .from("users")
      .select("id")
      .eq("name", loggedInAs)
      .single();
    if (userError || !user) throw userError ?? new Error("User not found");

    const { data: meal, error: mealError } = await db
      .from("home_meals")
      .insert({
        home_location_id: input.homeLocationId,
        logged_by_user_id: user.id,
        date: input.date,
        who_ate: input.whoAte,
        notes: input.notes.trim() || null,
      })
      .select("id")
      .single();
    if (mealError || !meal) throw mealError ?? new Error("Failed to save meal");

    for (const file of input.photos) {
      const url = await uploadHomePhoto(meal.id, file);
      const { error: photoError } = await db
        .from("home_meal_photos")
        .insert({ home_meal_id: meal.id, photo_url: url });
      if (photoError) throw photoError;
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    console.error("saveHomeMeal failed", err);
    return { success: false, error: "Something went wrong saving this meal. Try again." };
  }
}
