"use client";

import { Plus, X } from "lucide-react";
import type { ItemCategory } from "@/lib/supabase/types";
import type { DraftItem } from "@/lib/meal-types";
import type { PreviousItem } from "@/lib/item-master";

export function PersonItemsEditor({
  personLabel,
  items,
  previousItems,
  onChange,
}: {
  personLabel: string;
  items: DraftItem[];
  previousItems: PreviousItem[];
  onChange: (items: DraftItem[]) => void;
}) {
  function addItem(category: ItemCategory, prefill?: PreviousItem) {
    onChange([
      ...items,
      {
        key: crypto.randomUUID(),
        category,
        name: prefill?.name ?? "",
        price: prefill?.lastPrice != null ? String(prefill.lastPrice) : "",
      },
    ]);
  }

  function updateItem(key: string, patch: Partial<DraftItem>) {
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function removeItem(key: string) {
    onChange(items.filter((item) => item.key !== key));
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-surface p-3.5">
      <p className="text-sm font-semibold">What did {personLabel} eat?</p>
      <ItemCategorySection
        label="Entrees"
        category="entree"
        items={items.filter((i) => i.category === "entree")}
        previousItems={previousItems.filter((i) => i.category === "entree")}
        onAdd={(prefill) => addItem("entree", prefill)}
        onUpdate={updateItem}
        onRemove={removeItem}
      />
      <ItemCategorySection
        label="Sides, drinks & desserts"
        category="side"
        items={items.filter((i) => i.category === "side")}
        previousItems={previousItems.filter((i) => i.category === "side")}
        onAdd={(prefill) => addItem("side", prefill)}
        onUpdate={updateItem}
        onRemove={removeItem}
      />
    </div>
  );
}

function ItemCategorySection({
  label,
  items,
  previousItems,
  onAdd,
  onUpdate,
  onRemove,
}: {
  label: string;
  category: ItemCategory;
  items: DraftItem[];
  previousItems: PreviousItem[];
  onAdd: (prefill?: PreviousItem) => void;
  onUpdate: (key: string, patch: Partial<DraftItem>) => void;
  onRemove: (key: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <button
          type="button"
          onClick={() => onAdd()}
          className="flex items-center gap-1 text-xs font-semibold text-accent"
        >
          <Plus size={14} /> Add
        </button>
      </div>

      {previousItems.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {previousItems.map((prev) => (
            <button
              key={prev.name}
              type="button"
              onClick={() => onAdd(prev)}
              className="rounded-full border border-border bg-background px-2.5 py-1 text-xs text-foreground active:border-accent active:text-accent"
            >
              {prev.name}
              {prev.lastPrice != null && (
                <span className="text-muted"> · ${prev.lastPrice.toFixed(2)}</span>
              )}
            </button>
          ))}
        </div>
      )}

      {items.length === 0 && <p className="text-xs text-muted">Nothing added yet.</p>}

      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.key} className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Item name"
              value={item.name}
              onChange={(e) => onUpdate(item.key, { name: e.target.value })}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="$"
              value={item.price}
              onChange={(e) => onUpdate(item.key, { price: e.target.value })}
              className="w-20 rounded-lg border border-border bg-background px-2 py-2 text-sm outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => onRemove(item.key)}
              aria-label="Remove item"
              className="shrink-0 text-muted"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
