"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export type ChipStatus =
  | "needs_processing"
  | "medizin_controlling"
  | "queued_for_pvs"
  | "sent_to_pvs"
  | "awaiting_invoice"
  | "done";

export type FacetCounts<T extends string> = Record<T, number> & { all: number };

const CHIP_ORDER: ChipStatus[] = [
  "needs_processing",
  "medizin_controlling",
  "queued_for_pvs",
  "sent_to_pvs",
  "awaiting_invoice",
  "done",
];

type StatusChipsProps<S extends ChipStatus> = {
  value: S | "all";
  counts: FacetCounts<S>;
  onChange: (value: S | "all") => void;
  label: string;
};

/**
 * One row of status chips with counts. Doubles as the board's status filter and
 * its overview, wrapping onto a second line on narrow widths.
 */
export function StatusChips<S extends ChipStatus>({
  value,
  counts,
  onChange,
  label,
}: StatusChipsProps<S>) {
  const tStatus = useTranslations("Cases.status");
  const items: (S | "all")[] = ["all", ...(CHIP_ORDER as S[])];

  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-7 [&::-webkit-scrollbar]:hidden">
      {items.map((item) => {
        const active = item === value;
        const count = counts[item] ?? 0;
        return (
          <button
            key={item}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item)}
            className={cn(
              "flex min-w-28 shrink-0 flex-col items-start gap-0.5 rounded-xl sm:min-w-0 border px-3 py-2 text-left outline-none transition-colors",
              "focus-visible:ring-2 focus-visible:ring-ring/60",
              active
                ? "border-transparent bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-card hover:bg-accent",
            )}
          >
            <span className="text-2xl font-semibold leading-none tabular-nums">{count}</span>
            <span
              className={cn(
                "text-xs",
                active ? "text-primary-foreground/80" : "text-muted-foreground",
              )}
            >
              {tStatus(item)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
