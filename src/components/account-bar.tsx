import Link from "next/link";
import { LogOut } from "lucide-react";
import { logoutAction } from "@/lib/session-actions";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Person } from "@/lib/supabase/types";

export function AccountBar({ person }: { person: Person | null }) {
  return (
    <div
      className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-surface/95 px-4 py-2.5 text-sm backdrop-blur"
      style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.625rem)" }}
    >
      <span className="font-semibold tracking-tight">Meal Tracker</span>
      <div className="flex items-center gap-3">
        {person ? (
          <form action={logoutAction} className="flex items-center gap-2">
            <span className="text-muted">{person}</span>
            <button
              type="submit"
              className="flex items-center gap-1 text-muted active:text-foreground"
              aria-label="Log out"
            >
              <LogOut size={16} />
            </button>
          </form>
        ) : (
          <Link href="/login" className="text-accent">
            Log in
          </Link>
        )}
        <ThemeToggle />
      </div>
    </div>
  );
}
