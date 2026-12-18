"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { fetchJson } from "@/lib/client-fetch";
import type { Doctor } from "@/lib/services/doctor-service";

type DoctorSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doctor: Doctor | null;
};

export function DoctorSheet({ open, onOpenChange, doctor }: DoctorSheetProps) {
  const t = useTranslations("Cases.doctors");
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fax, setFax] = useState("");
  const [email, setEmail] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Re-seed on open, adjusting state during render as case-file-sheet.tsx does.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(doctor?.name ?? "");
      setPhone(doctor?.phone ?? "");
      setFax(doctor?.fax ?? "");
      setEmail(doctor?.email ?? "");
    }
  }

  function done(message: string) {
    queryClient.invalidateQueries({ queryKey: ["doctors"] });
    toast.success(message);
    onOpenChange(false);
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      fetchJson(doctor ? `/api/doctors/${doctor.id}` : "/api/doctors", {
        method: doctor ? "PUT" : "POST",
        body: JSON.stringify({ name, phone, fax, email }),
      }),
    onSuccess: () => done(t("toast.saved")),
    onError: (error) => toast.error(error instanceof Error ? error.message : t("toast.saveFailed")),
  });

  const deleteMutation = useMutation({
    mutationFn: () => fetchJson(`/api/doctors/${doctor!.id}`, { method: "DELETE" }),
    onSuccess: () => done(t("toast.deleted")),
    onError: (error) => toast.error(error instanceof Error ? error.message : t("toast.deleteFailed")),
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      toast.error(t("toast.nameRequired"));
      return;
    }
    saveMutation.mutate();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{doctor ? t("editTitle") : t("createTitle")}</SheetTitle>
          <SheetDescription>{t("formDescription")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="doctor-name">{t("name")}</Label>
              <Input id="doctor-name" value={name} maxLength={200} autoFocus onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="doctor-phone">{t("phone")}</Label>
              <Input id="doctor-phone" type="tel" value={phone} maxLength={50} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="doctor-fax">{t("fax")}</Label>
              <Input id="doctor-fax" type="tel" value={fax} maxLength={50} onChange={(e) => setFax(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="doctor-email">{t("email")}</Label>
              <Input id="doctor-email" type="email" value={email} maxLength={200} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={saveMutation.isPending}>
              {t("save")}
            </Button>
          </form>

          {doctor ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={deleteMutation.isPending}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-4 w-4" />
                {t("delete")}
              </Button>
              <ConfirmDialog
                open={confirmDelete}
                onOpenChange={setConfirmDelete}
                title={t("delete")}
                description={t("confirmDelete")}
                confirmLabel={t("delete")}
                destructive
                isPending={deleteMutation.isPending}
                onConfirm={() => deleteMutation.mutate(undefined, { onSettled: () => setConfirmDelete(false) })}
              />
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
