"use client";

import { useTranslations } from "next-intl";
import { segmentedItemClass, segmentedTrackClass } from "@/components/ui/segmented";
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
    <div role="group" aria-label={label} className={segmentedTrackClass("solid")}>
      {items.map((item) => {
        const active = item === value;
        const count = counts[item] ?? 0;
        return (
          <button
            key={item}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item)}
            className={segmentedItemClass({ variant: "solid", size: "sm", active })}
          >
            {tStatus(item)}
            <span
              className={cn(
                "tabular-nums text-[11px]",
                active ? "text-primary-foreground/80" : "text-muted-foreground/70",
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
