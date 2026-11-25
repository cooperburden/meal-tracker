"use client";

import Link from "next/link";
import { MapPinPen, Pencil, Plus, X } from "lucide-react";
import type { LocationStats } from "@/lib/map-data";
import { formatDate, formatMoney } from "@/lib/format";

export function LocationSheet({
  location,
  isLoggedIn,
  onClose,
  onAdjustPosition,
}: {
  location: LocationStats;
  isLoggedIn: boolean;
  onClose: () => void;
  onAdjustPosition: () => void;
}) {
  const addMealHref = `/add-meal?${new URLSearchParams({
    restaurant: location.restaurantName,
    address: location.address,
    lat: String(location.lat),
    lng: String(location.lng),
    placeId: location.googlePlaceId,
  })}`;

  return (
    <>
      <button
        aria-label="Close"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/50"
      />
      <div className="fixed inset-x-0 bottom-0 z-40 max-h-[75dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-border bg-surface px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{location.restaurantName}</h2>
            {location.address && (
              <p className="truncate text-sm text-muted">{location.address}</p>
            )}
            {isLoggedIn && (
              <button
                type="button"
                onClick={onAdjustPosition}
                className="mt-1 flex items-center gap-1 text-xs text-accent"
              >
                <MapPinPen size={12} />
                Adjust pin position
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-full p-1 text-muted active:text-foreground"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4">
          <p className="text-sm">
            You have visited this location{" "}
            <span className="font-semibold text-accent">{location.visitCount}</span>{" "}
            {location.visitCount === 1 ? "time" : "times"}.
          </p>

          {isLoggedIn && (
            <Link
              href={addMealHref}
              onClick={onClose}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-accent py-3 text-sm font-semibold text-accent-foreground"
            >
              <Plus size={16} />
              Add meal at this location
            </Link>
          )}

          <div className="grid grid-cols-3 gap-2 text-center">
            <StatTile label="Cooper alone" value={location.cooperAloneCount} />
            <StatTile label="Tia alone" value={location.tiaAloneCount} />
            <StatTile label="Both together" value={location.bothCount} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-xs uppercase tracking-wide text-muted">Most ordered</p>
              <p className="mt-1 text-sm font-semibold">
                {location.mostOrderedEntree ?? "—"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-xs uppercase tracking-wide text-muted">Total spent</p>
              <p className="mt-1 text-sm font-semibold">{formatMoney(location.totalSpent)}</p>
            </div>
          </div>

          {location.photos.length > 0 && (
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-muted">Photos</p>
              <div className="flex gap-2 overflow-x-auto">
                {location.photos.map((url) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={url}
                    src={url}
                    alt={`Meal at ${location.restaurantName}`}
                    className="h-24 w-24 shrink-0 rounded-lg object-cover"
                  />
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-muted">Visit history</p>
            <div className="space-y-3">
              {location.visits.map((visit) => {
                const content = (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{formatDate(visit.date)}</p>
                      <div className="flex shrink-0 items-center gap-2">
                        <p className="text-xs text-muted">{visit.whoAte}</p>
                        {isLoggedIn && <Pencil size={14} className="text-muted" />}
                      </div>
                    </div>
                    {visit.items.length > 0 && (
                      <ul className="mt-1.5 space-y-0.5 text-xs text-muted">
                        {visit.items.map((item, i) => (
                          <li key={i}>
                            {item.name}
                            {item.price ? ` — ${formatMoney(item.price)}` : ""}
                            {visit.whoAte === "Both" ? ` (${item.person})` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                );

                return isLoggedIn ? (
                  <Link
                    key={visit.mealId}
                    href={`/edit-meal/${visit.mealId}`}
                    className="block rounded-xl border border-border bg-background p-3 active:bg-surface-raised"
                  >
                    {content}
                  </Link>
                ) : (
                  <div key={visit.mealId} className="rounded-xl border border-border bg-background p-3">
                    {content}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-background py-2.5">
      <p className="text-lg font-semibold text-accent">{value}</p>
      <p className="text-[11px] leading-tight text-muted">{label}</p>
    </div>
  );
}
