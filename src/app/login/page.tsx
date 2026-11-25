"use client";

import { useActionState, useState } from "react";
import { loginAction } from "./actions";
import type { Person } from "@/lib/supabase/types";

export default function LoginPage() {
  const [name, setName] = useState<Person>("Cooper");
  const [state, formAction, pending] = useActionState(loginAction, null);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-background px-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Meal Tracker</h1>
        <p className="mt-1 text-sm text-muted">Log in to add or edit meals</p>
      </div>

      <form action={formAction} className="w-full max-w-xs space-y-5">
        <input type="hidden" name="name" value={name} />

        <div className="grid grid-cols-2 gap-2">
          {(["Cooper", "Tia"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setName(option)}
              className={`rounded-xl border py-3 text-sm font-semibold transition-colors ${
                name === option
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border bg-surface text-muted"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        <input
          type="password"
          name="password"
          placeholder="Password"
          autoComplete="current-password"
          autoFocus
          required
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-accent"
        />

        {state?.error && (
          <p className="text-center text-sm text-danger">{state.error}</p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-accent py-3 text-sm font-semibold text-accent-foreground disabled:opacity-60"
        >
          {pending ? "Logging in…" : `Log in as ${name}`}
        </button>
      </form>
    </div>
  );
}
