import { Pin } from "lucide-react";

export function MapPinContent({
  restaurantName,
  visitCount,
  showLabel,
  selected,
  editing = false,
}: {
  restaurantName: string;
  visitCount: number;
  showLabel: boolean;
  selected: boolean;
  editing?: boolean;
}) {
  return (
    <div className="flex cursor-pointer flex-col items-center gap-1">
      {showLabel && (
        <span className="whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-1.5 text-sm font-bold text-foreground shadow-lg">
          {restaurantName} ({visitCount} {visitCount === 1 ? "visit" : "visits"})
        </span>
      )}
      <span className="relative flex items-center justify-center">
        {editing && (
          <span className="absolute h-6 w-6 animate-ping rounded-full bg-amber-400 opacity-40" />
        )}
        <Pin
          size={selected || editing ? 30 : 24}
          fill={editing ? "#f59e0b" : "#dc2626"}
          stroke={editing ? "#92400e" : "#7f1d1d"}
          strokeWidth={1.25}
          className={`relative shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)] transition-transform ${
            selected ? "scale-110" : ""
          }`}
        />
      </span>
    </div>
  );
}
