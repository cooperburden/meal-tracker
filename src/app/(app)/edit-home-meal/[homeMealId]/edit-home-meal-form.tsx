"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import type { WhoAte } from "@/lib/supabase/types";
import type { HomeMealDetail } from "@/lib/home-detail";
import { MultiPhotoUpload } from "@/components/home/multi-photo-upload";
import { updateHomeMeal, deleteHomeMeal } from "./actions";

function today(): string {
  return new Date().toLocaleDateString("en-CA");
}

export function EditHomeMealForm({ meal, backHref }: { meal: HomeMealDetail; backHref: string }) {
  const router = useRouter();
  const [date, setDate] = useState(meal.date);
  const [whoAte, setWhoAte] = useState<WhoAte>(meal.whoAte);
  const [notes, setNotes] = useState(meal.notes);
  const [existingPhotos, setExistingPhotos] = useState(meal.photos);
  const [removedPhotoUrls, setRemovedPhotoUrls] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const [deletePending, startDeleteTransition] = useTransition();

  function removeExisting(url: string) {
    setExistingPhotos((prev) => prev.filter((p) => p !== url));
    setRemovedPhotoUrls((prev) => [...prev, url]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await updateHomeMeal({
        homeMealId: meal.id,
        date,
        whoAte,
        notes,
        newPhotos,
        removedPhotoUrls,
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
      const result = await deleteHomeMeal(meal.id);
      if (result.success) {
        router.push("/");
      } else {
        setError(result.error);
        setConfirmingDelete(false);
      }
    });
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

      <h1 className="text-lg font-semibold">Edit meal at {meal.homeLocationName}</h1>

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

      <MultiPhotoUpload
        existingPhotos={existingPhotos}
        onRemoveExisting={removeExisting}
        onNewFilesChange={setNewPhotos}
      />

      <div className="space-y-1.5">
        <p className="text-sm font-semibold">What did you make? (optional)</p>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="w-full resize-none rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-accent"
        />
      </div>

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
