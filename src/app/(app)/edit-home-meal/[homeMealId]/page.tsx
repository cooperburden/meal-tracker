import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getHomeMealDetail } from "@/lib/home-detail";
import { EditHomeMealForm } from "./edit-home-meal-form";

export default async function EditHomeMealPage({
  params,
}: {
  params: Promise<{ homeMealId: string }>;
}) {
  const person = await getSession();
  if (!person) redirect("/login");

  const { homeMealId } = await params;
  const meal = await getHomeMealDetail(homeMealId);
  if (!meal) notFound();

  return <EditHomeMealForm meal={meal} backHref={`/?homeLocationId=${meal.homeLocationId}`} />;
}
