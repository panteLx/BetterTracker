"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRightCircle,
  Clock,
  FileDown,
  Receipt,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export type BulkActionMode =
  | "advance"
  | "medizinControlling"
  | "queuedForPvs"
  | "sentToPvs"
  | "awaitingInvoice"
  | "mixed";

type BulkActionBarProps = {
  workspaceId: string;
  selectedCount: number;
  mode: BulkActionMode | null;
  isPending: boolean;
  onClear: () => void;
  onAdvance: () => void;
  onQueueForPvs: () => void;
  onSendToPvs: () => void;
  onMarkReturned: () => void;
  onReturnToProcessing: () => void;
  onReturnToMedizinControlling: () => void;
  onMarkAwaitingInvoice: () => void;
  onReturnToSentToPvs: () => void;
  /** Count of the selection eligible for the manual PDF export (0 hides the button). */
  exportableCount?: number;
  isExporting?: boolean;
  onExportPdf?: () => void;
};

export function BulkActionBar({
  workspaceId,
  selectedCount,
  mode,
  isPending,
  onClear,
  onAdvance,
  onQueueForPvs,
  onSendToPvs,
  onMarkReturned,
  onReturnToProcessing,
  onReturnToMedizinControlling,
  onMarkAwaitingInvoice,
  onReturnToSentToPvs,
  exportableCount = 0,
  isExporting = false,
  onExportPdf,
}: BulkActionBarProps) {
  const t = useTranslations("Cases.board.bulkBar");

  if (selectedCount === 0) {
    return null;
  }

  return (
    <div className="sticky bottom-20 z-20 md:bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-lg">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{t("selectedCount", { count: selectedCount })}</span>
        {mode === "mixed" ? (
          <span className="text-xs text-muted-foreground">{t("mixedHint")}</span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onClear} disabled={isPending}>
          <X className="h-4 w-4" />
          {t("clear")}
        </Button>
        {exportableCount > 0 && onExportPdf ? (
          <Button variant="outline" size="sm" onClick={onExportPdf} disabled={isExporting}>
            <FileDown className="h-4 w-4" />
            {isExporting ? t("exportingPdf") : t("exportPdf", { count: exportableCount })}
          </Button>
        ) : null}
        {mode === "advance" ? (
          <Button size="sm" onClick={onAdvance} disabled={isPending}>
            <ArrowRightCircle className="h-4 w-4" />
            {isPending ? t("advancing") : t("advanceToMedizinControlling")}
          </Button>
        ) : null}
        {mode === "medizinControlling" ? (
          <>
            <Button variant="outline" size="sm" onClick={onReturnToProcessing} disabled={isPending}>
              <RotateCcw className="h-4 w-4" />
              {isPending ? t("markingReturned") : t("returnToProcessing")}
            </Button>
            <Button variant="outline" size="sm" onClick={onSendToPvs} disabled={isPending}>
              <Send className="h-4 w-4" />
              {isPending ? t("sending") : t("sendToPvs")}
            </Button>
            <Button size="sm" onClick={onQueueForPvs} disabled={isPending}>
              <Clock className="h-4 w-4" />
              {isPending ? t("queuing") : t("queueForPvs")}
            </Button>
          </>
        ) : null}
        {mode === "queuedForPvs" ? (
          <>
            <Button variant="outline" size="sm" onClick={onReturnToProcessing} disabled={isPending}>
              <RotateCcw className="h-4 w-4" />
              {isPending ? t("markingReturned") : t("returnToProcessing")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onReturnToMedizinControlling}
              disabled={isPending}
            >
              <RotateCcw className="h-4 w-4" />
              {isPending ? t("returningToMedizinControlling") : t("returnToMedizinControlling")}
            </Button>
            <Button size="sm" onClick={onSendToPvs} disabled={isPending}>
              <Send className="h-4 w-4" />
              {isPending ? t("sending") : t("sendToPvs")}
            </Button>
          </>
        ) : null}
        {mode === "sentToPvs" ? (
          <>
            <Button variant="outline" size="sm" onClick={onMarkReturned} disabled={isPending}>
              <RotateCcw className="h-4 w-4" />
              {isPending ? t("markingReturned") : t("markReturned")}
            </Button>
            <Button size="sm" onClick={onMarkAwaitingInvoice} disabled={isPending}>
              <Receipt className="h-4 w-4" />
              {isPending ? t("markingAwaitingInvoice") : t("markAwaitingInvoice")}
            </Button>
          </>
        ) : null}
        {mode === "awaitingInvoice" ? (
          <>
            <Button variant="outline" size="sm" onClick={onReturnToSentToPvs} disabled={isPending}>
              <RotateCcw className="h-4 w-4" />
              {isPending ? t("returningToSentToPvs") : t("returnToSentToPvs")}
            </Button>
            <Button size="sm" asChild>
              <Link href={`/cases/${workspaceId}/submissions?tab=invoices`}>
                <Receipt className="h-4 w-4" />
                {t("assignInvoice")}
              </Link>
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
