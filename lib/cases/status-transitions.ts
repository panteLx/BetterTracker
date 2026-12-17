import type { CaseFileStatus } from "@/components/cases/case-board-client";

export type CaseAction =
  | "advance"
  | "queueForPvs"
  | "sendToPvs"
  | "markReturned"
  | "returnToProcessing"
  | "returnToMedizinControlling"
  | "markAwaitingInvoice";

export type PrimaryAction = CaseAction | "assignInvoice";

/**
 * Actions offered for a case file in a given status. Mirrors what the bulk bar
 * offers for a selection of that status; the primary one is the usual next step.
 */
export function nextActionsFor(status: CaseFileStatus): {
  primary: PrimaryAction | null;
  secondary: CaseAction[];
} {
  switch (status) {
    case "needs_processing":
      return { primary: "advance", secondary: [] };
    case "medizin_controlling":
      return { primary: "sendToPvs", secondary: ["returnToProcessing", "queueForPvs"] };
    case "queued_for_pvs":
      return {
        primary: "sendToPvs",
        secondary: ["returnToProcessing", "returnToMedizinControlling"],
      };
    case "sent_to_pvs":
      return { primary: "markAwaitingInvoice", secondary: ["markReturned"] };
    case "awaiting_invoice":
      return { primary: "assignInvoice", secondary: [] };
    case "done":
    default:
      return { primary: null, secondary: [] };
  }
}

/**
 * The action that reverses `action`, or null when no inverse endpoint exists
 * (sending to PVS creates a batch, markReturned bumps the return count).
 */
export function inverseActionFor(action: CaseAction): CaseAction | null {
  switch (action) {
    case "advance":
      return "returnToProcessing";
    case "queueForPvs":
      return "returnToMedizinControlling";
    default:
      return null;
  }
}
