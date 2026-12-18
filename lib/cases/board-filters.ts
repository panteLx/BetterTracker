import type {
  CaseFileSortDir,
  CaseFileSortKey,
  CaseFileStatus,
  CaseType,
} from "@/lib/services/case-file-service";

/**
 * Board filter state, shared by the server page (prefetch) and the client
 * board (URL search params). Pure on purpose: no database imports, so it can
 * be used from client components. Only values that differ from the defaults
 * are set, which keeps URLs and react-query keys minimal and stable.
 */
export type BoardFilters = {
  status?: CaseFileStatus;
  caseType?: CaseType;
  q?: string;
  submittedFrom?: string;
  submittedTo?: string;
  archived?: boolean;
  returned?: boolean;
  page?: number;
  sortKey?: CaseFileSortKey;
  sortDir?: CaseFileSortDir;
};

export const DEFAULT_SORT_KEY: CaseFileSortKey = "lastStatusChangeAt";
export const DEFAULT_SORT_DIR: CaseFileSortDir = "desc";

const STATUS_VALUES: CaseFileStatus[] = [
  "needs_processing",
  "medizin_controlling",
  "queued_for_pvs",
  "sent_to_pvs",
  "awaiting_invoice",
  "done",
];
const CASE_TYPE_VALUES: CaseType[] = ["ambulant", "stationaer", "konsil"];
const SORT_KEYS: CaseFileSortKey[] = [
  "createdAt",
  "patientName",
  "fileNumber",
  "dateOfBirth",
  "status",
  "lastStatusChangeAt",
];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function validDate(value: string | null): string | undefined {
  if (!value || !ISO_DATE.test(value)) return undefined;
  return Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()) ? undefined : value;
}

export function parseBoardFilters(params: { get(name: string): string | null }): BoardFilters {
  const filters: BoardFilters = {};

  const status = oneOf(params.get("status"), STATUS_VALUES);
  if (status) filters.status = status;
  const caseType = oneOf(params.get("caseType"), CASE_TYPE_VALUES);
  if (caseType) filters.caseType = caseType;
  const q = params.get("q")?.trim();
  if (q) filters.q = q;
  const submittedFrom = validDate(params.get("submittedFrom"));
  if (submittedFrom) filters.submittedFrom = submittedFrom;
  const submittedTo = validDate(params.get("submittedTo"));
  if (submittedTo) filters.submittedTo = submittedTo;
  if (params.get("archived") === "true") filters.archived = true;
  if (params.get("returned") === "true") filters.returned = true;

  const pageRaw = params.get("page");
  const page = pageRaw && /^\d+$/.test(pageRaw) ? Number(pageRaw) : 0;
  if (Number.isSafeInteger(page) && page > 1) filters.page = page;

  const sortKey = oneOf(params.get("sortKey"), SORT_KEYS);
  const sortDir = oneOf(params.get("sortDir"), ["asc", "desc"] as const);
  const effectiveKey = sortKey ?? DEFAULT_SORT_KEY;
  const effectiveDir = sortDir ?? DEFAULT_SORT_DIR;
  if (effectiveKey !== DEFAULT_SORT_KEY) filters.sortKey = effectiveKey;
  if (effectiveKey !== DEFAULT_SORT_KEY || effectiveDir !== DEFAULT_SORT_DIR) {
    filters.sortDir = effectiveDir;
  }

  return filters;
}

/** Query string (without "?") containing only non-default values. */
export function serializeBoardFilters(filters: BoardFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.caseType) params.set("caseType", filters.caseType);
  if (filters.q) params.set("q", filters.q);
  if (filters.submittedFrom) params.set("submittedFrom", filters.submittedFrom);
  if (filters.submittedTo) params.set("submittedTo", filters.submittedTo);
  if (filters.archived) params.set("archived", "true");
  if (filters.returned) params.set("returned", "true");
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.sortKey) params.set("sortKey", filters.sortKey);
  if (filters.sortDir) params.set("sortDir", filters.sortDir);
  return params.toString();
}
