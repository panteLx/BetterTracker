"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Contact, Copy, Pencil, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { DoctorSheet } from "@/components/cases/doctor-sheet";
import { fetchJson } from "@/lib/client-fetch";
import { matchesDoctor } from "@/lib/doctor-search";
import { formatPhone } from "@/lib/format-phone";
import type { Doctor } from "@/lib/services/doctor-service";

function CopyButton({ text, aria }: { text: string; aria: string }) {
  const t = useTranslations("Cases.doctors");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      // navigator.clipboard is undefined over plain HTTP; this then throws.
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t("toast.copyFailed"));
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={copy}
      aria-label={aria}
      title={copied ? t("copied") : t("copy")}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

function NumberCell({ label, value, name }: { label: string; value: string | null; name: string }) {
  const t = useTranslations("Cases.doctors");
  const shown = value ? formatPhone(value) : null;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-14 shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 break-all font-mono text-sm tabular-nums select-text">{shown ?? "–"}</span>
      {shown ? <CopyButton text={shown} aria={t("copyAria", { label, name })} /> : null}
    </div>
  );
}

export function DoctorsClient() {
  const t = useTranslations("Cases.doctors");
  const [search, setSearch] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Doctor | null>(null);

  const { data, isError } = useQuery({
    queryKey: ["doctors"],
    queryFn: () => fetchJson<{ items: Doctor[] }>("/api/doctors"),
  });
  const doctors = data?.items ?? [];
  const visible = doctors.filter((doctor) => matchesDoctor(doctor, search));

  function openSheet(doctor: Doctor | null) {
    setEditing(doctor);
    setSheetOpen(true);
  }

  const addButton = (
    <Button onClick={() => openSheet(null)}>
      <Plus className="h-4 w-4" />
      {t("add")}
    </Button>
  );

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} actions={addButton} />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          className="pl-9"
        />
      </div>

      {isError && !data ? (
        <EmptyState icon={Contact} title={t("loadFailed")} />
      ) : doctors.length === 0 ? (
        <EmptyState icon={Contact} title={t("empty.title")} description={t("empty.description")} />
      ) : visible.length === 0 ? (
        <EmptyState icon={Search} title={t("noMatch")} />
      ) : (
        <SectionCard>
          <ul className="divide-y divide-border">
            {visible.map((doctor) => (
              <li
                key={doctor.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 lg:grid-cols-[minmax(0,1fr)_17rem_17rem_auto]"
              >
                <div className="min-w-0">
                  <span className="break-words font-medium">{doctor.name}</span>
                  {doctor.email ? (
                    <div className="flex min-w-0 items-center gap-1">
                      <span className="min-w-0 break-all text-sm text-muted-foreground select-text">{doctor.email}</span>
                      <CopyButton text={doctor.email} aria={t("copyEmailAria", { name: doctor.name })} />
                    </div>
                  ) : null}
                </div>
                <div className="order-last col-span-2 lg:order-none lg:col-span-1">
                  <NumberCell label={t("phone")} value={doctor.phone} name={doctor.name} />
                </div>
                <div className="order-last col-span-2 lg:order-none lg:col-span-1">
                  <NumberCell label={t("fax")} value={doctor.fax} name={doctor.name} />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openSheet(doctor)}
                  aria-label={t("editAria", { name: doctor.name })}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <DoctorSheet open={sheetOpen} onOpenChange={setSheetOpen} doctor={editing} />
    </>
  );
}
