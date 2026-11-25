"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Info } from "lucide-react";
import type { Person } from "@/lib/supabase/types";
import type {
  MealPriceSummary,
  PersonStats,
  RestaurantBreakdownRow,
  RestaurantVisitCount,
  StatsData,
  TopMeal,
} from "@/lib/stats-data";
import { formatMoney } from "@/lib/format";
import { RestaurantSheet } from "./restaurant-sheet";
import { ExportCsvButton } from "./export-csv-button";

type Tab = "Cooper" | "Tia" | "Both";

const PAGE_SIZE = 10;
const MAX_VISIBLE_RANKED = 50;

export function StatsView({ data, isLoggedIn }: { data: StatsData; isLoggedIn: boolean }) {
  const [tab, setTab] = useState<Tab>("Cooper");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);

  const restaurantsById = useMemo(
    () => new Map(data.restaurants.map((r) => [r.restaurantId, r])),
    [data.restaurants]
  );
  const selectedRestaurant = selectedRestaurantId ? restaurantsById.get(selectedRestaurantId) ?? null : null;

  return (
    <div className="space-y-5 p-4 pb-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Stats</h1>
        <ExportCsvButton rows={data.csvRows} />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {(["Cooper", "Both", "Tia"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setTab(option)}
            className={`rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
              tab === option ? "border-accent bg-accent/10 text-accent" : "border-border bg-surface text-muted"
            }`}
          >
            {option}
          </button>
        ))}
      </div>

      {!data.hasAnyMeals ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <BarChart3 size={40} className="text-muted" />
          <p className="text-sm text-muted">No meals logged yet.</p>
        </div>
      ) : tab === "Both" ? (
        <BothTab data={data} onSelectRestaurant={setSelectedRestaurantId} />
      ) : (
        <PersonTab
          key={tab}
          person={tab}
          stats={tab === "Cooper" ? data.cooper : data.tia}
          onSelectRestaurant={setSelectedRestaurantId}
        />
      )}

      {selectedRestaurant && (
        <RestaurantSheet
          restaurant={selectedRestaurant}
          isLoggedIn={isLoggedIn}
          onClose={() => setSelectedRestaurantId(null)}
        />
      )}
    </div>
  );
}

