"use client";

import { MessageSquare, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import type { CaseFile } from "@/components/cases/case-board-client";
import { CaseStatusActions } from "@/components/cases/case-status-actions";
import { formatDateShort, formatRelativeTime } from "@/lib/utils";

type CaseFileCardProps = {
  workspaceId: string;
  caseFile: CaseFile;
  selected: boolean;
  canSelect: boolean;
  canAct: boolean;
  onToggle: () => void;
  onOpen: () => void;
};

/** Phone counterpart of a board table row: same data, selection and actions. */
export function CaseFileCard({
  workspaceId,
  caseFile,
  selected,
  canSelect,
  canAct,
  onToggle,
  onOpen,
}: CaseFileCardProps) {
  const t = useTranslations("Cases.board");
  const tStatus = useTranslations("Cases.status");
  const tCaseType = useTranslations("Cases.caseType");
  const locale = useLocale();

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start gap-3">
        {canSelect ? (
          <div className="pt-0.5" onClick={(event) => event.stopPropagation()}>
            <Checkbox
              checked={selected}
              onCheckedChange={onToggle}
              aria-label={t("selectRowAria", { name: caseFile.patientName })}
            />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{caseFile.patientName}</div>
          <div className="truncate text-xs text-muted-foreground">
            {caseFile.fileNumber}
            {caseFile.dateOfBirth ? ` · ${formatDateShort(caseFile.dateOfBirth, locale)}` : ""}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          {caseFile.commentCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3.5 w-3.5" />
              {caseFile.commentCount}
            </span>
          ) : null}
          <span>{formatRelativeTime(caseFile.lastStatusChangeAt, locale)}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">{tStatus(caseFile.status)}</Badge>
        <Badge variant="outline">{tCaseType(caseFile.caseType)}</Badge>
        {caseFile.returnCount > 0 ? (
          <Badge variant="warning" className="gap-1">
            <RotateCcw className="h-3 w-3" />
            {t("table.returnedBadge", { count: caseFile.returnCount })}
          </Badge>
        ) : null}
      </div>
      <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
        <CaseStatusActions workspaceId={workspaceId} caseFile={caseFile} canAct={canAct} />
      </div>
    </div>
  );
}
