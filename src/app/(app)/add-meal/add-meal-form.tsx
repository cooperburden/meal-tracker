"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, MapPin, X } from "lucide-react";
import type { Person, WhoAte } from "@/lib/supabase/types";
import { getPreviousItems, type PreviousItem } from "@/lib/item-master";
import { RestaurantSearch } from "./restaurant-search";
import { PersonItemsEditor } from "./person-items-editor";
import { PhotoUpload } from "./photo-upload";
import { saveMeal } from "./actions";
import type { PersonItems, SelectedRestaurant } from "@/lib/meal-types";

const EMPTY_ITEMS: PersonItems = { Cooper: [], Tia: [] };

function today(): string {
  return new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

export function AddMealForm({
  loggedInAs,
  pinnedLocation,
  initialRestaurant,
}: {
  loggedInAs: Person;
  pinnedLocation: { lat: number; lng: number } | null;
  initialRestaurant: SelectedRestaurant | null;
}) {
  const [restaurant, setRestaurant] = useState<SelectedRestaurant | null>(initialRestaurant);
  const [date, setDate] = useState(today);
  const [whoAte, setWhoAte] = useState<WhoAte>(loggedInAs);
  const [paidBy, setPaidBy] = useState<Person>(loggedInAs);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<PersonItems>(EMPTY_ITEMS);
  const [photo, setPhoto] = useState<File | null>(null);
  const [previousItems, setPreviousItems] = useState<PreviousItem[]>([]);
  const [pinOverride, setPinOverride] = useState(pinnedLocation);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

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

  function reset() {
    setRestaurant(null);
    setDate(today());
    setWhoAte(loggedInAs);
    setPaidBy(loggedInAs);
    setNotes("");
    setItems(EMPTY_ITEMS);
    setPhoto(null);
    setPinOverride(null);
  }

  function handleRestaurantChange(selected: SelectedRestaurant | null) {
    setRestaurant(
      selected && pinOverride ? { ...selected, lat: pinOverride.lat, lng: pinOverride.lng } : selected
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!restaurant) {
      setError("Choose a restaurant");
      return;
    }

    startTransition(async () => {
      const result = await saveMeal({
        restaurant,
        date,
        whoAte,
        paidBy: whoAte === "Both" ? paidBy : null,
        notes,
        items,
        photo,
      });
      if (result.success) {
        reset();
        setSaved(true);
      } else {
        setError(result.error);
      }
    });
  }

  const people: Person[] = whoAte === "Both" ? ["Cooper", "Tia"] : whoAte === "Cooper" ? ["Cooper"] : ["Tia"];

  if (saved) {
    return (
      <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col items-center justify-center gap-3 px-6 text-center">
        <CheckCircle2 size={40} className="text-accent" />
        <h1 className="text-lg font-semibold">Meal saved</h1>
        <div className="mt-2 flex gap-3">
          <button
            type="button"
            onClick={() => setSaved(false)}
            className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground"
          >
            Log another
          </button>
          <Link
            href="/"
            className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold"
          >
            View map
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-4 pb-8">
      <h1 className="text-lg font-semibold">Log a meal</h1>

      {pinOverride && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-accent">
          <span className="flex items-center gap-1.5">
            <MapPin size={14} />
            Using the spot you pinned on the map
          </span>
          <button
            type="button"
            onClick={() => setPinOverride(null)}
            aria-label="Don't use pinned location"
            className="shrink-0 text-muted"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <Field label="Restaurant">
        <RestaurantSearch value={restaurant} onChange={handleRestaurantChange} biasLocation={pinOverride} />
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

      <Field label="Who ate here?">
        <SegmentedControl
          options={["Cooper", "Tia", "Both"] as const}
          value={whoAte}
          onChange={setWhoAte}
        />
      </Field>

      {whoAte === "Both" && (
        <Field label="Who paid?">
          <SegmentedControl
            options={["Cooper", "Tia"] as const}
            value={paidBy}
            onChange={setPaidBy}
          />
        </Field>
      )}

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

      <PhotoUpload onChange={setPhoto} />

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
        {pending ? "Saving…" : "Save meal"}
      </button>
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

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
            value === option
              ? "border-accent bg-accent/10 text-accent"
              : "border-border bg-surface text-muted"
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