function PersonTab({
  person,
  stats,
  onSelectRestaurant,
}: {
  person: Person;
  stats: PersonStats;
  onSelectRestaurant: (id: string) => void;
}) {
  const [visibleVisitedCount, setVisibleVisitedCount] = useState(PAGE_SIZE);
  const visibleVisited = stats.mostVisitedRestaurants.slice(0, visibleVisitedCount);
  const rowCount = Math.max(visibleVisited.length, stats.mostOrderedMeals.length);
  const remainingVisited = stats.mostVisitedRestaurants.length - visibleVisitedCount;
  const canLoadMoreVisited = remainingVisited > 0 && visibleVisitedCount < MAX_VISIBLE_RANKED;

  return (
    <div className="space-y-5">
      {/* A single interleaved grid (not two independent columns) so each row's
          height is set by CSS grid's own row-sizing — matching pairs stay
          aligned no matter how many lines either card's content wraps to,
          and grid items stretch to fill that height by default. "Most
          ordered" stays fixed at its own top-N, so once "Most visited" is
          paginated past it, those rows just render an empty right-column
          cell — the grid already handles mismatched lengths gracefully. */}
      <div className="grid grid-cols-2 gap-3">
        <SectionLabel>Most visited</SectionLabel>
        <SectionLabel>Most ordered</SectionLabel>

        {rowCount === 0 ? (
          <>
            <EmptyRow />
            <EmptyRow />
          </>
        ) : (
          Array.from({ length: rowCount }).map((_, i) => {
            const restaurant = visibleVisited[i];
            const meal = stats.mostOrderedMeals[i];
            return (
              <Fragment key={i}>
                {restaurant ? (
                  <RestaurantRankCard
                    rank={i + 1}
                    restaurantName={restaurant.restaurantName}
                    visitCount={restaurant.visitCount}
                    photoUrl={restaurant.photoUrl}
                    onSelect={() => onSelectRestaurant(restaurant.restaurantId)}
                  />
                ) : (
                  <div />
                )}
                {meal ? <MostOrderedCard rank={i + 1} meal={meal} /> : <div />}
              </Fragment>
            );
          })
        )}
      </div>

      {canLoadMoreVisited && (
        <button
          type="button"
          onClick={() => setVisibleVisitedCount((v) => Math.min(v + PAGE_SIZE, MAX_VISIBLE_RANKED))}
          className="w-full rounded-xl border border-border bg-surface py-2.5 text-sm font-semibold text-accent"
        >
          Load {Math.min(PAGE_SIZE, remainingVisited)} more restaurants
        </button>
      )}

      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label="Spent together"
          value={formatMoney(stats.totalSpentTogether)}
          info={`The amount of money ${person} has spent on eating out with ${person === "Cooper" ? "Tia" : "Cooper"}`}
        />
        <StatTile
          label="Spent alone"
          value={formatMoney(stats.totalSpentAlone)}
          info={`Amount ${person} has spent eating out alone`}
        />
      </div>

      <PriceStatsSection
        mostExpensiveMeal={stats.mostExpensiveMeal}
        cheapestMeal={stats.cheapestMeal}
        averageMealPrice={stats.averageMealPrice}
        onSelectRestaurant={onSelectRestaurant}
      />

      <Section title="All restaurants">
        {stats.restaurantBreakdown.length === 0 ? (
          <EmptyRow />
        ) : (
          <div className="space-y-2">
            {stats.restaurantBreakdown.map((r) => (
              <BreakdownRow key={r.restaurantId} row={r} person={person} onSelect={onSelectRestaurant} />
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function BothTab({
  data,
  onSelectRestaurant,
}: {
  data: StatsData;
  onSelectRestaurant: (id: string) => void;
}) {
  return (
    <div className="space-y-5">
      <Section title="Most visited restaurants together">
        {data.both.mostVisitedRestaurantsTogether.length === 0 ? (
          <EmptyRow />
        ) : (
          <RankedList items={data.both.mostVisitedRestaurantsTogether} onSelect={onSelectRestaurant} />
        )}
      </Section>

      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label="Spent together"
          value={formatMoney(data.both.totalSpentTogether)}
          info="Amount both Cooper and Tia have spent total eating out together"
        />
        <StatTile
          label="Spent overall"
          value={formatMoney(data.both.totalSpentOverall)}
          info="Total Cooper and Tia have spent eating out, whether its together or alone"
        />
      </div>

      <PriceStatsSection
        mostExpensiveMeal={data.both.mostExpensiveMeal}
        cheapestMeal={data.both.cheapestMeal}
        averageMealPrice={data.both.averageMealPrice}
        onSelectRestaurant={onSelectRestaurant}
      />
    </div>
  );
}

function PriceStatsSection({
  mostExpensiveMeal,
  cheapestMeal,
  averageMealPrice,
  onSelectRestaurant,
}: {
  mostExpensiveMeal: MealPriceSummary | null;
  cheapestMeal: MealPriceSummary | null;
  averageMealPrice: number;
  onSelectRestaurant: (id: string) => void;
}) {
  return (
    <Section title="Meal prices">
      <div className="grid grid-cols-3 gap-2">
        <MealPriceTile label="Priciest" meal={mostExpensiveMeal} onSelectRestaurant={onSelectRestaurant} />
        <MealPriceTile label="Cheapest" meal={cheapestMeal} onSelectRestaurant={onSelectRestaurant} />
        <div className="rounded-xl border border-border bg-surface p-3 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wide text-foreground">Average</p>
          <p className="mt-1 text-base font-semibold text-accent">
            {averageMealPrice > 0 ? formatMoney(averageMealPrice) : "—"}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted">per meal</p>
        </div>
      </div>
    </Section>
  );
}

function MealPriceTile({
  label,
  meal,
  onSelectRestaurant,
}: {
  label: string;
  meal: MealPriceSummary | null;
  onSelectRestaurant: (id: string) => void;
}) {
  if (!meal) {
    return (
      <div className="rounded-xl border border-border bg-surface p-3 text-center">
        <p className="text-[11px] font-bold uppercase tracking-wide text-foreground">{label}</p>
        <p className="mt-1 text-base font-semibold text-accent">—</p>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onSelectRestaurant(meal.restaurantId)}
      className="rounded-xl border border-border bg-surface p-3 text-center"
    >
      <p className="text-[11px] font-bold uppercase tracking-wide text-foreground">{label}</p>
      <p className="mt-1 text-base font-semibold text-accent">{formatMoney(meal.total)}</p>
      <p className="mt-0.5 truncate text-[11px] text-muted">{meal.restaurantName}</p>
    </button>
  );
}

function RankedList({
  items,
  onSelect,
}: {
  items: RestaurantVisitCount[];
  onSelect: (id: string) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visible = items.slice(0, visibleCount);
  const remaining = items.length - visibleCount;
  const canLoadMore = remaining > 0 && visibleCount < MAX_VISIBLE_RANKED;

  return (
    <div className="space-y-2">
      {visible.map((r, i) => (
        <RestaurantRankCard
          key={r.restaurantId}
          rank={i + 1}
          restaurantName={r.restaurantName}
          visitCount={r.visitCount}
          photoUrl={r.photoUrl}
          onSelect={() => onSelect(r.restaurantId)}
        />
      ))}
      {canLoadMore && (
        <button
          type="button"
          onClick={() => setVisibleCount((v) => Math.min(v + PAGE_SIZE, MAX_VISIBLE_RANKED))}
          className="w-full rounded-xl border border-border bg-surface py-2.5 text-sm font-semibold text-accent"
        >
          Load {Math.min(PAGE_SIZE, remaining)} more
        </button>
      )}
    </div>
  );
}

function RestaurantRankCard({
  rank,
  restaurantName,
  visitCount,
  photoUrl,
  onSelect,
}: {
  rank: number;
  restaurantName: string;
  visitCount: number;
  photoUrl: string | null;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex h-full w-full items-center gap-2.5 rounded-xl border border-border bg-surface p-3 text-left"
    >
      <RestaurantAvatar name={restaurantName} photoUrl={photoUrl} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold leading-snug">
          {rank}. {restaurantName}
        </p>
        <p className="mt-1 text-xs text-muted">
          {visitCount} {visitCount === 1 ? "visit" : "visits"}
        </p>
      </div>
    </button>
  );
}

function MostOrderedCard({ rank, meal }: { rank: number; meal: TopMeal }) {
  return (
    <div className="flex h-full items-center gap-2.5 rounded-xl border border-border bg-surface p-3">
      <RestaurantAvatar name={meal.restaurantName} photoUrl={meal.photoUrl} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold leading-snug">
          {rank}. {meal.itemName}
        </p>
        <p className="truncate text-xs text-muted">{meal.restaurantName}</p>
        <p className="mt-1 text-xs text-muted">×{meal.count}</p>
      </div>
    </div>
  );
}

function RestaurantAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-raised text-sm font-bold text-muted">
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

function BreakdownRow({
  row,
  person,
  onSelect,
}: {
  row: RestaurantBreakdownRow;
  person: Person;
  onSelect: (id: string) => void;
}) {
  const other = person === "Cooper" ? "Tia" : "Cooper";
  return (
    <button
      type="button"
      onClick={() => onSelect(row.restaurantId)}
      className="block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left"
    >
      <p className="truncate text-sm font-semibold">{row.restaurantName}</p>
      <p className="text-xs text-muted">
        {row.totalVisits} {row.totalVisits === 1 ? "visit" : "visits"} ({row.togetherVisits} with {other},{" "}
        {row.soloVisits} alone)
      </p>
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <SectionLabel>{title}</SectionLabel>
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 text-xs font-bold uppercase tracking-wide text-foreground">{children}</p>;
}

function StatTile({ label, value, info }: { label: string; value: string; info?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3.5">
      <div className="flex items-center gap-1">
        <p className="text-xs font-bold uppercase tracking-wide text-foreground">{label}</p>
        {info && <InfoTooltip text={info} />}
      </div>
      <p className="mt-1 text-lg font-semibold text-accent">{value}</p>
    </div>
  );
}

function InfoTooltip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [open]);

  return (
    <span ref={ref} className="group relative inline-flex">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="More info"
        className="text-muted active:text-accent sm:group-hover:text-accent"
      >
        <Info size={12} />
      </button>
      <span
        className={`absolute bottom-full left-1/2 z-10 mb-1.5 w-40 -translate-x-1/2 rounded-lg border border-border bg-surface-raised px-2.5 py-1.5 text-[11px] font-normal normal-case leading-snug text-foreground shadow-lg ${
          open ? "block" : "hidden sm:group-hover:block"
        }`}
      >
        {text}
      </span>
    </span>
  );
}

function EmptyRow() {
  return <p className="text-sm text-muted">Nothing yet.</p>;
}
