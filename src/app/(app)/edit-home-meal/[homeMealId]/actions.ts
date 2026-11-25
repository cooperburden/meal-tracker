"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { storagePathFromPublicUrl } from "@/lib/meal-mutations";
import { uploadHomePhoto } from "@/lib/home-mutations";
import type { WhoAte } from "@/lib/supabase/types";

export interface UpdateHomeMealInput {
  homeMealId: string;
  date: string;
  whoAte: WhoAte;
  notes: string;
  newPhotos: File[];
  removedPhotoUrls: string[];
}

export async function updateHomeMeal(
  input: UpdateHomeMealInput
): Promise<{ success: true } | { success: false; error: string }> {
  await requireSession();
  const db = getSupabaseAdmin();

  try {
    const { error: updateError } = await db
      .from("home_meals")
      .update({
        date: input.date,
        who_ate: input.whoAte,
        notes: input.notes.trim() || null,
      })
      .eq("id", input.homeMealId);
    if (updateError) throw updateError;

    for (const url of input.removedPhotoUrls) {
      const path = storagePathFromPublicUrl(url);
      if (path) await db.storage.from("meal-photos").remove([path]);
      await db.from("home_meal_photos").delete().eq("home_meal_id", input.homeMealId).eq("photo_url", url);
    }

    for (const file of input.newPhotos) {
      const url = await uploadHomePhoto(input.homeMealId, file);
      const { error: photoError } = await db
        .from("home_meal_photos")
        .insert({ home_meal_id: input.homeMealId, photo_url: url });
      if (photoError) throw photoError;
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    console.error("updateHomeMeal failed", err);
    return { success: false, error: "Something went wrong saving this meal. Try again." };
  }
}

export async function deleteHomeMeal(
  homeMealId: string
): Promise<{ success: true } | { success: false; error: string }> {
  await requireSession();
  const db = getSupabaseAdmin();

  try {
    const { data: photos } = await db
      .from("home_meal_photos")
      .select("photo_url")
      .eq("home_meal_id", homeMealId);
    for (const photo of photos ?? []) {
      const path = storagePathFromPublicUrl(photo.photo_url);
      if (path) await db.storage.from("meal-photos").remove([path]);
    }

    // home_meal_photos rows cascade-delete via FK ON DELETE CASCADE.
    const { error } = await db.from("home_meals").delete().eq("id", homeMealId);
    if (error) throw error;

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err) {
    console.error("deleteHomeMeal failed", err);
    return { success: false, error: "Something went wrong deleting this meal. Try again." };
  }
}
