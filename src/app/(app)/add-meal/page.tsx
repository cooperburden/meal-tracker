import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AddMealForm } from "./add-meal-form";

export default async function AddMealPage({
  searchParams,
}: {
  searchParams: Promise<{
    lat?: string;
    lng?: string;
    restaurant?: string;
    address?: string;
    placeId?: string;
  }>;
}) {
  const person = await getSession();
  if (!person) redirect("/login");

  const params = await searchParams;
  const lat = Number(params.lat);
  const lng = Number(params.lng);
  const hasCoordinate = Number.isFinite(lat) && Number.isFinite(lng);

  // Coming from an existing pin's "Add meal at this location" — restaurant,
  // address, and place id are all known, so skip search entirely.
  const initialRestaurant =
    hasCoordinate && params.restaurant && params.placeId
      ? {
          name: params.restaurant,
          address: params.address ?? "",
          lat,
          lng,
          googlePlaceId: params.placeId,
        }
      : null;

  // Coming from a long-press on empty map — only a coordinate, restaurant
  // still needs to be searched/typed, but should use this exact spot.
  const pinnedLocation = !initialRestaurant && hasCoordinate ? { lat, lng } : null;

  return (
    <AddMealForm
      loggedInAs={person}
      pinnedLocation={pinnedLocation}
      initialRestaurant={initialRestaurant}
    />
  );
}
