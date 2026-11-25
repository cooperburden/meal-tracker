import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getMealDetail } from "@/lib/meal-detail";
import { EditMealForm } from "./edit-meal-form";

export default async function EditMealPage({
  params,
}: {
  params: Promise<{ mealId: string }>;
}) {
  const person = await getSession();
  if (!person) redirect("/login");

  const { mealId } = await params;
  const meal = await getMealDetail(mealId);
  if (!meal) notFound();

  return <EditMealForm meal={meal} backHref={`/?locationId=${meal.locationId}`} />;
}
