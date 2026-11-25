import { getSession } from "@/lib/auth";
import { getLocationStats } from "@/lib/map-data";
import { getHomeLocationStats } from "@/lib/home-data";
import { MapView } from "@/components/map/map-view";

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ locationId?: string; homeLocationId?: string }>;
}) {
  const [person, locations, homeLocations, params] = await Promise.all([
    getSession(),
    getLocationStats(),
    getHomeLocationStats(),
    searchParams,
  ]);

  return (
    <MapView
      locations={locations}
      homeLocations={homeLocations}
      isLoggedIn={!!person}
      initialSelectedId={params.locationId ?? null}
      initialSelectedHomeId={params.homeLocationId ?? null}
    />
  );
}
