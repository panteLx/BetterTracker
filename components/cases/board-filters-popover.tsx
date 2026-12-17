"use client";

import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Segmented, type SegmentedItem } from "@/components/ui/segmented";

type BoardFiltersPopoverProps<C extends string> = {
  activeCount: number;
  caseTypeItems: SegmentedItem<C | "all">[];
  caseType: C | "all";
  onCaseTypeChange: (value: C | "all") => void;
  submittedFrom: string;
  submittedTo: string;
  onSubmittedFromChange: (value: string) => void;
  onSubmittedToChange: (value: string) => void;
  sortedByCreated: boolean;
  sortDir: "asc" | "desc";
  onToggleSortCreated: () => void;
};

export function BoardFiltersPopover<C extends string>({
  activeCount,
  caseTypeItems,
  caseType,
  onCaseTypeChange,
  submittedFrom,
  submittedTo,
  onSubmittedFromChange,
  onSubmittedToChange,
  sortedByCreated,
  sortDir,
  onToggleSortCreated,
}: BoardFiltersPopoverProps<C>) {
  const t = useTranslations("Cases.board");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant={activeCount > 0 ? "soft" : "outline"} shape="pill">
          <SlidersHorizontal className="h-4 w-4" />
          {t("filtersPopover.button")}
          {activeCount > 0 ? (
            <span className="rounded-full bg-primary px-1.5 text-[11px] tabular-nums text-primary-foreground">
              {activeCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="type-label uppercase">{t("filtersPopover.caseType")}</span>
          <Segmented
            label={t("caseTypeFilterLabel")}
            items={caseTypeItems}
            value={caseType}
            onValueChange={onCaseTypeChange}
            size="sm"
            variant="solid"
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="type-label uppercase">{t("filtersPopover.submitted")}</span>
          <div className="flex items-center gap-1.5">
            <DatePicker
              className="min-w-0 flex-1"
              value={submittedFrom}
              onChange={onSubmittedFromChange}
              placeholder={t("submittedFromPlaceholder")}
              aria-label={t("submittedFromAriaLabel")}
            />
            <span className="text-muted-foreground">–</span>
            <DatePicker
              className="min-w-0 flex-1"
              value={submittedTo}
              onChange={onSubmittedToChange}
              placeholder={t("submittedToPlaceholder")}
              aria-label={t("submittedToAriaLabel")}
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="type-label uppercase">{t("filtersPopover.sort")}</span>
          <Button
            type="button"
            variant={sortedByCreated ? "soft" : "outline"}
            shape="pill"
            size="sm"
            aria-pressed={sortedByCreated}
            onClick={onToggleSortCreated}
            className="self-start"
          >
            {t("filtersPopover.sortCreated")}
            {sortedByCreated ? (
              sortDir === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
            ) : null}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
