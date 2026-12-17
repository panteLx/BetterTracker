"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Archive,
  ArrowUpDown,
  CheckCircle2,
  Receipt,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileStack,
  ListChecks,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  Stethoscope,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Segmented, type SegmentedItem } from "@/components/ui/segmented";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { StatTile } from "@/components/ui/stat-tile";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CaseStatusActions } from "@/components/cases/case-status-actions";
import { CaseFileSheet } from "@/components/cases/case-file-sheet";
import { BulkActionBar, type BulkActionMode } from "@/components/cases/bulk-action-bar";
import { useCaseFileActions } from "@/components/cases/use-case-file-actions";
import type { CaseAction } from "@/lib/cases/status-transitions";
import {
  DEFAULT_SORT_DIR,
  DEFAULT_SORT_KEY,
  parseBoardFilters,
  serializeBoardFilters,
  type BoardFilters,
} from "@/lib/cases/board-filters";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { fetchJson } from "@/lib/client-fetch";
import { downloadPdfExport } from "@/lib/download-pdf";
import { formatDateShort, formatDateTime } from "@/lib/utils";
import { canWriteTracker as canWriteWorkspace } from "@/lib/auth/permissions";

export type CaseFileStatus =
  | "needs_processing"
  | "medizin_controlling"
  | "queued_for_pvs"
  | "sent_to_pvs"
  | "awaiting_invoice"
  | "done";
export type CaseType = "ambulant" | "stationaer" | "konsil";

export type CaseFile = {
  id: string;
  workspaceId: string;
  patientName: string;
  fileNumber: string;
  dateOfBirth: string | null;
  caseType: CaseType;
  status: CaseFileStatus;
  submissionBatchId: string | null;
  invoiceId: string | null;
  invoiceFileName: string | null;
  commentCount: number;
  lastStatusChangeAt: string;
  returnCount: number;
  lastReturnedAt: string | null;
  isArchived: boolean;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canDelete: boolean;
};

type CaseWorkspace = {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  permission: "owner" | "admin" | "write" | "read";
};

const STATUS_VALUES: CaseFileStatus[] = [
  "needs_processing",
  "medizin_controlling",
  "queued_for_pvs",
  "sent_to_pvs",
  "awaiting_invoice",
  "done",
];
const CASE_TYPE_VALUES: CaseType[] = ["ambulant", "stationaer", "konsil"];
const PDF_EXPORTABLE_STATUSES: CaseFileStatus[] = [
  "queued_for_pvs",
  "sent_to_pvs",
  "awaiting_invoice",
  "done",
];

const BOARD_PARAM_KEYS = [
  "status",
  "caseType",
  "q",
  "submittedFrom",
  "submittedTo",
  "archived",
  "returned",
  "page",
  "sortKey",
  "sortDir",
];

type SortKey = NonNullable<BoardFilters["sortKey"]>;
type SortDir = NonNullable<BoardFilters["sortDir"]>;

function buildQueryString(filters: BoardFilters) {
  const params = new URLSearchParams(serializeBoardFilters(filters));
  params.set("page", String(filters.page ?? 1));
  params.set("sortKey", filters.sortKey ?? DEFAULT_SORT_KEY);
  params.set("sortDir", filters.sortDir ?? DEFAULT_SORT_DIR);
  return params.toString();
}

type FacetCounts<T extends string> = Record<T, number> & { all: number };

