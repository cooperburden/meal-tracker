"use server";

import { requireSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function createHomeLocation(
  name: string,
  lat: number,
  lng: number
): Promise<{ success: true; homeLocationId: string } | { success: false; error: string }> {
  await requireSession();

  if (!name.trim()) {
    return { success: false, error: "Name this home" };
  }

  const { data, error } = await getSupabaseAdmin()
    .from("home_locations")
    .insert({ name: name.trim(), lat, lng })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createHomeLocation failed", error);
    return { success: false, error: "Something went wrong. Try again." };
  }

  return { success: true, homeLocationId: data.id };
}
