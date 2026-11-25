"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus } from "lucide-react";
import "mapbox-gl/dist/mapbox-gl.css";
import type mapboxgl from "mapbox-gl";
import type { LocationStats } from "@/lib/map-data";
import type { HomeLocationStats } from "@/lib/home-data";
import { getUserLocation } from "@/lib/geolocation";
import { applyAppleMapsDarkTheme, applySnapMapLightTheme } from "@/lib/mapbox-theme";
import { getCurrentTheme, onThemeChange, type Theme } from "@/lib/theme";
import { updatePinPosition } from "@/app/(app)/actions";
import { MapPinContent } from "./map-pin";
import { HomePinContent } from "./home-pin";
import { UserLocationDotContent } from "./user-location-dot";
import { LocationSheet } from "./location-sheet";
import { HomeLocationSheet } from "./home-location-sheet";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const LABEL_ZOOM_THRESHOLD = 13;
const USER_LOCATION_ZOOM = 13;

const MAP_STYLES: Record<Theme, string> = {
  dark: "mapbox://styles/mapbox/dark-v11",
  light: "mapbox://styles/mapbox/light-v11",
};

function applyMapTheme(map: mapboxgl.Map, theme: Theme) {
  if (theme === "light") applySnapMapLightTheme(map);
  else applyAppleMapsDarkTheme(map);
}

// Utah County, UT — default view when location access isn't available and
// there's nothing to fit bounds to.
const DEFAULT_CENTER: [number, number] = [-111.6585, 40.2338];
const DEFAULT_ZOOM = 10;

