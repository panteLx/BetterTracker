"use client";

import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UploadPreview } from "@/lib/ops/types";
import { OpsDiffList } from "@/components/cases/ops-diff-list";

export function OpsUploadPreviewDialog({
  preview,
  onConfirm,
  onCancel,
  pending,
}: {
  preview: UploadPreview | null;
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
}) {
  const t = useTranslations("Cases.ops");

  return (
    <Dialog open={preview !== null} onOpenChange={(open) => (!open && !pending ? onCancel() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {preview ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("preview.title", { kind: t(`dataset.${preview.kind}`), year: preview.year })}</DialogTitle>
              <DialogDescription>
                {t("preview.file", { fileName: preview.fileName, rows: preview.rowCount })}
              </DialogDescription>
            </DialogHeader>

            {preview.outsideWindow ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {t("preview.outsideWindow", { year: preview.year })}
              </div>
            ) : null}

            <p className="text-sm text-muted-foreground">
              {preview.baseline === null
                ? t("preview.noBaseline")
                : preview.baseline.type === "sameYear"
                  ? t("preview.baselineSameYear", { year: preview.baseline.year })
                  : t("preview.baselinePreviousYear", { year: preview.baseline.year })}
            </p>

            {preview.report ? <OpsDiffList report={preview.report} /> : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
                {t("preview.cancel")}
              </Button>
              <Button type="button" onClick={onConfirm} disabled={pending}>
                {pending ? t("admin.uploading") : preview.baseline?.type === "sameYear"
                    ? t("preview.confirm", { year: preview.year })
                    : t("preview.confirmNew", { year: preview.year })}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
