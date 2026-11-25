"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function updatePinPosition(
  locationId: string,
  lat: number,
  lng: number
): Promise<{ success: true } | { success: false; error: string }> {
  await requireSession();

  const { error } = await getSupabaseAdmin()
    .from("locations")
    .update({ lat, lng })
    .eq("id", locationId);
  if (error) {
    console.error("updatePinPosition failed", error);
    return { success: false, error: "Something went wrong saving the new position. Try again." };
  }

  revalidatePath("/", "layout");
  return { success: true };
}
