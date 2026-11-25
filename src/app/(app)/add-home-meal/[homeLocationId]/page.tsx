import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase/client";
import { AddHomeMealForm } from "./add-home-meal-form";

export default async function AddHomeMealPage({
  params,
}: {
  params: Promise<{ homeLocationId: string }>;
}) {
  const person = await getSession();
  if (!person) redirect("/login");

  const { homeLocationId } = await params;
  const { data: homeLocation } = await getSupabase()
    .from("home_locations")
    .select("id, name")
    .eq("id", homeLocationId)
    .maybeSingle();
  if (!homeLocation) redirect("/");

  return (
    <AddHomeMealForm
      loggedInAs={person}
      homeLocationId={homeLocation.id}
      homeLocationName={homeLocation.name}
    />
  );
}