export function MapView({
  locations,
  homeLocations,
  isLoggedIn,
  initialSelectedId = null,
  initialSelectedHomeId = null,
}: {
  locations: LocationStats[];
  homeLocations: HomeLocationStats[];
  isLoggedIn: boolean;
  initialSelectedId?: string | null;
  initialSelectedHomeId?: string | null;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markerRoots = useRef<Map<string, { marker: mapboxgl.Marker; root: Root }>>(new Map());
  const homeMarkerRoots = useRef<Map<string, { marker: mapboxgl.Marker; root: Root }>>(new Map());
  const userLocationMarker = useRef<{ marker: mapboxgl.Marker; root: Root } | null>(null);
  const showLabelsRef = useRef(false);
  const selectedIdRef = useRef<string | null>(null);
  const selectedHomeIdRef = useRef<string | null>(null);
  const draggedPositionRef = useRef<{ lat: number; lng: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [selectedHomeId, setSelectedHomeId] = useState<string | null>(initialSelectedHomeId);
  const [repositioningId, setRepositioningId] = useState<string | null>(null);
  const [mapError, setMapError] = useState(() => !MAPBOX_TOKEN);
  const [savingPosition, startSavingPosition] = useTransition();

  useEffect(() => {
    selectedIdRef.current = selectedId;
  });

  useEffect(() => {
    selectedHomeIdRef.current = selectedHomeId;
  });

  useEffect(() => {
    if (!MAPBOX_TOKEN || !containerRef.current) return;

    let cancelled = false;
    const markers = markerRoots.current;
    const homeMarkers = homeMarkerRoots.current;

    function renderMarker(root: Root, loc: LocationStats) {
      root.render(
        <MapPinContent
          restaurantName={loc.restaurantName}
          visitCount={loc.visitCount}
          showLabel={showLabelsRef.current}
          selected={selectedIdRef.current === loc.locationId}
        />
      );
    }

    function renderHomeMarker(root: Root, loc: HomeLocationStats) {
      root.render(
        <HomePinContent
          name={loc.name}
          showLabel={showLabelsRef.current}
          selected={selectedHomeIdRef.current === loc.id}
        />
      );
    }

    import("mapbox-gl").then((mod) => {
      if (cancelled || !containerRef.current) return;
      const mapboxgl = mod.default;
      mapboxgl.accessToken = MAPBOX_TOKEN;

      const map = new mapboxgl.Map({
        container: containerRef.current,
        style: MAP_STYLES[getCurrentTheme()],
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
      });
      mapRef.current = map;

      // Kicked off immediately (in parallel with map/style load) so the two
      // roughly-equal-latency operations don't add up before the map is usable.
      const userLocationPromise = getUserLocation();

      map.on("load", () => {
        if (cancelled) return;

        applyMapTheme(map, getCurrentTheme());

        locations.forEach((loc) => {
          const el = document.createElement("div");
          const root = createRoot(el);
          const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
            .setLngLat([loc.lng, loc.lat])
            .addTo(map);
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            setSelectedHomeId(null);
            setSelectedId(loc.locationId);
          });
          markers.set(loc.locationId, { marker, root });
          renderMarker(root, loc);
        });

        homeLocations.forEach((loc) => {
          const el = document.createElement("div");
          const root = createRoot(el);
          const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
            .setLngLat([loc.lng, loc.lat])
            .addTo(map);
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            setSelectedId(null);
            setSelectedHomeId(loc.id);
          });
          homeMarkers.set(loc.id, { marker, root });
          renderHomeMarker(root, loc);
        });

        map.on("zoomend", () => {
          const shouldShow = map.getZoom() >= LABEL_ZOOM_THRESHOLD;
          if (shouldShow === showLabelsRef.current) return;
          showLabelsRef.current = shouldShow;
          markers.forEach(({ root }, locationId) => {
            const loc = locations.find((l) => l.locationId === locationId);
            if (loc) renderMarker(root, loc);
          });
          homeMarkers.forEach(({ root }, homeLocationId) => {
            const loc = homeLocations.find((l) => l.id === homeLocationId);
            if (loc) renderHomeMarker(root, loc);
          });
        });

        // Long-press (mobile) / right-click (desktop) drops a prompt to log
        // a meal at the exact tapped spot, bypassing whatever coordinate
        // Places search would have picked. Mobile is the primary surface
        // here, so long-press is driven by our own touchstart/touchmove/
        // touchend timer (below) rather than the browser's native
        // long-press-to-contextmenu gesture — that native heuristic's
        // duration varies by browser/OS and is easily starved by the map's
        // own pan handling, since a finger that drifts even slightly cancels
        // it. Doing it ourselves gives an exact, reliable hold duration.
        if (isLoggedIn) {
          const HOLD_DURATION_MS = 1000;
          const HOLD_MOVE_CANCEL_PX = 10;
          let holdTimer: ReturnType<typeof setTimeout> | null = null;
          let holdStart: { x: number; y: number } | null = null;
          let holdLngLat: mapboxgl.LngLat | null = null;
          let activeMenuPopup: mapboxgl.Popup | null = null;

          function clearHold() {
            if (holdTimer) {
              clearTimeout(holdTimer);
              holdTimer = null;
            }
            holdStart = null;
            holdLngLat = null;
          }

          function openLocationMenu(lngLat: mapboxgl.LngLat) {
            activeMenuPopup?.remove();
            const { lat, lng } = lngLat;

            const container = document.createElement("div");
            container.className = "flex flex-col";

            const mealButton = document.createElement("button");
            mealButton.type = "button";
            mealButton.className =
              "whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-semibold text-accent active:bg-accent/10";
            mealButton.textContent = "Add meal at this location";
            container.appendChild(mealButton);

            const homeButton = document.createElement("button");
            homeButton.type = "button";
            homeButton.className =
              "whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-semibold text-violet-400 active:bg-violet-400/10";
            homeButton.textContent = "Add a home pin here";
            container.appendChild(homeButton);

            const popup = new mapboxgl.Popup({ className: "meal-tracker-popup" })
              .setLngLat([lng, lat])
              .setDOMContent(container)
              .addTo(map);
            activeMenuPopup = popup;
            popup.on("close", () => {
              if (activeMenuPopup === popup) activeMenuPopup = null;
            });

            mealButton.addEventListener("click", () => {
              popup.remove();
              router.push(`/add-meal?lat=${lat}&lng=${lng}`);
            });

            homeButton.addEventListener("click", () => {
              popup.remove();
              router.push(`/add-home-pin?lat=${lat}&lng=${lng}`);
            });
          }

          map.on("touchstart", (e) => {
            if (e.originalEvent.touches.length !== 1) {
              clearHold();
              return;
            }
            holdStart = { x: e.point.x, y: e.point.y };
            holdLngLat = e.lngLat;
            holdTimer = setTimeout(() => {
              if (holdLngLat) openLocationMenu(holdLngLat);
              clearHold();
            }, HOLD_DURATION_MS);
          });

          map.on("touchmove", (e) => {
            if (!holdStart) return;
            const dx = e.point.x - holdStart.x;
            const dy = e.point.y - holdStart.y;
            if (Math.hypot(dx, dy) > HOLD_MOVE_CANCEL_PX) clearHold();
          });

          map.on("touchend", clearHold);
          map.on("touchcancel", clearHold);
          map.on("dragstart", clearHold);

          // Desktop right-click — a discrete gesture, not duration-based, so
          // it opens the menu immediately. `clearHold()` guards against a
          // double-open on hybrid touch+mouse devices where the browser's
          // native long-press-to-contextmenu might also fire.
          map.on("contextmenu", (e) => {
            clearHold();
            openLocationMenu(e.lngLat);
          });
        }

        // Returning here from an edit-meal page (via its "Back" link) should
        // land right back on the pin whose sheet was open, not wherever GPS
        // or fitBounds would otherwise put the camera.
        const focusTarget: { lat: number; lng: number } | undefined =
          locations.find((l) => l.locationId === initialSelectedId) ??
          homeLocations.find((l) => l.id === initialSelectedHomeId);

        // Initial camera placement waits on geolocation too, so it's set once
        // instead of jumping from a fallback view to the user's location.
        userLocationPromise.then((userLocation) => {
          if (cancelled) return;

          if (userLocation) {
            const userLngLat: [number, number] = [userLocation.lng, userLocation.lat];
            if (!focusTarget) {
              map.setCenter(userLngLat);
              map.setZoom(USER_LOCATION_ZOOM);
            }

            const el = document.createElement("div");
            const root = createRoot(el);
            root.render(<UserLocationDotContent />);
            const marker = new mapboxgl.Marker({ element: el, anchor: "center" })
              .setLngLat(userLngLat)
              .addTo(map);
            userLocationMarker.current = { marker, root };
          }

          if (focusTarget) {
            map.setCenter([focusTarget.lng, focusTarget.lat]);
            map.setZoom(16);
          } else if (!userLocation) {
            const allPoints = [
              ...locations.map((l) => [l.lng, l.lat] as [number, number]),
              ...homeLocations.map((l) => [l.lng, l.lat] as [number, number]),
            ];
            if (allPoints.length === 1) {
              map.setCenter(allPoints[0]);
              map.setZoom(14);
            } else if (allPoints.length > 1) {
              const bounds = new mapboxgl.LngLatBounds();
              allPoints.forEach((point) => bounds.extend(point));
              map.fitBounds(bounds, { padding: 60, maxZoom: 15 });
            }
          }
        });
      });

      map.on("error", () => setMapError(true));
    });

    return () => {
      cancelled = true;
      // Deferred: unmounting a root synchronously from inside this cleanup
      // can fire while React is still mid-render on the outgoing navigation,
      // which logs "Attempted to synchronously unmount a root..." — queuing
      // it as a microtask lets that render finish first.
      markers.forEach(({ marker, root }) => {
        marker.remove();
        queueMicrotask(() => root.unmount());
      });
      markers.clear();
      homeMarkers.forEach(({ marker, root }) => {
        marker.remove();
        queueMicrotask(() => root.unmount());
      });
      homeMarkers.clear();
      if (userLocationMarker.current) {
        const { marker, root } = userLocationMarker.current;
        marker.remove();
        queueMicrotask(() => root.unmount());
        userLocationMarker.current = null;
      }
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // Marker set is built once from the initial `locations` prop — a full
    // rebuild on every data change isn't needed for this app's data volume.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live theme toggle: swap the Mapbox base style and reapply the custom
  // paint overrides. Markers are a separate layer from the style in
  // mapbox-gl-js and survive `setStyle` untouched, so only the style/paint
  // needs redoing here.
  useEffect(() => {
    return onThemeChange((theme) => {
      const map = mapRef.current;
      if (!map) return;
      map.setStyle(MAP_STYLES[theme]);
      map.once("style.load", () => applyMapTheme(map, theme));
    });
  }, []);

  useEffect(() => {
    markerRoots.current.forEach(({ root }, locationId) => {
      const loc = locations.find((l) => l.locationId === locationId);
      if (!loc) return;
      root.render(
        <MapPinContent
          restaurantName={loc.restaurantName}
          visitCount={loc.visitCount}
          showLabel={showLabelsRef.current}
          selected={selectedId === locationId}
          editing={repositioningId === locationId}
        />
      );
    });
  }, [selectedId, locations, repositioningId]);

  useEffect(() => {
    homeMarkerRoots.current.forEach(({ root }, homeLocationId) => {
      const loc = homeLocations.find((l) => l.id === homeLocationId);
      if (!loc) return;
      root.render(
        <HomePinContent
          name={loc.name}
          showLabel={showLabelsRef.current}
          selected={selectedHomeId === homeLocationId}
        />
      );
    });
  }, [selectedHomeId, homeLocations]);

  // Repositioning mode: make the marker draggable and track where it's
  // dropped; reverted to its stored position if the user cancels instead.
  useEffect(() => {
    if (!repositioningId) return;
    const entry = markerRoots.current.get(repositioningId);
    if (!entry) return;
    const { marker } = entry;
    marker.setDraggable(true);
    const onDragEnd = () => {
      const lngLat = marker.getLngLat();
      draggedPositionRef.current = { lat: lngLat.lat, lng: lngLat.lng };
    };
    marker.on("dragend", onDragEnd);
    return () => {
      marker.setDraggable(false);
      marker.off("dragend", onDragEnd);
    };
  }, [repositioningId]);

  function handleCancelReposition() {
    if (repositioningId) {
      const entry = markerRoots.current.get(repositioningId);
      const loc = locations.find((l) => l.locationId === repositioningId);
      if (entry && loc) entry.marker.setLngLat([loc.lng, loc.lat]);
    }
    draggedPositionRef.current = null;
    setRepositioningId(null);
  }

  function handleSaveReposition() {
    const id = repositioningId;
    const pos = draggedPositionRef.current;
    if (!id || !pos) {
      setRepositioningId(null);
      return;
    }
    startSavingPosition(async () => {
      await updatePinPosition(id, pos.lat, pos.lng);
      draggedPositionRef.current = null;
      setRepositioningId(null);
      router.refresh();
    });
  }

  const selectedLocation = locations.find((l) => l.locationId === selectedId) ?? null;
  const selectedHomeLocation = homeLocations.find((l) => l.id === selectedHomeId) ?? null;

  return (
    <div className="relative min-h-0 w-full flex-1">
      {/* Inline style (not a Tailwind class) so it wins the cascade over
          mapbox-gl.css's own `.mapboxgl-map { position: relative }`, which
          otherwise loads after Tailwind and silently overrides `absolute`,
          collapsing this container to 0 height. */}
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />

      {mapError && (
        <div className="absolute inset-0 flex items-center justify-center bg-background px-6 text-center text-sm text-muted">
          Couldn&apos;t load the map. Check NEXT_PUBLIC_MAPBOX_TOKEN.
        </div>
      )}

      {!mapError && locations.length === 0 && homeLocations.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center">
          <p className="rounded-xl border border-border bg-surface/95 px-4 py-3 text-sm text-muted shadow-lg">
            No meals logged yet.
          </p>
        </div>
      )}

      {isLoggedIn && !repositioningId && (
        <Link
          href="/add-meal"
          aria-label="Add meal"
          className="absolute bottom-5 right-5 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg active:scale-95"
        >
          <Plus size={26} />
        </Link>
      )}

      {repositioningId && (
        <div className="absolute inset-x-4 bottom-5 z-20 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-lg">
          <p className="text-sm">Drag the pin, then save</p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={handleCancelReposition}
              className="rounded-lg border border-border px-3 py-2 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveReposition}
              disabled={savingPosition}
              className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground disabled:opacity-60"
            >
              {savingPosition ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}

      {selectedHomeLocation && (
        <HomeLocationSheet
          location={selectedHomeLocation}
          isLoggedIn={isLoggedIn}
          onClose={() => setSelectedHomeId(null)}
        />
      )}

      {selectedLocation && (
        <LocationSheet
          location={selectedLocation}
          isLoggedIn={isLoggedIn}
          onClose={() => setSelectedId(null)}
          onAdjustPosition={() => {
            setSelectedId(null);
            setRepositioningId(selectedLocation.locationId);
          }}
        />
      )}
    </div>
  );
}
