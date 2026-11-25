"use client";

import Link from "next/link";
import { Pencil, Plus, X } from "lucide-react";
import type { HomeLocationStats } from "@/lib/home-data";
import { formatDate } from "@/lib/format";

export function HomeLocationSheet({
  location,
  isLoggedIn,
  onClose,
}: {
  location: HomeLocationStats;
  isLoggedIn: boolean;
  onClose: () => void;
}) {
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
            <h2 className="truncate text-lg font-semibold">{location.name}</h2>
            <p className="text-sm text-muted">
              {location.mealCount} {location.mealCount === 1 ? "meal" : "meals"} logged
            </p>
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
          {isLoggedIn && (
            <Link
              href={`/add-home-meal/${location.id}`}
              onClick={onClose}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-accent py-3 text-sm font-semibold text-accent-foreground"
            >
              <Plus size={16} />
              Add a home meal here
            </Link>
          )}

          <div className="space-y-3">
            {location.meals.length === 0 && (
              <p className="text-sm text-muted">No meals logged here yet.</p>
            )}
            {location.meals.map((meal) => {
              const content = (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{formatDate(meal.date)}</p>
                    <div className="flex shrink-0 items-center gap-2">
                      <p className="text-xs text-muted">{meal.whoAte}</p>
                      {isLoggedIn && <Pencil size={14} className="text-muted" />}
                    </div>
                  </div>
                  {meal.notes && <p className="mt-1 text-xs text-muted">{meal.notes}</p>}
                  {meal.photos.length > 0 && (
                    <div className="mt-2 flex gap-2 overflow-x-auto">
                      {meal.photos.map((url) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={url}
                          src={url}
                          alt={`Meal at ${location.name}`}
                          className="h-24 w-24 shrink-0 rounded-lg object-cover"
                        />
                      ))}
                    </div>
                  )}
                </>
              );

              return isLoggedIn ? (
                <Link
                  key={meal.id}
                  href={`/edit-home-meal/${meal.id}`}
                  className="block rounded-xl border border-border bg-background p-3 active:bg-surface-raised"
                >
                  {content}
                </Link>
              ) : (
                <div key={meal.id} className="rounded-xl border border-border bg-background p-3">
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
