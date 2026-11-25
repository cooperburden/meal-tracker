"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, X } from "lucide-react";
import type { Person } from "@/lib/supabase/types";
import type { MealDetail } from "@/lib/meal-detail";
import type { PersonItems, SelectedRestaurant } from "@/lib/meal-types";
import { getPreviousItems, type PreviousItem } from "@/lib/item-master";
import { RestaurantSearch } from "../../add-meal/restaurant-search";
import { PersonItemsEditor } from "../../add-meal/person-items-editor";
import { PhotoUpload } from "../../add-meal/photo-upload";
import { updateMeal, deleteMeal } from "./actions";

function today(): string {
  return new Date().toLocaleDateString("en-CA");
}

export function EditMealForm({ meal, backHref }: { meal: MealDetail; backHref: string }) {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<SelectedRestaurant | null>(meal.restaurant);
  const [date, setDate] = useState(meal.date);
  const [notes, setNotes] = useState(meal.notes);
  const [items, setItems] = useState<PersonItems>(meal.items);
  const [photo, setPhoto] = useState<File | null>(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState(meal.photoUrl);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [previousItems, setPreviousItems] = useState<PreviousItem[]>([]);
  const [pending, startTransition] = useTransition();
  const [deletePending, startDeleteTransition] = useTransition();

  const people: Person[] = meal.whoAte === "Both" ? ["Cooper", "Tia"] : [meal.whoAte];

  useEffect(() => {
    let cancelled = false;
    const fetchPrevious = restaurant ? getPreviousItems(restaurant.name) : Promise.resolve([]);
    fetchPrevious.then((result) => {
      if (!cancelled) setPreviousItems(result);
    });
    return () => {
      cancelled = true;
    };
  }, [restaurant]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!restaurant) {
      setError("Choose a restaurant");
      return;
    }

    startTransition(async () => {
      const result = await updateMeal({
        mealId: meal.id,
        restaurant,
        date,
        notes,
        items,
        photo,
        removePhoto,
      });
      if (result.success) {
        setSaved(true);
      } else {
        setError(result.error);
      }
    });
  }

  function handleDelete() {
    startDeleteTransition(async () => {
      const result = await deleteMeal(meal.id);
      if (result.success) {
        router.push("/");
      } else {
        setError(result.error);
        setConfirmingDelete(false);
      }
    });
  }

  function clearExistingPhoto() {
    setExistingPhotoUrl(null);
    setRemovePhoto(true);
  }

  if (saved) {
    return (
      <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col items-center justify-center gap-3 px-6 text-center">
        <CheckCircle2 size={40} className="text-accent" />
        <h1 className="text-lg font-semibold">Meal updated</h1>
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="mt-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground"
        >
          View map
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-4 pb-8">
      <Link href={backHref} className="flex items-center gap-1.5 text-sm text-muted active:text-accent">
        <ArrowLeft size={16} />
        Back
      </Link>

      <h1 className="text-lg font-semibold">Edit meal</h1>

      <Field label="Restaurant">
        <RestaurantSearch value={restaurant} onChange={setRestaurant} />
      </Field>

      <Field label="Date">
        <input
          type="date"
          value={date}
          max={today()}
          onChange={(e) => setDate(e.target.value)}
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-accent"
        />
      </Field>

      <div className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
        <p>
          <span className="text-muted">Who ate here: </span>
          <span className="font-semibold">{meal.whoAte}</span>
        </p>
        {meal.whoAte === "Both" && (
          <p className="mt-1">
            <span className="text-muted">Who paid: </span>
            <span className="font-semibold">{meal.paidBy}</span>
          </p>
        )}
        <p className="mt-1 text-xs text-muted">
          Wrong person entirely? Delete this meal and log it again instead.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {people.map((person) => (
          <PersonItemsEditor
            key={person}
            personLabel={person}
            items={items[person]}
            previousItems={previousItems}
            onChange={(next) => setItems((prev) => ({ ...prev, [person]: next }))}
          />
        ))}
      </div>

      {existingPhotoUrl ? (
        <div>
          <p className="mb-2 text-sm font-semibold">Meal photo (optional)</p>
          <div className="relative w-32">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={existingPhotoUrl}
              alt="Meal"
              className="h-32 w-32 rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={clearExistingPhoto}
              aria-label="Remove photo"
              className="absolute -right-2 -top-2 rounded-full bg-surface-raised p-1 text-foreground shadow"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ) : (
        <PhotoUpload onChange={setPhoto} />
      )}

      <Field label="Notes (optional)">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="w-full resize-none rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-accent"
        />
      </Field>

      {error && <p className="text-sm text-danger">{error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent py-3.5 text-sm font-semibold text-accent-foreground disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save changes"}
      </button>

      <div className="border-t border-border pt-5">
        {confirmingDelete ? (
          <div className="space-y-2">
            <p className="text-sm text-danger">Delete this meal? This can&apos;t be undone.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deletePending}
                className="flex-1 rounded-xl bg-danger py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {deletePending ? "Deleting…" : "Yes, delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="flex-1 rounded-xl border border-border py-3 text-sm font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="w-full rounded-xl border border-danger/40 py-3 text-sm font-semibold text-danger"
          >
            Delete meal
          </button>
        )}
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold">{label}</p>
      {children}
    </div>
  );
}
