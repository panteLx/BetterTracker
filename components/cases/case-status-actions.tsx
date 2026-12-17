"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRightCircle,
  Clock,
  MoreHorizontal,
  Receipt,
  RotateCcw,
  Send,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CaseFile } from "@/components/cases/case-board-client";
import { useCaseFileActions } from "@/components/cases/use-case-file-actions";
import { nextActionsFor, type CaseAction } from "@/lib/cases/status-transitions";

const ACTION_META: Record<CaseAction, { icon: LucideIcon; labelKey: string }> = {
  advance: { icon: ArrowRightCircle, labelKey: "advanceToMedizinControlling" },
  queueForPvs: { icon: Clock, labelKey: "queueForPvs" },
  sendToPvs: { icon: Send, labelKey: "sendToPvs" },
  markReturned: { icon: RotateCcw, labelKey: "markReturned" },
  returnToProcessing: { icon: RotateCcw, labelKey: "returnToProcessing" },
  returnToMedizinControlling: { icon: RotateCcw, labelKey: "returnToMedizinControlling" },
  markAwaitingInvoice: { icon: Receipt, labelKey: "markAwaitingInvoice" },
  returnToSentToPvs: { icon: RotateCcw, labelKey: "returnToSentToPvs" },
};

type CaseStatusActionsProps = {
  workspaceId: string;
  caseFile: CaseFile;
  canAct: boolean;
  size?: "sm" | "default";
  /** Called after a successful action (the sheet closes itself here). */
  onDone?: () => void;
};

/** Primary next-step button plus a "more" menu, for board rows and the sheet. */
export function CaseStatusActions({
  workspaceId,
  caseFile,
  canAct,
  size = "sm",
  onDone,
}: CaseStatusActionsProps) {
  const t = useTranslations("Cases.board.bulkBar");
  const { run, isPending } = useCaseFileActions(workspaceId);

  if (!canAct || caseFile.isArchived) return null;
  const { primary, secondary } = nextActionsFor(caseFile.status);
  if (!primary && secondary.length === 0) return null;

  const ids = [caseFile.id];
  const options = { onSuccess: onDone };

  return (
    // Rows open the sheet on click; React bubbles events from portals too, so
    // stop them here for the button and the dropdown menu alike.
    <div
      className="flex items-center justify-end gap-1"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {primary === "assignInvoice" ? (
        <Button size={size} asChild>
          <Link href={`/cases/${workspaceId}/submissions?tab=invoices`}>
            <Receipt className="h-4 w-4" />
            {t("assignInvoice")}
          </Link>
        </Button>
      ) : primary ? (
        <Button
          type="button"
          size={size}
          className="whitespace-nowrap"
          disabled={isPending}
          onClick={() => run(primary, ids, options)}
        >
          {(() => {
            const Icon = ACTION_META[primary].icon;
            return <Icon className="h-4 w-4" />;
          })()}
          {size === "sm" && primary === "advance"
            ? t("advanceShort")
            : t(ACTION_META[primary].labelKey)}
        </Button>
      ) : null}
      {secondary.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size={size === "sm" ? "icon-sm" : "icon"}
              disabled={isPending}
              aria-label={t("moreActions")}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {secondary.map((action) => {
              const Icon = ACTION_META[action].icon;
              return (
                <DropdownMenuItem key={action} onSelect={() => run(action, ids, options)}>
                  <Icon className="h-4 w-4" />
                  {t(ACTION_META[action].labelKey)}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}