type CaseFilesResponse = {
  items: CaseFile[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
  statusCounts: FacetCounts<CaseFileStatus>;
  caseTypeCounts: FacetCounts<CaseType>;
};

function SortableHead({
  active,
  dir,
  label,
  onClick,
  className,
}: {
  active: boolean;
  dir: SortDir;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={onClick}
        className="type-label inline-flex items-center gap-1 uppercase hover:text-foreground"
      >
        {label}
        {active ? (
          dir === "asc" ? (
            <ArrowUp className="h-3.5 w-3.5" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5" />
          )
        ) : (
          <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground/50" />
        )}
      </button>
    </TableHead>
  );
}

export function CaseBoardClient({
  workspaceId,
}: {
  workspaceId: string;
  currentUserId: string;
}) {
  const t = useTranslations("Cases.board");
  const tStatus = useTranslations("Cases.status");
  const tCaseType = useTranslations("Cases.caseType");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  // The URL is the single source of truth for filters, so a reload, a shared
  // link or the back button restores the same view. Only the search box keeps
  // local state, because it is debounced before it reaches the URL.
  const filters = useMemo(() => parseBoardFilters(searchParams), [searchParams]);
  const statusFilter = filters.status ?? "all";
  const caseTypeFilter = filters.caseType ?? "all";
  const showArchived = filters.archived ?? false;
  const returnedOnly = filters.returned ?? false;
  const submittedFrom = filters.submittedFrom ?? "";
  const submittedTo = filters.submittedTo ?? "";
  const sortKey: SortKey = filters.sortKey ?? DEFAULT_SORT_KEY;
  const sortDir: SortDir = filters.sortDir ?? DEFAULT_SORT_DIR;
  const page = filters.page ?? 1;
  const [search, setSearch] = useState(filters.q ?? "");
  const debouncedSearch = useDebouncedValue(search.trim(), 250);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectionSpansAllPages, setSelectionSpansAllPages] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingCaseFile, setEditingCaseFile] = useState<CaseFile | null>(null);

  const workspacesQuery = useQuery({
    queryKey: ["case-workspaces"],
    queryFn: () => fetchJson<{ items: CaseWorkspace[] }>("/api/case-workspaces"),
  });
  const workspace = workspacesQuery.data?.items.find((item) => item.id === workspaceId);
  const canCreate = workspace
    ? canWriteWorkspace(workspace.permission) && workspace.isActive
    : false;

  function openCreateSheet() {
    setEditingCaseFile(null);
    setSheetOpen(true);
  }

  // Lets the Ctrl+K command palette (which lives in the shared cases header,
  // outside this component) trigger case-file creation by navigating here
  // with ?new=case — same idea as the main app's command palette deep-linking
  // into /transactions. Adjusting state during render (rather than in an
  // effect) per https://react.dev/learn/you-might-not-need-an-effect; the
  // actual write is still gated server-side by the create-access guard, so
  // it's fine to open the sheet here before `canCreate` has loaded.
  const newParam = searchParams.get("new");
  const [seenNewParam, setSeenNewParam] = useState(newParam);
  if (newParam !== seenNewParam) {
    setSeenNewParam(newParam);
    if (newParam === "case") {
      openCreateSheet();
    }
  }

  // Deep link from the command palette: ?case=<id> opens that case file's
  // sheet. The list endpoint resolves a pasted id regardless of archive state
  // and filters, so no extra endpoint is needed.
  const caseParam = searchParams.get("case");
  useEffect(() => {
    if (!caseParam) return;
    let cancelled = false;
    queryClient
      .fetchQuery({
        queryKey: ["case-file-deeplink", workspaceId, caseParam],
        queryFn: () =>
          fetchJson<{ items: CaseFile[] }>(
            `/api/case-workspaces/${workspaceId}/case-files?${new URLSearchParams({ q: caseParam })}`
          ),
        staleTime: 0,
      })
      .then((data) => data.items.find((item) => item.id === caseParam) ?? null)
      .catch(() => null)
      .then((match) => {
        if (cancelled) return;
        if (match) {
          setEditingCaseFile(match);
          setSheetOpen(true);
        } else {
          toast.error(t("toast.caseNotFound"));
        }
        const params = new URLSearchParams(window.location.search);
        params.delete("case");
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseParam]);

  useEffect(() => {
    if (newParam === "case") {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("new");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newParam]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const selectionCount = selectedIds.size;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      const dialogOpen = Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));

      if (event.key === "Escape") {
        if (typing || dialogOpen || selectionCount === 0) return;
        clearSelection();
        return;
      }
      if (typing || dialogOpen) return;
      if (event.key === "/") {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (event.key === "n" && canCreate) {
        event.preventDefault();
        openCreateSheet();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [canCreate, selectionCount]);

  function updateFilters(patch: Partial<BoardFilters>) {
    const next: BoardFilters = { ...filters, page: undefined, ...patch };
    // Keep unrelated params (e.g. `new`) and replace only the board's own.
    const params = new URLSearchParams(searchParams.toString());
    for (const key of BOARD_PARAM_KEYS) params.delete(key);
    for (const [key, value] of new URLSearchParams(serializeBoardFilters(next))) {
      params.set(key, value);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (debouncedSearch !== (filters.q ?? "")) {
      updateFilters({ q: debouncedSearch || undefined });
    }
    // Only react to the user's typing, not to URL changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  function dropSelectionForFilterChange() {
    if (selectedIds.size > 0) toast.info(t("toast.selectionCleared"));
    setSelectedIds(new Set());
    setSelectionSpansAllPages(false);
  }

  function handleStatusFilterChange(value: CaseFileStatus | "all") {
    updateFilters({ status: value === "all" ? undefined : value });
    // A wide "select all matching" selection is scoped to one status; once
    // the filter moves off that status the selection's meaning no longer
    // holds, so drop it rather than carry it forward silently.
    dropSelectionForFilterChange();
  }

  function handleCaseTypeFilterChange(value: CaseType | "all") {
    updateFilters({ caseType: value === "all" ? undefined : value });
  }

  function toggleShowArchived() {
    updateFilters({ archived: showArchived ? undefined : true });
    dropSelectionForFilterChange();
  }

  function toggleReturnedOnly() {
    updateFilters({ returned: returnedOnly ? undefined : true });
  }

  function handleSearchChange(value: string) {
    setSearch(value);
  }

  function handleSubmittedFromChange(value: string) {
    updateFilters({ submittedFrom: value || undefined });
  }

  function handleSubmittedToChange(value: string) {
    updateFilters({ submittedTo: value || undefined });
  }

  function clearSubmittedRange() {
    updateFilters({ submittedFrom: undefined, submittedTo: undefined });
  }

  function resetFilters() {
    setSearch("");
    updateFilters({
      status: undefined,
      caseType: undefined,
      q: undefined,
      submittedFrom: undefined,
      submittedTo: undefined,
      returned: undefined,
    });
    dropSelectionForFilterChange();
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      updateFilters({ sortKey: key, sortDir: sortDir === "asc" ? "desc" : "asc" });
    } else {
      updateFilters({ sortKey: key, sortDir: "asc" });
    }
  }

  function setPage(next: number) {
    updateFilters({ page: next > 1 ? next : undefined });
  }

  const hasActiveFilters = Boolean(
    filters.status ||
      filters.caseType ||
      filters.q ||
      filters.submittedFrom ||
      filters.submittedTo ||
      filters.returned
  );

  const caseFilesQuery = useQuery({
    queryKey: ["case-files", workspaceId, filters],
    queryFn: () =>
      fetchJson<CaseFilesResponse>(
        `/api/case-workspaces/${workspaceId}/case-files?${buildQueryString(filters)}`
      ),
  });
  const caseFiles = useMemo(() => caseFilesQuery.data?.items || [], [caseFilesQuery.data]);
  const totalCount = caseFilesQuery.data?.totalCount ?? 0;
  const pageSize = caseFilesQuery.data?.pageSize ?? 1;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const emptyStatusCounts = useMemo(
    () =>
      ({ all: 0, ...Object.fromEntries(STATUS_VALUES.map((value) => [value, 0])) }) as FacetCounts<CaseFileStatus>,
    []
  );
  const emptyCaseTypeCounts = useMemo(
    () =>
      ({ all: 0, ...Object.fromEntries(CASE_TYPE_VALUES.map((value) => [value, 0])) }) as FacetCounts<CaseType>,
    []
  );
  const statusCounts = caseFilesQuery.data?.statusCounts ?? emptyStatusCounts;
  const caseTypeCounts = caseFilesQuery.data?.caseTypeCounts ?? emptyCaseTypeCounts;

  // "Select all" still targets the workflow-actionable rows (advance/queue/
  // send/etc.) — "done" rows are still selectable individually (for PDF
  // export below), just not swept in by the header checkbox.
  const eligibleIds = useMemo(
    () =>
      caseFiles
        .filter((item) => canCreate && !showArchived && item.status !== "done")
        .map((item) => item.id),
    [caseFiles, canCreate, showArchived]
  );

  const selectedCaseFiles = useMemo(
    () => caseFiles.filter((item) => selectedIds.has(item.id)),
    [caseFiles, selectedIds]
  );

  const selectedExportableCaseFiles = useMemo(
    () => selectedCaseFiles.filter((item) => PDF_EXPORTABLE_STATUSES.includes(item.status)),
    [selectedCaseFiles]
  );

  // A wide selection ("all N matching") only ever holds ids for the single
  // active status filter, so bulk mode/exportability can be read straight
  // off that filter instead of per-row lookups — which only exist for
  // whichever page happens to be loaded.
  const exportableCount = selectionSpansAllPages
    ? statusFilter !== "all" && PDF_EXPORTABLE_STATUSES.includes(statusFilter)
      ? selectedIds.size
      : 0
    : selectedExportableCaseFiles.length;

  const bulkMode: BulkActionMode | null = useMemo(() => {
    if (selectedIds.size === 0) return null;
    if (selectionSpansAllPages) {
      if (statusFilter === "needs_processing") return "advance";
      if (statusFilter === "medizin_controlling") return "medizinControlling";
      if (statusFilter === "queued_for_pvs") return "queuedForPvs";
      if (statusFilter === "sent_to_pvs") return "sentToPvs";
      if (statusFilter === "awaiting_invoice") return "awaitingInvoice";
      return "mixed";
    }
    const statuses = new Set(selectedCaseFiles.map((item) => item.status));
    if (statuses.size > 1) return "mixed";
    const status = selectedCaseFiles[0]?.status;
    if (status === "needs_processing") return "advance";
    if (status === "medizin_controlling") return "medizinControlling";
    if (status === "queued_for_pvs") return "queuedForPvs";
    if (status === "sent_to_pvs") return "sentToPvs";
    if (status === "awaiting_invoice") return "awaitingInvoice";
    return "mixed";
  }, [selectedIds, selectionSpansAllPages, statusFilter, selectedCaseFiles]);

  function clearSelection() {
    setSelectedIds(new Set());
    setSelectionSpansAllPages(false);
  }

  const { run: runCaseAction, isPending: bulkActionPending } = useCaseFileActions(workspaceId);
  function runBulk(action: CaseAction) {
    runCaseAction(action, [...selectedIds], { clearSelection });
  }

  const selectAllMatchingMutation = useMutation({
    mutationFn: () => {
      const params = new URLSearchParams(
        serializeBoardFilters({ ...filters, page: undefined, sortKey: undefined, sortDir: undefined })
      );
      return fetchJson<{ ids: string[] }>(
        `/api/case-workspaces/${workspaceId}/case-files/ids?${params.toString()}`
      );
    },
    onSuccess: (data) => {
      setSelectedIds(new Set(data.ids));
      setSelectionSpansAllPages(true);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t("toast.selectAllFailed"));
    },
  });

  const exportPdfMutation = useMutation({
    mutationFn: (caseFileIds: string[]) =>
      downloadPdfExport(
        `/api/case-workspaces/${workspaceId}/case-files/pdf`,
        { caseFileIds },
        "Ausgewaehlte_Akten.pdf"
      ),
    onSuccess: () => {
      setSelectedIds(new Set());
      setSelectionSpansAllPages(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t("toast.exportFailed"));
    },
  });

  function withCount(label: string, count: number) {
    return (
      <>
        {label}
        <span className="text-[10px] tabular-nums text-muted-foreground/70">{count}</span>
      </>
    );
  }

  const statusFilterItems: SegmentedItem<CaseFileStatus | "all">[] = [
    { value: "all", label: withCount(tStatus("all"), statusCounts.all) },
    ...STATUS_VALUES.map((value) => ({
      value,
      label: withCount(tStatus(value), statusCounts[value]),
    })),
  ];

  const caseTypeFilterItems: SegmentedItem<CaseType | "all">[] = [
    { value: "all", label: withCount(tCaseType("all"), caseTypeCounts.all) },
    ...CASE_TYPE_VALUES.map((value) => ({
      value,
      label: withCount(tCaseType(value), caseTypeCounts[value]),
    })),
  ];

  const allEligibleSelected = eligibleIds.length > 0 && eligibleIds.every((id) => selectedIds.has(id));
  // Bulk actions need every row to share one status, so the cross-page
  // shortcut only makes sense once the board is already filtered down to a
  // single status — offering it under "all" would silently mix statuses.
  const canOfferSelectAllMatching =
    canCreate &&
    !showArchived &&
    statusFilter !== "all" &&
    allEligibleSelected &&
    !selectionSpansAllPages &&
    totalCount > eligibleIds.length;

  function toggleSelectAll() {
    setSelectedIds(allEligibleSelected ? new Set() : new Set(eligibleIds));
    setSelectionSpansAllPages(false);
  }

  function openRow(caseFile: CaseFile) {
    setEditingCaseFile(caseFile);
    setSheetOpen(true);
  }

  // Row keyboard navigation. Ignored when the key comes from a control inside
  // the row (checkbox, action buttons) so those keep their own behaviour.
  function handleRowKeyDown(event: React.KeyboardEvent<HTMLTableRowElement>, caseFile: CaseFile) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const sibling =
        event.key === "ArrowDown"
          ? event.currentTarget.nextElementSibling
          : event.currentTarget.previousElementSibling;
      (sibling as HTMLElement | null)?.focus();
    } else if (event.key === "Enter") {
      event.preventDefault();
      openRow(caseFile);
    } else if (event.key === " " && canCreate && !showArchived) {
      event.preventDefault();
      toggleRow(caseFile.id);
    }
  }

  function toggleRow(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {workspace?.name ?? ""}
            </h1>
            {workspace && !workspace.isActive ? (
              <Badge variant="outline">{t("archivedBadge")}</Badge>
            ) : null}
          </div>
          {workspace?.description ? (
            <p className="mt-1 text-sm text-muted-foreground">{workspace.description}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {canCreate ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    shape="pill"
                    onClick={openCreateSheet}
                    className="hidden md:inline-flex"
                  >
                    <Plus className="h-4 w-4" />
                    {t("newCaseFile")}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {t("newCaseFileShortcut")} <kbd className="font-mono">N</kbd>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
        <StatTile
          label={t("stats.total")}
          tone="inverse"
          icon={FileStack}
          value={statusCounts.all}
          className="col-span-2 lg:col-span-3 xl:col-span-1 xl:row-span-2 xl:[&>div:nth-child(2)]:text-5xl"
        />
        <StatTile label={tStatus("needs_processing")} icon={Clock} value={statusCounts.needs_processing} />
        <StatTile
          label={tStatus("medizin_controlling")}
          icon={Stethoscope}
          value={statusCounts.medizin_controlling}
        />
        <StatTile label={tStatus("queued_for_pvs")} icon={ListChecks} value={statusCounts.queued_for_pvs} />
        <StatTile label={tStatus("sent_to_pvs")} icon={Send} value={statusCounts.sent_to_pvs} />
        <StatTile
          label={tStatus("awaiting_invoice")}
          icon={Receipt}
          value={statusCounts.awaiting_invoice}
        />
        <StatTile label={tStatus("done")} icon={CheckCircle2} value={statusCounts.done} />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") event.currentTarget.blur();
              }}
              placeholder={t("searchPlaceholder")}
              className="pl-9 pr-9"
            />
            {search ? null : (
              <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground md:block">
                /
              </kbd>
            )}
          </div>
          <div className="flex min-w-56 items-center gap-1.5 sm:flex-none">
            <DatePicker
              className="min-w-0 flex-1 sm:w-44 sm:flex-none"
              value={submittedFrom}
              onChange={handleSubmittedFromChange}
              placeholder={t("submittedFromPlaceholder")}
              aria-label={t("submittedFromAriaLabel")}
            />
            <span className="text-muted-foreground">–</span>
            <DatePicker
              className="min-w-0 flex-1 sm:w-44 sm:flex-none"
              value={submittedTo}
              onChange={handleSubmittedToChange}
              placeholder={t("submittedToPlaceholder")}
              aria-label={t("submittedToAriaLabel")}
            />
            {submittedFrom || submittedTo ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("clearSubmittedRange")}
                onClick={clearSubmittedRange}
              >
                <X className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={returnedOnly ? "soft" : "outline"}
              shape="pill"
              aria-pressed={returnedOnly}
              onClick={toggleReturnedOnly}
            >
              <RotateCcw className="h-4 w-4" />
              {t("returnedOnlyToggle")}
            </Button>
            {canCreate ? (
              <Button
                type="button"
                variant={showArchived ? "soft" : "outline"}
                shape="pill"
                aria-pressed={showArchived}
                onClick={toggleShowArchived}
              >
                <Archive className="h-4 w-4" />
                {t("archivedToggle")}
              </Button>
            ) : null}
          </div>
        </div>
        <Segmented
          label={t("statusFilterLabel")}
          items={statusFilterItems}
          value={statusFilter}
          onValueChange={handleStatusFilterChange}
          size="sm"
        />
        <Segmented
          label={t("caseTypeFilterLabel")}
          items={caseTypeFilterItems}
          value={caseTypeFilter}
          onValueChange={handleCaseTypeFilterChange}
          size="sm"
        />
      </div>

      {canOfferSelectAllMatching ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            {t("selectAllBanner.pageSelected", { count: eligibleIds.length })}
          </span>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            disabled={selectAllMatchingMutation.isPending}
            onClick={() => selectAllMatchingMutation.mutate()}
          >
            {selectAllMatchingMutation.isPending
              ? t("selectAllBanner.loading")
              : t("selectAllBanner.selectAll", { count: totalCount })}
          </Button>
        </div>
      ) : null}

      {!caseFilesQuery.isLoading && caseFiles.length === 0 && (hasActiveFilters || page > 1) ? (
        <EmptyState
          icon={Search}
          title={t("noMatches.title")}
          description={t("noMatches.description")}
          action={
            <Button variant="outline" onClick={resetFilters}>
              <X className="h-4 w-4" />
              {t("noMatches.reset")}
            </Button>
          }
        />
      ) : !caseFilesQuery.isLoading && caseFiles.length === 0 ? (
        <EmptyState
          icon={FileStack}
          title={showArchived ? t("archivedEmpty.title") : t("empty.title")}
          description={showArchived ? t("archivedEmpty.description") : t("empty.description")}
          action={
            !showArchived && canCreate ? (
              <Button onClick={openCreateSheet}>
                <Plus className="h-4 w-4" />
                {t("newCaseFile")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                {canCreate && !showArchived ? (
                  <Checkbox
                    checked={allEligibleSelected}
                    onCheckedChange={toggleSelectAll}
                    disabled={eligibleIds.length === 0}
                    aria-label={t("selectAllAria")}
                  />
                ) : null}
              </TableHead>
              <SortableHead
                active={sortKey === "patientName"}
                dir={sortDir}
                label={t("table.patientName")}
                onClick={() => toggleSort("patientName")}
              />
              <SortableHead
                active={sortKey === "fileNumber"}
                dir={sortDir}
                label={t("table.fileNumber")}
                onClick={() => toggleSort("fileNumber")}
              />
              <SortableHead
                active={sortKey === "dateOfBirth"}
                dir={sortDir}
                label={t("table.dateOfBirth")}
                onClick={() => toggleSort("dateOfBirth")}
              />
              <TableHead>{t("table.caseType")}</TableHead>
              <SortableHead
                active={sortKey === "status"}
                dir={sortDir}
                label={t("table.status")}
                onClick={() => toggleSort("status")}
              />
              <SortableHead
                active={sortKey === "lastStatusChangeAt"}
                dir={sortDir}
                label={t("table.lastStatusChangeAt")}
                onClick={() => toggleSort("lastStatusChangeAt")}
              />
              <SortableHead
                active={sortKey === "createdAt"}
                dir={sortDir}
                label={t("table.addedOn")}
                className="hidden 2xl:table-cell"
                onClick={() => toggleSort("createdAt")}
              />
              <TableHead>{t("table.comments")}</TableHead>
              <TableHead className="sticky right-0 bg-background">
                <span className="sr-only">{t("table.actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {caseFiles.map((caseFile) => (
              <TableRow
                key={caseFile.id}
                className="cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                tabIndex={0}
                onClick={() => openRow(caseFile)}
                onKeyDown={(event) => handleRowKeyDown(event, caseFile)}
              >
                <TableCell onClick={(event) => event.stopPropagation()}>
                  {canCreate && !showArchived ? (
                    <Checkbox
                      checked={selectedIds.has(caseFile.id)}
                      onCheckedChange={() => toggleRow(caseFile.id)}
                      aria-label={t("selectRowAria", { name: caseFile.patientName })}
                    />
                  ) : null}
                </TableCell>
                <TableCell className="font-medium">{caseFile.patientName}</TableCell>
                <TableCell>{caseFile.fileNumber}</TableCell>
                <TableCell>
                  {caseFile.dateOfBirth ? formatDateShort(caseFile.dateOfBirth, locale) : "–"}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{tCaseType(caseFile.caseType)}</Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline">{tStatus(caseFile.status)}</Badge>
                    {caseFile.returnCount > 0 ? (
                      <Badge
                        variant="warning"
                        className="gap-1"
                        title={
                          caseFile.lastReturnedAt
                            ? formatDateTime(caseFile.lastReturnedAt, locale)
                            : undefined
                        }
                      >
                        <RotateCcw className="h-3 w-3" />
                        {t("table.returnedBadge", { count: caseFile.returnCount })}
                      </Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell
                  className="whitespace-nowrap text-xs text-muted-foreground"
                  title={formatDateTime(caseFile.lastStatusChangeAt, locale)}
                >
                  {new Date(caseFile.lastStatusChangeAt).toLocaleDateString(locale, {
                    dateStyle: "medium",
                  })}
                </TableCell>
                <TableCell
                  className="hidden whitespace-nowrap text-xs text-muted-foreground 2xl:table-cell"
                  title={formatDateTime(caseFile.createdAt, locale)}
                >
                  {new Date(caseFile.createdAt).toLocaleDateString(locale, { dateStyle: "medium" })}
                </TableCell>
                <TableCell>
                  {caseFile.commentCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {caseFile.commentCount}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="sticky right-0 bg-background text-right shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.08)]">
                  <CaseStatusActions workspaceId={workspaceId} caseFile={caseFile} canAct={canCreate} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {caseFiles.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
          <span className="font-subtext text-xs text-muted-foreground">
            {t("pagination.summary", { count: totalCount })}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {t("pagination.pageOf", { page, totalPages })}
            </span>
            <Button
              variant="outline"
              size="sm"
              shape="pill"
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1 || caseFilesQuery.isFetching}
            >
              <ChevronLeft className="h-4 w-4" />
              {t("pagination.back")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              shape="pill"
              onClick={() => setPage(page < totalPages ? page + 1 : page)}
              disabled={page >= totalPages || caseFilesQuery.isFetching}
            >
              {t("pagination.next")}
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : null}

      <BulkActionBar
        workspaceId={workspaceId}
        selectedCount={selectedIds.size}
        mode={bulkMode}
        isPending={bulkActionPending}
        onClear={() => {
          setSelectedIds(new Set());
          setSelectionSpansAllPages(false);
        }}
        onAdvance={() => runBulk("advance")}
        onQueueForPvs={() => runBulk("queueForPvs")}
        onSendToPvs={() => runBulk("sendToPvs")}
        onMarkReturned={() => runBulk("markReturned")}
        onReturnToProcessing={() => runBulk("returnToProcessing")}
        onReturnToMedizinControlling={() => runBulk("returnToMedizinControlling")}
        onMarkAwaitingInvoice={() => runBulk("markAwaitingInvoice")}
        onReturnToSentToPvs={() => runBulk("returnToSentToPvs")}
        exportableCount={exportableCount}
        isExporting={exportPdfMutation.isPending}
        onExportPdf={() =>
          exportPdfMutation.mutate(
            selectionSpansAllPages ? [...selectedIds] : selectedExportableCaseFiles.map((item) => item.id)
          )
        }
      />

      <CaseFileSheet
        workspaceId={workspaceId}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        caseFile={editingCaseFile}
      />
    </div>
  );
}
