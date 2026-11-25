import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function uploadHomePhoto(homeMealId: string, file: File): Promise<string> {
  const db = getSupabaseAdmin();
  const path = `home/${homeMealId}/${crypto.randomUUID()}.jpg`;

  const { error } = await db.storage
    .from("meal-photos")
    .upload(path, file, { contentType: file.type || "image/jpeg" });
  if (error) throw error;

  const { data } = db.storage.from("meal-photos").getPublicUrl(path);
  return data.publicUrl;
}
