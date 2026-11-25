import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AddHomePinForm } from "./add-home-pin-form";

export default async function AddHomePinPage({
  searchParams,
}: {
  searchParams: Promise<{ lat?: string; lng?: string }>;
}) {
  const person = await getSession();
  if (!person) redirect("/login");

  const params = await searchParams;
  const lat = Number(params.lat);
  const lng = Number(params.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) redirect("/");

  return <AddHomePinForm lat={lat} lng={lng} />;
}
