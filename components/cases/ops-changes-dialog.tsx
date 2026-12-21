"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchJson } from "@/lib/client-fetch";
import type { OpsYearChanges } from "@/lib/ops/types";
import { OpsDiffList } from "@/components/cases/ops-diff-list";

export function OpsChangesDialog({
  year,
  open,
  onOpenChange,
}: {
  year: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("Cases.ops");
  const { data } = useQuery({
    queryKey: ["ops-changes", year],
    queryFn: () => fetchJson<OpsYearChanges>(`/api/ops/changes?year=${year}`),
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("changes.title", { year, previousYear: year - 1 })}</DialogTitle>
          <DialogDescription>{t("changes.description")}</DialogDescription>
        </DialogHeader>
        {data ? (
          <div className="space-y-5">
            {(["anhang2", "hybrid"] as const).map((kind) => (
              <section key={kind} className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t(`dataset.${kind}`)}
                </h3>
                {data[kind] ? (
                  <OpsDiffList report={data[kind]} />
                ) : (
                  <p className="text-sm text-muted-foreground">{t("changes.noComparison")}</p>
                )}
              </section>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("changes.loading")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
