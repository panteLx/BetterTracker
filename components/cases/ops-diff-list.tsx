"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { DiffItem, DiffReport, OpsField } from "@/lib/ops/diff";

/** Message key under `Cases.ops.fields` for a diffable field. */
export const opsFieldKey = (field: OpsField) => (field === "hybridDrg" ? "hybrid" : field);

export function useOpsValueLabel() {
  const t = useTranslations("Cases.ops");
  return (value: string | boolean | null | undefined) =>
    value === null || value === undefined ? t("fields.none") : typeof value === "boolean" ? (value ? t("fields.yes") : t("fields.no")) : value;
}

function Item({ item }: { item: DiffItem }) {
  const t = useTranslations("Cases.ops");
  const label = useOpsValueLabel();
  return (
    <li className="space-y-1 rounded-lg border bg-card px-3 py-2">
      <div className="flex items-center gap-2">
        <Badge variant={item.kind === "removed" ? "destructive" : item.kind === "added" ? "default" : "secondary"}>
          {t(`diff.${item.kind}`)}
        </Badge>
        <span className="font-mono text-sm font-semibold">{item.opsCode}</span>
      </div>
      <p className="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
      {item.changes.length > 0 ? (
        <ul className="space-y-0.5 text-xs">
          {item.changes.map((change) => (
            <li key={change.field}>
              <span className="font-medium">{t(`fields.${opsFieldKey(change.field)}`)}: </span>
              <span className="text-muted-foreground line-through">{label(change.from)}</span>
              {" → "}
              <span>{label(change.to)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function OpsDiffList({ report }: { report: DiffReport }) {
  const t = useTranslations("Cases.ops");
  const { added, removed, changed } = report.counts;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("diff.counts", { added, removed, changed })}</p>
      {report.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("diff.empty")}</p>
      ) : (
        <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {report.items.map((item) => (
            <Item key={`${item.kind}-${item.opsCode}`} item={item} />
          ))}
        </ul>
      )}
      {report.truncated ? <p className="text-xs text-muted-foreground">{t("diff.truncated")}</p> : null}
    </div>
  );
}
