"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, ExternalLink, FileText, Plus, Undo2, Trash2, UserPlus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionCard } from "@/components/ui/section-card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  INVOICE_TYPES,
  InvoiceAssignDialog,
  InvoiceUploadDialog,
} from "@/components/cases/invoice-dialogs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { InvoiceType } from "@/lib/validators/case-invoice";
import { fetchJson } from "@/lib/client-fetch";
import { formatDateTime } from "@/lib/utils";
import { canWriteTracker as canWriteWorkspace } from "@/lib/auth/permissions";

type InvoiceCaseFile = { id: string; patientName: string; fileNumber: string };

type CaseInvoice = {
  id: string;
  originalFileName: string;
  sizeBytes: number;
  invoiceType: InvoiceType | null;
  completedAt: string | null;
  createdAt: string;
  caseFiles: InvoiceCaseFile[];
};

type CaseWorkspace = {
  id: string;
  isActive: boolean;
  permission: "owner" | "admin" | "write" | "read";
};

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function InvoiceRow({
  workspaceId,
  invoice,
  canEdit,
}: {
  workspaceId: string;
  invoice: CaseInvoice;
  canEdit: boolean;
}) {
  const t = useTranslations("Cases.invoices");
  const tCaseType = useTranslations("Cases.caseType");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["case-invoices", workspaceId] });
    queryClient.invalidateQueries({ queryKey: ["case-invoices-assignable", workspaceId] });
    queryClient.invalidateQueries({ queryKey: ["case-files", workspaceId] });
  }

  const unassign = useMutation({
    mutationFn: (caseFileId: string) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/invoices/${invoice.id}/unassign`, {
        method: "POST",
        body: JSON.stringify({ caseFileIds: [caseFileId] }),
      }),
    onSuccess: () => {
      invalidate();
      toast.success(t("toast.removed"));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("toast.removeFailed")),
  });

  const setType = useMutation({
    mutationFn: (invoiceType: InvoiceType) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/invoices/${invoice.id}/type`, {
        method: "PUT",
        body: JSON.stringify({ invoiceType }),
      }),
    onSuccess: () => {
      invalidate();
      toast.success(t("toast.typeSet"));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("toast.typeSetFailed")),
  });

  const setCompleted = useMutation({
    mutationFn: (completed: boolean) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/invoices/${invoice.id}/completed`, {
        method: "PUT",
        body: JSON.stringify({ completed }),
      }),
    onSuccess: (_data, completed) => {
      invalidate();
      toast.success(completed ? t("toast.completed") : t("toast.reopened"));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("toast.completeFailed")),
  });

  const remove = useMutation({
    mutationFn: () =>
      fetchJson(`/api/case-workspaces/${workspaceId}/invoices/${invoice.id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      toast.success(t("toast.deleted"));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("toast.deleteFailed")),
  });

  return (
    <div
      className={`space-y-3 rounded-xl border border-border bg-card p-4 ${invoice.completedAt ? "opacity-70" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <a
            href={`/api/case-workspaces/${workspaceId}/invoices/${invoice.id}/file`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline"
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span className="truncate">{invoice.originalFileName}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </a>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {invoice.invoiceType ? (
              <Badge variant="outline">{tCaseType(invoice.invoiceType)}</Badge>
            ) : canEdit ? (
              <Select
                value=""
                onValueChange={(value) => setType.mutate(value as InvoiceType)}
                disabled={setType.isPending}
              >
                <SelectTrigger size="sm" aria-label={t("setType")} className="h-7 w-auto text-xs">
                  <SelectValue placeholder={t("setType")} />
                </SelectTrigger>
                <SelectContent>
                  {INVOICE_TYPES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {tCaseType(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Badge variant="outline">{t("noType")}</Badge>
            )}
            {invoice.completedAt ? (
              <Badge variant="secondary" className="gap-1">
                <Check className="h-3 w-3" />
                {t("completed")}
              </Badge>
            ) : null}
            <span>
              {formatSize(invoice.sizeBytes)} · {formatDateTime(invoice.createdAt, locale)}
            </span>
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={setCompleted.isPending}
              onClick={() => setCompleted.mutate(!invoice.completedAt)}
            >
              {invoice.completedAt ? <Undo2 className="h-4 w-4" /> : <Check className="h-4 w-4" />}
              {invoice.completedAt ? t("reopen") : t("markCompleted")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!invoice.invoiceType || !!invoice.completedAt}
              onClick={() => setAssignOpen(true)}
            >
              <UserPlus className="h-4 w-4" />
              {t("addPatients")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" />
              {t("delete")}
            </Button>
          </div>
        ) : null}
      </div>

      {invoice.caseFiles.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noPatients")}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {invoice.caseFiles.map((caseFile) => (
            <Badge key={caseFile.id} variant="secondary" className="gap-1.5">
              {caseFile.patientName} · {caseFile.fileNumber}
              {canEdit ? (
                <button
                  type="button"
                  aria-label={t("removePatientAria", { name: caseFile.patientName })}
                  disabled={unassign.isPending}
                  onClick={() => unassign.mutate(caseFile.id)}
                  className="rounded-sm hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </Badge>
          ))}
        </div>
      )}

      <InvoiceAssignDialog
        workspaceId={workspaceId}
        invoiceId={invoice.id}
        invoiceType={invoice.invoiceType}
        open={assignOpen}
        onOpenChange={setAssignOpen}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteDescription", { count: invoice.caseFiles.length })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate()}>{t("deleteConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function InvoicesClient({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("Cases.invoices");
  const [uploadOpen, setUploadOpen] = useState(false);

  const workspacesQuery = useQuery({
    queryKey: ["case-workspaces"],
    queryFn: () => fetchJson<{ items: CaseWorkspace[] }>("/api/case-workspaces"),
  });
  const workspace = workspacesQuery.data?.items.find((item) => item.id === workspaceId);
  const canEdit = workspace ? canWriteWorkspace(workspace.permission) && workspace.isActive : false;

  const navT = useTranslations("Cases.nav");
  const invoicesQuery = useQuery({
    queryKey: ["case-invoices", workspaceId],
    queryFn: () => fetchJson<{ items: CaseInvoice[] }>(`/api/case-workspaces/${workspaceId}/invoices`),
  });
  const invoices = invoicesQuery.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{navT("invoices")}</h1>
        {canEdit ? (
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("upload")}
          </Button>
        ) : null}
      </div>

      {!invoicesQuery.isLoading && invoices.length === 0 ? (
        <EmptyState icon={FileText} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <SectionCard noPadding>
          <div className="space-y-3 p-3">
            {invoices.map((invoice) => (
              <InvoiceRow key={invoice.id} workspaceId={workspaceId} invoice={invoice} canEdit={canEdit} />
            ))}
          </div>
        </SectionCard>
      )}

      {canEdit ? (
        <InvoiceUploadDialog workspaceId={workspaceId} open={uploadOpen} onOpenChange={setUploadOpen} />
      ) : null}
    </div>
  );
}
