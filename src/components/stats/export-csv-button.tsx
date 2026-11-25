"use client";

import { Download } from "lucide-react";
import type { CsvRow } from "@/lib/stats-data";

const COLUMNS: { key: keyof CsvRow; header: string }[] = [
  { key: "date", header: "Date" },
  { key: "restaurant", header: "Restaurant" },
  { key: "address", header: "Address" },
  { key: "whoAte", header: "Who Ate" },
  { key: "paidBy", header: "Paid By" },
  { key: "person", header: "Person" },
  { key: "category", header: "Category" },
  { key: "itemName", header: "Item" },
  { key: "price", header: "Price" },
  { key: "notes", header: "Notes" },
];

function csvEscape(value: string | number | null): string {
  const str = value === null ? "" : String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function ExportCsvButton({ rows }: { rows: CsvRow[] }) {
  function handleExport() {
    const lines = [
      COLUMNS.map((c) => csvEscape(c.header)).join(","),
      ...rows.map((row) => COLUMNS.map((c) => csvEscape(row[c.key])).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `meal-tracker-export-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={rows.length === 0}
      className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground disabled:opacity-50"
    >
      <Download size={14} />
      Export CSV
    </button>
  );
}
