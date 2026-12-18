"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FolderClock,
  MoreHorizontal,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SectionCard } from "@/components/ui/section-card";
import { fetchJson } from "@/lib/client-fetch";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { formatDayLabel, formatTimeShort, groupByDate } from "@/lib/utils";
import { canManageTracker as canManageWorkspace } from "@/lib/auth/permissions";
import type { CaseFileStatus, CaseType } from "@/components/cases/case-board-client";

type PvsSubmissionBatch = {
  id: string;
  workspaceId: string;
  submittedOn: string;
  createdAt: string;
  isHidden: boolean;
  caseTypeCounts: Record<CaseType, number>;
  previewNames?: string[];
};

type CaseWorkspace = {
  id: string;
  name: string;
  description?: string | null;
  permission: "owner" | "admin" | "write" | "read";
};

type BatchCaseFile = {
  id: string;
  patientName: string;
  fileNumber: string;
  dateOfBirth: string | null;
  caseType: CaseType;
  status: CaseFileStatus;
};

type BatchDetail = {
  batch: PvsSubmissionBatch;
  groupedByCaseType: Record<CaseType, BatchCaseFile[]>;
};

const CASE_TYPE_VALUES: CaseType[] = ["ambulant", "stationaer", "konsil"];

function BatchRow({
  workspaceId,
  batch,
  canHide,
}: {
  workspaceId: string;
  batch: PvsSubmissionBatch;
  canHide: boolean;
}) {
  const t = useTranslations("Cases.batches");
  const tStatus = useTranslations("Cases.status");
  const tCaseType = useTranslations("Cases.caseType");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [confirmHide, setConfirmHide] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["batch-detail", workspaceId, batch.id],
    queryFn: () => fetchJson<BatchDetail>(`/api/case-workspaces/${workspaceId}/batches/${batch.id}`),
    enabled: expanded,
  });

  const setHiddenMutation = useMutation({
    mutationFn: (isHidden: boolean) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/batches/${batch.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isHidden }),
      }),
    onSuccess: (_data, isHidden) => {
      queryClient.invalidateQueries({ queryKey: ["pvs-batches", workspaceId] });
      toast.success(isHidden ? t("toast.hidden") : t("toast.unhidden"));
    },
    onError: (error, isHidden) => {
      toast.error(
        error instanceof Error ? error.message : isHidden ? t("toast.hideFailed") : t("toast.unhideFailed")
      );
    },
  });

  const totalCount = Object.values(batch.caseTypeCounts).reduce((sum, count) => sum + count, 0);

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex items-center gap-1.5 pr-2">
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
        >
          {expanded ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{formatTimeShort(batch.createdAt, locale)}</p>
            <p className="text-xs text-muted-foreground">
              {t("patientCount", { count: totalCount })}
            </p>
            {batch.previewNames && batch.previewNames.length > 0 ? (
              <p className="truncate text-xs text-muted-foreground">
                {batch.previewNames.join(", ")}
                {totalCount > batch.previewNames.length ? ` +${totalCount - batch.previewNames.length}` : ""}
              </p>
            ) : null}
          </div>
          <div className="hidden shrink-0 sm:flex items-center gap-1.5">
            {CASE_TYPE_VALUES.filter((type) => batch.caseTypeCounts[type] > 0).map((type) => (
              <Badge key={type} variant="outline">
                {tCaseType(type)} · {batch.caseTypeCounts[type]}
              </Badge>
            ))}
          </div>
        </button>
        {canHide ? (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  shape="pill"
                  className="shrink-0 text-muted-foreground"
                  disabled={setHiddenMutation.isPending}
                  aria-label={t("moreActions")}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {batch.isHidden ? (
                  <DropdownMenuItem onSelect={() => setHiddenMutation.mutate(false)}>
                    <Eye className="h-4 w-4" />
                    {t("unhideBatch")}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => setConfirmHide(true)}>
                    <EyeOff className="h-4 w-4" />
                    {t("hideBatch")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <ConfirmDialog
              open={confirmHide}
              onOpenChange={setConfirmHide}
              title={t("hideBatch")}
              description={t("confirm.hideBatch")}
              confirmLabel={t("hideBatch")}
              isPending={setHiddenMutation.isPending}
              onConfirm={() => setHiddenMutation.mutate(true, { onSettled: () => setConfirmHide(false) })}
            />
          </>
        ) : null}
      </div>

      {expanded ? (
        <div className="space-y-3 border-t border-border px-3 py-3">
          {CASE_TYPE_VALUES.filter((type) => batch.caseTypeCounts[type] > 0).map((type) => (
            <div key={type} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">{tCaseType(type)}</span>
                <a
                  href={`/api/case-workspaces/${workspaceId}/batches/${batch.id}/pdf/${type}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary-on hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t("downloadPdf")}
                </a>
              </div>
              <ul className="space-y-1">
                {(detailQuery.data?.groupedByCaseType[type] || []).map((caseFile) => (
                  <li
                    key={caseFile.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate">{caseFile.patientName}</span>
                    <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                      <Badge variant="outline">{tStatus(caseFile.status)}</Badge>
                      {caseFile.fileNumber}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function DayBatchGroup({
  date,
  batches,
  workspaceId,
  canHide,
}: {
  date: string;
  batches: PvsSubmissionBatch[];
  workspaceId: string;
  canHide: boolean;
}) {
  const t = useTranslations("Cases.batches");
  const commonT = useTranslations("Common");
  const locale = useLocale();
  const [expanded, setExpanded] = useState(true);

  const totalCount = batches.reduce(
    (sum, batch) => sum + Object.values(batch.caseTypeCounts).reduce((s, c) => s + c, 0),
    0
  );

  return (
    <section className="space-y-1.5">
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        className="flex w-full items-baseline justify-between gap-3 px-1 py-1 text-left"
      >
        <span className="type-label flex items-center gap-1.5">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          {formatDayLabel(date, locale, {
            today: commonT("dayLabel.today"),
            yesterday: commonT("dayLabel.yesterday"),
            tomorrow: commonT("dayLabel.tomorrow"),
          })}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {batches.length > 1 ? `${t("dayGroup.batchCount", { count: batches.length })} · ` : ""}
          {t("patientCount", { count: totalCount })}
        </span>
      </button>
      {expanded ? (
        <div className="space-y-1.5">
          {batches.map((batch) => (
            <BatchRow key={batch.id} workspaceId={workspaceId} batch={batch} canHide={canHide} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function MonthGroups({
  batches,
  workspaceId,
  canHide,
  expandAll,
}: {
  batches: PvsSubmissionBatch[];
  workspaceId: string;
  canHide: boolean;
  expandAll: boolean;
}) {
  const t = useTranslations("Cases.batches");
  const locale = useLocale();
  const months: { key: string; batches: PvsSubmissionBatch[] }[] = [];
  for (const batch of batches) {
    const key = batch.submittedOn.slice(0, 7);
    const current = months.at(-1);
    if (current && current.key === key) current.batches.push(batch);
    else months.push({ key, batches: [batch] });
  }

  return (
    <div className="space-y-3 p-3">
      {months.map((month, index) => (
        <MonthGroup
          key={month.key}
          label={new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
            new Date(`${month.key}-01T00:00:00`)
          )}
          countLabel={t("dayGroup.batchCount", { count: month.batches.length })}
          defaultOpen={expandAll || index === 0}
        >
          {groupByDate(month.batches.map((batch) => ({ date: batch.submittedOn, batch }))).map((group) => (
            <DayBatchGroup
              key={group.date}
              date={group.date}
              batches={group.items.map((item) => item.batch)}
              workspaceId={workspaceId}
              canHide={canHide}
            />
          ))}
        </MonthGroup>
      ))}
    </div>
  );
}

function MonthGroup({
  label,
  countLabel,
  defaultOpen,
  children,
}: {
  label: string;
  countLabel: string;
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 rounded-lg bg-surface-muted px-3 py-2 text-left text-sm font-medium"
      >
        <span className="flex items-center gap-1.5">
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          {label}
        </span>
        <span className="text-xs font-normal text-muted-foreground">{countLabel}</span>
      </button>
      {open ? <div className="space-y-3">{children}</div> : null}
    </section>
  );
}

export function BatchesClient({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("Cases.batches");
  const navT = useTranslations("Cases.nav");
  const [showHidden, setShowHidden] = useState(false);
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 250);

  const workspacesQuery = useQuery({
    queryKey: ["case-workspaces"],
    queryFn: () => fetchJson<{ items: CaseWorkspace[] }>("/api/case-workspaces"),
  });
  const workspace = workspacesQuery.data?.items.find((item) => item.id === workspaceId);
  const canHide = workspace ? canManageWorkspace(workspace.permission) : false;

  const batchesQuery = useQuery({
    queryKey: q ? ["pvs-batches", workspaceId, "search", q] : ["pvs-batches", workspaceId],
    queryFn: () =>
      fetchJson<{ items: PvsSubmissionBatch[] }>(
        `/api/case-workspaces/${workspaceId}/batches${q ? `?q=${encodeURIComponent(q)}` : ""}`
      ),
    placeholderData: keepPreviousData,
  });

  const hiddenBatchesQuery = useQuery({
    queryKey: ["pvs-batches", workspaceId, "hidden", q],
    queryFn: () =>
      fetchJson<{ items: PvsSubmissionBatch[] }>(
        `/api/case-workspaces/${workspaceId}/batches?hidden=true${q ? `&q=${encodeURIComponent(q)}` : ""}`
      ),
    enabled: canHide && showHidden,
  });

  const batches = batchesQuery.data?.items || [];
  const hiddenBatches = hiddenBatchesQuery.data?.items || [];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{navT("pvsSubmissions")}</h1>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchAria")}
            autoComplete="off"
            className="pl-9"
          />
        </div>
      {canHide ? (
        <div className="ml-auto flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowHidden((current) => !current)}
          >
            {showHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {showHidden ? t("hideHiddenToggle") : t("showHiddenToggle")}
          </Button>
        </div>
      ) : null}
      </div>

      {!batchesQuery.isLoading && batches.length === 0 ? (
        q ? (
          <p className="text-sm text-muted-foreground">{t("noMatches", { query: q })}</p>
        ) : (
          <EmptyState icon={FolderClock} title={t("empty.title")} description={t("empty.description")} />
        )
      ) : (
        <SectionCard noPadding>
          <MonthGroups key={q} batches={batches} workspaceId={workspaceId} canHide={canHide} expandAll={Boolean(q)} />
        </SectionCard>
      )}

      {showHidden ? (
        <div className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">{t("hiddenSectionTitle")}</h2>
          {!hiddenBatchesQuery.isLoading && hiddenBatches.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noHidden")}</p>
          ) : (
            <SectionCard noPadding>
              <MonthGroups key={q} batches={hiddenBatches} workspaceId={workspaceId} canHide={canHide} expandAll />
            </SectionCard>
          )}
        </div>
      ) : null}
    </div>
  );
}
