"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { fetchJson } from "@/lib/client-fetch";
import type { OpsField } from "@/lib/ops/diff";
import type { OpsYearEntry } from "@/lib/ops/types";
import { opsFieldKey, useOpsValueLabel } from "@/components/cases/ops-diff-list";
import { cn } from "@/lib/utils";

const ROWS: OpsField[] = ["aop115b", "hybridDrg", "operation", "monitoring", "funding", "hygiene", "anesthesia"];

export function OpsYearComparison({ opsCode }: { opsCode: string }) {
  const t = useTranslations("Cases.ops");
  const label = useOpsValueLabel();
  const { data } = useQuery({
    queryKey: ["ops-history", opsCode],
    queryFn: () => fetchJson<{ items: OpsYearEntry[] }>(`/api/ops/history?code=${encodeURIComponent(opsCode)}`),
  });
  if (!data) return null;

  return (
    <div>
      <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("history.title")}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 pr-2 font-normal" />
              {data.items.map((y) => (
                <th key={y.year} className="px-2 py-1 font-medium">
                  {y.year}
                  {y.isNew ? (
                    <Badge variant="default" className="ml-1.5">
                      {t("history.new")}
                    </Badge>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((field) => (
              <tr key={field} className="border-t border-border">
                <td className="py-1.5 pr-2 text-muted-foreground">{t(`fields.${opsFieldKey(field)}`)}</td>
                {data.items.map((y) => (
                  <td
                    key={y.year}
                    className={cn(
                      "px-2 py-1.5 font-mono text-xs tabular-nums",
                      y.changed.includes(field) && "bg-amber-500/15 font-semibold",
                    )}
                  >
                    {y.entry ? label(y.entry[field as keyof typeof y.entry] as string | boolean | null) : t("history.absent")}
                    {field === "hybridDrg" && y.entry && y.hybridProvisional ? " *" : ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.items.some((y) => y.entry && y.hybridProvisional) ? (
        <p className="mt-1 text-xs text-muted-foreground">{t("history.provisionalNote")}</p>
      ) : null}
    </div>
  );
}
