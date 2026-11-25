"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { setSessionCookie } from "@/lib/auth";
import type { Person } from "@/lib/supabase/types";

export async function loginAction(
  _prevState: { error: string } | null,
  formData: FormData
): Promise<{ error: string } | null> {
  const name = formData.get("name");
  const password = formData.get("password");

  if ((name !== "Cooper" && name !== "Tia") || typeof password !== "string" || !password) {
    return { error: "Missing name or password" };
  }

  let user: { password_hash: string } | null;
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("users")
      .select("password_hash")
      .eq("name", name)
      .single();
    if (error) throw error;
    user = data;
  } catch {
    return { error: "Something went wrong. Try again." };
  }

  if (!user) {
    return { error: "Incorrect password" };
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    return { error: "Incorrect password" };
  }

  await setSessionCookie(name as Person);
  redirect("/add-meal");
}
