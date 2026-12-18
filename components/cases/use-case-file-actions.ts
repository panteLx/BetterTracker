"use client";

import { useCallback, useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { fetchJson } from "@/lib/client-fetch";
import { inverseActionFor, type CaseAction } from "@/lib/cases/status-transitions";

const ENDPOINTS: Record<CaseAction, string> = {
  advance: "case-files/send-to-medizin-controlling",
  queueForPvs: "case-files/mark-queued-for-pvs",
  sendToPvs: "batches",
  markReturned: "case-files/mark-returned",
  returnToProcessing: "case-files/return-to-processing",
  returnToMedizinControlling: "case-files/return-to-medizin-controlling",
  markAwaitingInvoice: "case-files/mark-awaiting-invoice",
  returnToSentToPvs: "case-files/return-to-sent-to-pvs",
};

const SUCCESS_KEYS: Record<CaseAction, string> = {
  advance: "advanced",
  queueForPvs: "queuedForPvs",
  sendToPvs: "sentToPvs",
  markReturned: "markedReturned",
  returnToProcessing: "markedReturned",
  returnToMedizinControlling: "returnedToMedizinControlling",
  markAwaitingInvoice: "markedAwaitingInvoice",
  returnToSentToPvs: "returnedToSentToPvs",
};

const FAILURE_KEYS: Record<CaseAction, string> = {
  advance: "advanceFailed",
  queueForPvs: "queuedForPvsFailed",
  sendToPvs: "sentToPvsFailed",
  markReturned: "markReturnedFailed",
  returnToProcessing: "markReturnedFailed",
  returnToMedizinControlling: "returnToMedizinControllingFailed",
  markAwaitingInvoice: "markAwaitingInvoiceFailed",
  returnToSentToPvs: "returnToSentToPvsFailed",
};

export type RunCaseActionOptions = {
  /** Called after a successful action (e.g. to clear the board selection). */
  clearSelection?: () => void;
  /** Called after a successful action, e.g. to close the case file sheet. */
  onSuccess?: () => void;
  /** Suppress the undo button (used for the undo call itself). */
  silent?: boolean;
};

type Variables = {
  action: CaseAction;
  caseFileIds: string[];
  options?: RunCaseActionOptions;
};

/**
 * Owns every case file status mutation so board rows, the case file sheet and
 * the bulk bar share endpoints, toasts and undo. While one action runs, further
 * `run` calls are ignored (double clicks, double undo).
 */
export function useCaseFileActions(workspaceId: string) {
  const t = useTranslations("Cases.board");
  const queryClient = useQueryClient();
  const busyRef = useRef(false);
  const runRef = useRef<(action: CaseAction, ids: string[], options?: RunCaseActionOptions) => void>(
    () => {}
  );

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["case-files", workspaceId] });
    queryClient.invalidateQueries({ queryKey: ["case-file-status-history"] });
  }, [queryClient, workspaceId]);

  const mutation = useMutation({
    mutationFn: ({ action, caseFileIds }: Variables) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/${ENDPOINTS[action]}`, {
        method: "POST",
        body: JSON.stringify({ caseFileIds }),
      }),
    onSuccess: (_data, { action, caseFileIds, options }) => {
      invalidate();
      options?.clearSelection?.();
      options?.onSuccess?.();
      const inverse = options?.silent ? null : inverseActionFor(action);
      const message = t(`toast.${SUCCESS_KEYS[action]}`);
      if (inverse) {
        toast.success(message, {
          action: {
            label: t("toast.undo"),
            onClick: () => runRef.current(inverse, caseFileIds, { silent: true }),
          },
        });
      } else {
        toast.success(message);
      }
    },
    onError: (error, { action }) => {
      toast.error(error instanceof Error ? error.message : t(`toast.${FAILURE_KEYS[action]}`));
      // Another user may have moved these files meanwhile: show the real state.
      invalidate();
    },
    onSettled: () => {
      busyRef.current = false;
    },
  });

  const { mutate } = mutation;
  const run = useCallback(
    (action: CaseAction, caseFileIds: string[], options?: RunCaseActionOptions) => {
      if (busyRef.current || caseFileIds.length === 0) return;
      busyRef.current = true;
      mutate({ action, caseFileIds, options });
    },
    [mutate]
  );
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  return { run, isPending: mutation.isPending };
}
