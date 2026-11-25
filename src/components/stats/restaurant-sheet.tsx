"use client";

import Link from "next/link";
import { Pencil, X } from "lucide-react";
import type { RestaurantStats } from "@/lib/stats-data";
import { formatDate, formatMoney } from "@/lib/format";

export function RestaurantSheet({
  restaurant,
  isLoggedIn,
  onClose,
}: {
  restaurant: RestaurantStats;
  isLoggedIn: boolean;
  onClose: () => void;
}) {
  return (
    <>
      <button aria-label="Close" onClick={onClose} className="fixed inset-0 z-30 bg-black/50" />
      <div className="fixed inset-x-0 bottom-0 z-40 max-h-[75dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-2xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-border bg-surface px-5 pb-3 pt-4">
          <h2 className="truncate text-lg font-semibold">{restaurant.restaurantName}</h2>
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
            You have visited this restaurant{" "}
            <span className="font-semibold text-accent">{restaurant.visitCount}</span>{" "}
            {restaurant.visitCount === 1 ? "time" : "times"}.
          </p>

          <div className="grid grid-cols-3 gap-2 text-center">
            <StatTile label="Cooper alone" value={restaurant.cooperAloneCount} />
            <StatTile label="Tia alone" value={restaurant.tiaAloneCount} />
            <StatTile label="Both together" value={restaurant.bothCount} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-xs uppercase tracking-wide text-muted">Most ordered</p>
              <p className="mt-1 text-sm font-semibold">{restaurant.mostOrderedEntree ?? "—"}</p>
            </div>
            <div className="rounded-xl border border-border bg-background p-3">
              <p className="text-xs uppercase tracking-wide text-muted">Total spent</p>
              <p className="mt-1 text-sm font-semibold">{formatMoney(restaurant.totalSpent)}</p>
            </div>
          </div>

          {restaurant.photos.length > 0 && (
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-muted">Photos</p>
              <div className="flex gap-2 overflow-x-auto">
                {restaurant.photos.map((url) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={url}
                    src={url}
                    alt={`Meal at ${restaurant.restaurantName}`}
                    className="h-24 w-24 shrink-0 rounded-lg object-cover"
                  />
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-muted">Visit history</p>
            <div className="space-y-3">
              {restaurant.visits.map((visit) => {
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
