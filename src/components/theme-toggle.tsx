"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { getCurrentTheme, setTheme, type Theme } from "@/lib/theme";

export function ThemeToggle() {
  // Starts null so the server-rendered markup (which doesn't know the
  // stored preference) matches the client's first render; the effect below
  // corrects it immediately after mount, once `document` reflects the
  // blocking init script's result.
  const [theme, setThemeState] = useState<Theme | null>(null);

  useEffect(() => {
    setThemeState(getCurrentTheme());
  }, []);

  if (theme === null) {
    return <div className="h-[18px] w-[18px]" aria-hidden />;
  }

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setThemeState(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="text-muted active:text-foreground"
    >
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
