"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import type { Person, WhoAte } from "@/lib/supabase/types";
import { MultiPhotoUpload } from "@/components/home/multi-photo-upload";
import { saveHomeMeal } from "./actions";

function today(): string {
  return new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

export function AddHomeMealForm({
  loggedInAs,
  homeLocationId,
  homeLocationName,
}: {
  loggedInAs: Person;
  homeLocationId: string;
  homeLocationName: string;
}) {
  const [date, setDate] = useState(today);
  const [whoAte, setWhoAte] = useState<WhoAte>(loggedInAs);
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function reset() {
    setDate(today());
    setWhoAte(loggedInAs);
    setNotes("");
    setPhotos([]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveHomeMeal({ homeLocationId, date, whoAte, notes, photos });
      if (result.success) {
        reset();
        setSaved(true);
      } else {
        setError(result.error);
      }
    });
  }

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
      <h1 className="text-lg font-semibold">Log a meal at {homeLocationName}</h1>

      <div className="space-y-1.5">
        <p className="text-sm font-semibold">Date</p>
        <input
          type="date"
          value={date}
          max={today()}
          onChange={(e) => setDate(e.target.value)}
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-accent"
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-semibold">Who ate?</p>
        <div className="grid grid-cols-3 gap-2">
          {(["Cooper", "Tia", "Both"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setWhoAte(option)}
              className={`rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
                whoAte === option
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border bg-surface text-muted"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <MultiPhotoUpload onNewFilesChange={setPhotos} />

      <div className="space-y-1.5">
        <p className="text-sm font-semibold">What did you make? (optional)</p>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="e.g. Tacos"
          className="w-full resize-none rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-accent"
        />
      </div>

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
