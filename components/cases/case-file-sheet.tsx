"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Copy, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { CaseComments } from "@/components/cases/case-comments";
import { CaseStatusActions } from "@/components/cases/case-status-actions";
import { CaseStatusHistory } from "@/components/cases/case-status-history";
import { fetchJson, FetchError } from "@/lib/client-fetch";
import { formatDateTime } from "@/lib/utils";
import type { CaseFile } from "@/components/cases/case-board-client";

type CaseFileSheetProps = {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  caseFile?: CaseFile | null;
};

const CASE_TYPES = ["ambulant", "stationaer", "konsil"] as const;

export function CaseFileSheet({ workspaceId, open, onOpenChange, caseFile }: CaseFileSheetProps) {
  const t = useTranslations("Cases.caseFileForm");
  const tCaseType = useTranslations("Cases.caseType");
  const tStatus = useTranslations("Cases.status");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const isEdit = Boolean(caseFile);
  const isArchived = Boolean(caseFile?.isArchived);
  const viewedCaseFileId = open ? caseFile?.id : undefined;

  // Records the read access server-side (deduplicated there); failures are irrelevant to the UI.
  useEffect(() => {
    if (!viewedCaseFileId) return;
    void fetch(`/api/case-workspaces/${workspaceId}/case-files/${viewedCaseFileId}/view`, {
      method: "POST",
    }).catch(() => {});
  }, [workspaceId, viewedCaseFileId]);
  const readOnly = isEdit && (!caseFile?.canEdit || isArchived);

  function reportSaveError(error: unknown) {
    if (error instanceof FetchError && error.status === 409) {
      toast.error(t("toast.duplicateFileNumber"));
      return;
    }
    toast.error(error instanceof Error ? error.message : t("toast.saveFailed"));
  }

  const patientNameRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState("details");
  const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);
  const [patientName, setPatientName] = useState(caseFile?.patientName ?? "");
  const [fileNumber, setFileNumber] = useState(caseFile?.fileNumber ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(caseFile?.dateOfBirth ?? "");
  const [caseType, setCaseType] = useState<(typeof CASE_TYPES)[number]>(
    caseFile?.caseType ?? "ambulant"
  );

  // Re-seeds the form fields whenever the sheet opens, without resetting on
  // every re-render — adjusting state during render (rather than in an
  // effect) per https://react.dev/learn/you-might-not-need-an-effect.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTab("details");
      setPatientName(caseFile?.patientName ?? "");
      setFileNumber(caseFile?.fileNumber ?? "");
      setDateOfBirth(caseFile?.dateOfBirth ?? "");
      setCaseType(caseFile?.caseType ?? "ambulant");
    }
  }

  function invalidateCaseFiles() {
    queryClient.invalidateQueries({ queryKey: ["case-files", workspaceId] });
  }

  const createMutation = useMutation({
    mutationFn: (variables: {
      patientName: string;
      fileNumber: string;
      dateOfBirth: string | null;
      caseType: string;
      keepOpen: boolean;
    }) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/case-files`, {
        method: "POST",
        body: JSON.stringify({
          patientName: variables.patientName,
          fileNumber: variables.fileNumber,
          dateOfBirth: variables.dateOfBirth,
          caseType: variables.caseType,
        }),
      }),
    onSuccess: (_data, { keepOpen }) => {
      invalidateCaseFiles();
      toast.success(t("toast.created"));
      if (keepOpen) {
        // "Save & next": stay open, keep the case type, start the next entry.
        setPatientName("");
        setFileNumber("");
        setDateOfBirth("");
        patientNameRef.current?.focus();
      } else {
        onOpenChange(false);
      }
    },
    onError: reportSaveError,
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      patientName: string;
      fileNumber: string;
      dateOfBirth: string | null;
      caseType: string;
    }) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/case-files/${caseFile!.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      invalidateCaseFiles();
      toast.success(t("toast.saved"));
    },
    onError: reportSaveError,
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      fetchJson(`/api/case-workspaces/${workspaceId}/case-files/${caseFile!.id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      invalidateCaseFiles();
      toast.success(t("toast.deleted"));
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t("toast.deleteFailed"));
    },
  });

  const setArchivedMutation = useMutation({
    mutationFn: (nextIsArchived: boolean) =>
      fetchJson(`/api/case-workspaces/${workspaceId}/case-files/${caseFile!.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isArchived: nextIsArchived }),
      }),
    onSuccess: (_data, nextIsArchived) => {
      invalidateCaseFiles();
      toast.success(nextIsArchived ? t("toast.archived") : t("toast.unarchived"));
      if (nextIsArchived) {
        onOpenChange(false);
      }
    },
    onError: (_error, nextIsArchived) => {
      toast.error(nextIsArchived ? t("toast.archiveFailed") : t("toast.unarchiveFailed"));
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(false);
  }

  function submit(keepOpen: boolean) {
    if (!patientName.trim() || !fileNumber.trim()) {
      toast.error(t("toast.requiredFields"));
      return;
    }

    const payload = {
      patientName: patientName.trim(),
      fileNumber: fileNumber.trim(),
      dateOfBirth: dateOfBirth || null,
      caseType,
    };

    if (isEdit) {
      updateMutation.mutate(payload);
    } else {
      createMutation.mutate({ ...payload, keepOpen });
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{isEdit ? t("editTitle") : t("createTitle")}</SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
          {isEdit && caseFile ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Badge variant="outline">{tStatus(caseFile.status)}</Badge>
              <CaseStatusActions
                workspaceId={workspaceId}
                caseFile={caseFile}
                canAct={caseFile.canEdit}
                size="default"
                onDone={() => onOpenChange(false)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title={t("copyId")}
                aria-label={t("copyId")}
                onClick={() => {
                  void navigator.clipboard?.writeText(caseFile.id);
                  toast.success(t("idCopied"));
                }}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          ) : null}
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4">
          {isEdit && caseFile ? (
            <Tabs value={tab} onValueChange={setTab} className="gap-4">
              <TabsList className="w-full">
                <TabsTrigger value="details">{t("tabs.details")}</TabsTrigger>
                <TabsTrigger value="history">{t("tabs.history")}</TabsTrigger>
                <TabsTrigger value="comments">
                  {t("tabs.comments")}
                  {caseFile.commentCount > 0 ? (
                    <span className="text-[10px] tabular-nums text-muted-foreground">
                      {caseFile.commentCount}
                    </span>
                  ) : null}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="details" className="flex flex-col gap-4">
              {isEdit && isArchived ? (
                <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                  {t("archivedNotice")}
                </p>
              ) : null}
              {isEdit && caseFile && caseFile.returnCount > 0 ? (
                <p className="rounded-lg bg-warning-muted px-3 py-2 text-xs text-warning">
                  {t("returnedNotice", {
                    count: caseFile.returnCount,
                    date: caseFile.lastReturnedAt
                      ? formatDateTime(caseFile.lastReturnedAt, locale)
                      : "",
                  })}
                </p>
              ) : null}
              {isEdit && caseFile?.invoiceId ? (
                <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                  {t("invoiceLabel")}:{" "}
                  <a
                    href={`/api/case-workspaces/${workspaceId}/invoices/${caseFile.invoiceId}/file`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-foreground underline underline-offset-2"
                  >
                    {caseFile.invoiceFileName ?? t("invoiceOpen")}
                  </a>
                </p>
              ) : null}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="case-patient-name">{t("patientName")}</Label>
                  <Input
                    id="case-patient-name"
                    value={patientName}
                    onChange={(event) => setPatientName(event.target.value)}
                    ref={patientNameRef}
                    autoFocus
                    disabled={readOnly}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="case-file-number">{t("fileNumber")}</Label>
                  <Input
                    id="case-file-number"
                    value={fileNumber}
                    onChange={(event) => setFileNumber(event.target.value)}
                    disabled={readOnly}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="case-dob">{t("dateOfBirth")}</Label>
                  <DatePicker
                    id="case-dob"
                    value={dateOfBirth}
                    onChange={setDateOfBirth}
                    disabled={readOnly}
                    assumePastTwoDigitYears
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="case-type">{t("caseType")}</Label>
                  <Select
                    value={caseType}
                    onValueChange={(value) => setCaseType(value as typeof caseType)}
                    disabled={readOnly}
                  >
                    <SelectTrigger id="case-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CASE_TYPES.map((value) => (
                        <SelectItem key={value} value={value}>
                          {tCaseType(value)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {readOnly ? null : (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button type="submit" className="flex-1" disabled={isPending}>
                      {isPending ? t("saving") : isEdit ? t("save") : t("create")}
                    </Button>
                    {isEdit ? null : (
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1"
                        disabled={isPending}
                        onClick={() => submit(true)}
                      >
                        {t("saveAndNext")}
                      </Button>
                    )}
                  </div>
                )}
              </form>
            {caseFile.canDelete ? (
              <div className="space-y-3 border-t border-border pt-4">
                {isArchived ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={setArchivedMutation.isPending}
                    onClick={() => setArchivedMutation.mutate(false)}
                  >
                    <ArchiveRestore className="h-4 w-4" />
                    {t("unarchive")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={setArchivedMutation.isPending}
                    onClick={() => setConfirm("archive")}
                  >
                    <Archive className="h-4 w-4" />
                    {t("archive")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={deleteMutation.isPending}
                  onClick={() => setConfirm("delete")}
                >
                  <Trash2 className="h-4 w-4" />
                  {t("delete")}
                </Button>
              </div>
            ) : null}
              </TabsContent>
              <TabsContent value="history">
                <CaseStatusHistory workspaceId={workspaceId} caseFileId={caseFile.id} />
              </TabsContent>
              <TabsContent value="comments">
                <CaseComments
                  workspaceId={workspaceId}
                  caseFileId={caseFile.id}
                  canComment={caseFile.canEdit && !isArchived}
                />
              </TabsContent>
            </Tabs>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="case-patient-name">{t("patientName")}</Label>
              <Input
                id="case-patient-name"
                value={patientName}
                onChange={(event) => setPatientName(event.target.value)}
                ref={patientNameRef}
                autoFocus
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="case-file-number">{t("fileNumber")}</Label>
              <Input
                id="case-file-number"
                value={fileNumber}
                onChange={(event) => setFileNumber(event.target.value)}
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="case-dob">{t("dateOfBirth")}</Label>
              <DatePicker
                id="case-dob"
                value={dateOfBirth}
                onChange={setDateOfBirth}
                disabled={readOnly}
                assumePastTwoDigitYears
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="case-type">{t("caseType")}</Label>
              <Select
                value={caseType}
                onValueChange={(value) => setCaseType(value as typeof caseType)}
                disabled={readOnly}
              >
                <SelectTrigger id="case-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CASE_TYPES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {tCaseType(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {readOnly ? null : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" className="flex-1" disabled={isPending}>
                  {isPending ? t("saving") : isEdit ? t("save") : t("create")}
                </Button>
                {isEdit ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    disabled={isPending}
                    onClick={() => submit(true)}
                  >
                    {t("saveAndNext")}
                  </Button>
                )}
              </div>
            )}
          </form>
          )}
        </div>
        <SheetFooter />
      </SheetContent>
      <ConfirmDialog
        open={confirm === "archive"}
        onOpenChange={(next) => !next && setConfirm(null)}
        title={t("archive")}
        description={t("confirmArchive")}
        confirmLabel={t("archive")}
        isPending={setArchivedMutation.isPending}
        onConfirm={() => setArchivedMutation.mutate(true, { onSettled: () => setConfirm(null) })}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(next) => !next && setConfirm(null)}
        title={t("delete")}
        description={t("confirmDelete")}
        confirmLabel={t("delete")}
        destructive
        isPending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(undefined, { onSettled: () => setConfirm(null) })}
      />
    </Sheet>
  );
}
