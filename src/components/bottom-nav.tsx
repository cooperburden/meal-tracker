"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Map, BarChart3, Plus } from "lucide-react";
import type { Person } from "@/lib/supabase/types";

export function BottomNav({ person }: { person: Person | null }) {
  const pathname = usePathname();

  const tabs = [
    ...(person
      ? [{ href: "/add-meal", label: "Add Meal", icon: Plus }]
      : []),
    { href: "/", label: "Map", icon: Map },
    { href: "/stats", label: "Stats", icon: BarChart3 },
  ];

  return (
    <nav
      className="sticky bottom-0 z-20 flex border-t border-border bg-surface/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {tabs.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-medium ${
              active ? "text-accent" : "text-muted"
            }`}
          >
            <Icon size={22} strokeWidth={active ? 2.5 : 2} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
