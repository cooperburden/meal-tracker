import { MapPinHouse } from "lucide-react";

export function HomePinContent({
  name,
  showLabel,
  selected,
}: {
  name: string;
  showLabel: boolean;
  selected: boolean;
}) {
  return (
    <div className="flex cursor-pointer flex-col items-center gap-1">
      {showLabel && (
        <span className="whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-1.5 text-sm font-bold text-foreground shadow-lg">
          {name}
        </span>
      )}
      <span className="relative flex items-center justify-center">
        <MapPinHouse
          size={selected ? 30 : 24}
          fill="#8b5cf6"
          stroke="#4c1d95"
          strokeWidth={1.25}
          className={`relative shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)] transition-transform ${
            selected ? "scale-110" : ""
          }`}
        />
      </span>
    </div>
  );
}
