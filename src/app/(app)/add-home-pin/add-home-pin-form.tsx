"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createHomeLocation } from "./actions";

export function AddHomePinForm({ lat, lng }: { lat: number; lng: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createHomeLocation(name, lat, lng);
      if (result.success) {
        router.push(`/add-home-meal/${result.homeLocationId}`);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-4 pb-8">
      <h1 className="text-lg font-semibold">Add a home pin</h1>

      <div className="space-y-1.5">
        <p className="text-sm font-semibold">Name</p>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Cooper's House"
          autoFocus
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-accent"
        />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <button
        type="submit"
        disabled={pending || !name.trim()}
        className="w-full rounded-xl bg-accent py-3.5 text-sm font-semibold text-accent-foreground disabled:opacity-60"
      >
        {pending ? "Saving…" : "Next: log a meal"}
      </button>
    </form>
  );
}
